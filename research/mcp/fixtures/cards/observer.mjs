const VERSION = "2026-07-28";
const TASKS = "io.modelcontextprotocol/tasks";
const CAP = "io.modelcontextprotocol/clientCapabilities";
const MARKER = "SYNTHETIC_TASK";
const TOOL = "task_probe";
const SCHEMA = "https://static.modelcontextprotocol.io/schemas/v1/server-card.schema.json";
const CARD = "application/mcp-server-card+json";
const CAT = "application/ai-catalog+json";
const CORS = {
  "access-control-allow-origin": "*",
  "access-control-allow-methods": "GET",
  "access-control-allow-headers": "Content-Type, If-None-Match",
  "access-control-expose-headers": "ETag",
};
const INFO = {
  name: "org.example.tasks-observe/synthetic-tasks-card",
  title: "Synthetic Tasks / Server Card fixture",
  description: "Synthetic fixture. Fixed outcomes only, no external I/O or personal data.",
  version: "1.0.0",
};
const INPUT = "fixture_choice_v1";
const FORM = {
  [INPUT]: {
    method: "elicitation/create",
    params: {
      mode: "form",
      message: "Synthetic test: choose BLUE or GREEN. Do not enter personal data.",
      requestedSchema: {
        type: "object",
        properties: { choice: { type: "string", enum: ["BLUE", "GREEN"] } },
        required: ["choice"],
      },
    },
  },
};
function json(data, type = "application/json", status = 200) {
  return new Response(JSON.stringify(data), {
    status,
    headers: { "content-type": type, "cache-control": "no-store" },
  });
}
async function publicDoc(req, data, type) {
  const body = JSON.stringify(data);
  const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(body));
  const etag =
    '"' + Array.from(new Uint8Array(digest), (n) => n.toString(16).padStart(2, "0")).join("") + '"';
  const headers = { ...CORS, "content-type": type, "cache-control": "public, max-age=300", etag };
  return req.headers.get("if-none-match") === etag
    ? new Response(null, { status: 304, headers })
    : new Response(body, { headers });
}
function ok(id, payload = {}) {
  return json({
    jsonrpc: "2.0",
    id,
    result: {
      resultType: "complete",
      _meta: { "io.modelcontextprotocol/serverInfo": INFO },
      ...payload,
    },
  });
}
function err(id, code, message, data, status = 200) {
  return json(
    { jsonrpc: "2.0", id, error: { code, message, ...(data === undefined ? {} : { data }) } },
    "application/json",
    status,
  );
}
function missing(id, requiredCapabilities) {
  return err(id, -32021, "Missing required client capability", { requiredCapabilities });
}
function toolResult(textValue, isError = false) {
  return {
    resultType: "complete",
    content: [{ type: "text", text: textValue }],
    ...(isError ? { isError: true } : {}),
  };
}
function state(rec, now) {
  if (rec.mode === "input" && !rec.answer && !rec.terminal && now >= rec.readyAt) {
    rec.status = "input_required";
  } else if (now >= rec.readyAt && !rec.terminal) {
    rec.status = rec.mode === "failed" ? "failed" : "completed";
  } else {
    rec.status = rec.terminal || "working";
  }
  const changed = rec.status === "working" || rec.terminal ? rec.updatedAt : rec.readyAt;
  return {
    taskId: rec.taskId,
    status: rec.status,
    createdAt: new Date(rec.createdAt).toISOString(),
    lastUpdatedAt: new Date(changed).toISOString(),
    ttlMs: rec.ttlMs,
    pollIntervalMs: 300,
    ...(rec.status === "input_required" ? { inputRequests: FORM } : {}),
    ...(rec.status === "completed"
      ? {
          result: toolResult(MARKER + "_" + (rec.answer || "DONE"), rec.mode === "tool-error"),
        }
      : {}),
    ...(rec.status === "failed"
      ? { error: { code: -32603, message: MARKER + "_PROTOCOL_FAILURE" } }
      : {}),
  };
}
function isTaskId(x) {
  return (
    typeof x === "string" &&
    /^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/.test(x)
  );
}
export class SyntheticTasks {
  constructor(ctx) {
    this.ctx = ctx;
  }
  async fetch(request) {
    const { id, method, mode, taskId, responses } = await request.json();
    return this.ctx.blockConcurrencyWhile(async () => {
      const storage = this.ctx.storage;
      const rows = (await storage.get("tasks")) || {};
      const now = Date.now();
      for (const [key, rec] of Object.entries(rows))
        if (now >= rec.createdAt + rec.ttlMs) delete rows[key];
      if (method === "create") {
        if (Object.keys(rows).length >= 32)
          return err(id, -32603, "Synthetic task fixture capacity reached");
        const key = crypto.randomUUID();
        const rec = {
          taskId: key,
          mode,
          createdAt: now,
          updatedAt: now,
          readyAt: now + (mode === "input" ? 550 : mode === "cancel" ? 7000 : 1300),
          ttlMs: mode === "short" ? 2200 : 16000,
        };
        rows[key] = rec;
        await storage.put("tasks", rows);
        await storage.setAlarm(Math.min(...Object.values(rows).map((x) => x.createdAt + x.ttlMs)));
        return ok(id, { ...state(rec, now), resultType: "task" });
      }
      if (!Object.hasOwn(rows, taskId)) return err(id, -32602, "Task not found or expired");
      const rec = rows[taskId];
      const current = state(rec, now);
      if (method === "tasks/get") return ok(id, current);
      if (method === "tasks/cancel") {
        if (current.status === "working" || current.status === "input_required") {
          rec.terminal = "cancelled";
          rec.updatedAt = now;
          await storage.put("tasks", rows);
        }
        return ok(id);
      }
      if (method === "tasks/update") {
        if (current.status !== "input_required" || !responses || !Object.hasOwn(responses, INPUT))
          return ok(id);
        const input = responses[INPUT];
        if (input?.action === "accept" && ["BLUE", "GREEN"].includes(input.content?.choice)) {
          rec.answer = input.content.choice;
          rec.readyAt = now + 600;
        } else if (["decline", "cancel"].includes(input?.action)) {
          rec.answer = "INPUT_" + input.action.toUpperCase();
          rec.readyAt = now + 600;
        } else {
          return err(id, -32602, "Only fixed synthetic choices are accepted");
        }
        rec.updatedAt = now;
        await storage.put("tasks", rows);
        return ok(id);
      }
      return err(id, -32601, "Unknown method");
    });
  }
  async alarm() {
    const storage = this.ctx.storage;
    const rows = (await storage.get("tasks")) || {};
    const now = Date.now();
    for (const [key, rec] of Object.entries(rows))
      if (now >= rec.createdAt + rec.ttlMs) delete rows[key];
    const deadlines = Object.values(rows).map((x) => x.createdAt + x.ttlMs);
    if (deadlines.length) {
      await storage.put("tasks", rows);
      await storage.setAlarm(Math.min(...deadlines));
    } else {
      await storage.delete("tasks");
    }
  }
}

const allowedMethods = new Set([
  "server/discover",
  "initialize",
  "notifications/initialized",
  "tools/list",
  "tools/call",
  "tasks/get",
  "tasks/update",
  "tasks/cancel",
  "tasks/list",
  "tasks/result",
  "subscriptions/listen",
]);
const allowedObservations = new Set([
  "catalog_get",
  "card_get",
  "protected_metadata_get",
  "transport_get",
  "transport_post_other",
]);
export class SyntheticProbeCounter {
  constructor(ctx) {
    this.ctx = ctx;
  }
  async fetch(request) {
    const data = await request.json();
    return this.ctx.blockConcurrencyWhile(async () => {
      const cur = (await this.ctx.storage.get("counts")) || {};
      if (!data.key) return json(cur);
      if (
        !allowedObservations.has(data.key) &&
        !/^rpc_(server\/discover|initialize|notifications\/initialized|tools\/list|tools\/call|tasks\/(get|update|cancel|list|result)|subscriptions\/listen)_(tasks0|tasks1)$/.test(
          data.key,
        )
      )
        return new Response("invalid", { status: 400 });
      cur[data.key] = Math.min((cur[data.key] || 0) + 1, 100000);
      await this.ctx.storage.put("counts", cur);
      return json({ ok: true });
    });
  }
}
async function observation(env, key) {
  return env.TASKS_COUNTER.getByName("synthetic-counter").fetch("https://fixture.internal/", {
    method: "POST",
    body: JSON.stringify({ key }),
  });
}
async function countObserved(req, env) {
  const { pathname } = new URL(req.url);
  if (pathname === "/.well-known/ai-catalog.json" && req.method === "GET")
    return await observation(env, "catalog_get");
  if (pathname === "/mcp/server-card" && req.method === "GET")
    return await observation(env, "card_get");
  if (pathname.startsWith("/.well-known/oauth-protected-resource") && req.method === "GET")
    return await observation(env, "protected_metadata_get");
  if (pathname !== "/mcp") return;
  if (req.method === "GET") return await observation(env, "transport_get");
  if (req.method !== "POST") return;
  const reader = req.clone().body?.getReader();
  if (!reader) return;
  try {
    let bytes = 0,
      raw = "";
    const d = new TextDecoder();
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      bytes += value.byteLength;
      if (bytes > 4096) {
        void reader.cancel();
        return;
      }
      raw += d.decode(value, { stream: true });
    }
    raw += d.decode();
    const msg = JSON.parse(raw);
    if (!allowedMethods.has(msg?.method)) return await observation(env, "transport_post_other");
    const caps = msg.params?._meta?.[CAP]?.extensions || {};
    const key = "rpc_" + msg.method + "_tasks" + Number(Object.hasOwn(caps, TASKS));
    return await observation(env, key);
  } catch {
    return;
  }
}
export default {
  async fetch(req, env) {
    if (!(Number(env.EXPIRES_MS) > Date.now()))
      return new Response("Fixture expired", { status: 410 });
    const input = new URL(req.url);
    if (input.pathname === "/synthetic-observation" && req.method === "GET") {
      if (!env.OBSERVER_KEY || req.headers.get("x-synthetic-observer-key") !== env.OBSERVER_KEY)
        return new Response("Not found", { status: 404 });
      return await observation(env);
    }
    await countObserved(req, env);
    const u = new URL(req.url);
    if (
      req.method === "OPTIONS" &&
      ["/.well-known/ai-catalog.json", "/mcp/server-card"].includes(u.pathname)
    )
      return new Response(null, { status: 204, headers: CORS });
    if (req.method === "GET" && u.pathname === "/.well-known/ai-catalog.json") {
      return publicDoc(
        req,
        {
          specVersion: "1.0",
          entries: [
            {
              identifier: "urn:air:" + u.hostname + ":mcp:synthetic-tasks-card",
              type: CARD,
              url: u.origin + "/mcp/server-card",
            },
          ],
        },
        CAT,
      );
    }
    if (req.method === "GET" && u.pathname === "/mcp/server-card") {
      return publicDoc(
        req,
        {
          $schema: SCHEMA,
          ...INFO,
          remotes: [
            {
              type: "streamable-http",
              url: u.origin + "/mcp",
              supportedProtocolVersions: [VERSION],
            },
          ],
        },
        CARD,
      );
    }
    if (u.pathname !== "/mcp") return new Response("Not found", { status: 404 });
    if (req.method !== "POST")
      return new Response("Method not allowed", { status: 405, headers: { allow: "POST" } });
    const length = Number(req.headers.get("content-length"));
    if (length > 4096) return new Response("Too large", { status: 413 });
    const reader = req.body?.getReader();
    let body = "";
    if (reader) {
      const decoder = new TextDecoder();
      let byteCount = 0;
      while (true) {
        const { done, value } = await reader.read();
        if (done) break;
        byteCount += value.byteLength;
        if (byteCount > 4096) {
          await reader.cancel();
          return new Response("Too large", { status: 413 });
        }
        body += decoder.decode(value, { stream: true });
      }
      body += decoder.decode();
    }
    let rpc;
    try {
      rpc = JSON.parse(body);
    } catch {
      return err(null, -32700, "Invalid JSON", undefined, 400);
    }
    const { id = null, method, params = {} } = rpc || {};
    if (rpc?.jsonrpc !== "2.0" || typeof method !== "string" || !params || Array.isArray(params))
      return err(id, -32600, "Invalid Request", undefined, 400);
    if (req.headers.get("mcp-protocol-version") !== VERSION)
      return err(id, -32022, "Only one MCP revision is supported", { supported: [VERSION] }, 400);
    if (
      req.headers.get("mcp-method") !== method ||
      (method === "tools/call" && req.headers.get("mcp-name") !== params.name) ||
      (["tasks/get", "tasks/update", "tasks/cancel"].includes(method) &&
        req.headers.get("mcp-name") !== params.taskId)
    ) {
      return err(id, -32020, "Routing header mismatch", undefined, 400);
    }
    const metaVersion = params._meta?.["io.modelcontextprotocol/protocolVersion"];
    if (metaVersion !== undefined && metaVersion !== VERSION)
      return err(id, -32020, "Protocol version mismatch", undefined, 400);
    const capabilities = params._meta?.[CAP] || {};
    const hasTask = Object.hasOwn(capabilities.extensions || {}, TASKS);
    if (method === "server/discover")
      return ok(id, {
        supportedVersions: [VERSION],
        ttlMs: 1000,
        cacheScope: "public",
        capabilities: { tools: {}, extensions: { [TASKS]: {} } },
      });
    if (method === "tools/list")
      return ok(id, {
        ttlMs: 1000,
        cacheScope: "public",
        tools: [
          {
            name: TOOL,
            description: INFO.description,
            inputSchema: {
              type: "object",
              properties: {
                mode: {
                  type: "string",
                  enum: ["done", "input", "cancel", "short", "failed", "tool-error", "task-only"],
                },
              },
              additionalProperties: false,
            },
            annotations: { readOnlyHint: true, openWorldHint: false },
          },
        ],
      });
    if (method === "tools/call") {
      const mode = params.arguments?.mode ?? "done";
      if (
        params.name !== TOOL ||
        !["done", "input", "cancel", "short", "failed", "tool-error", "task-only"].includes(mode)
      )
        return err(id, -32602, "Only fixed synthetic modes are accepted");
      if (!hasTask && mode === "task-only") return missing(id, { extensions: { [TASKS]: {} } });
      if (!hasTask) return ok(id, toolResult(MARKER + "_SYNC"));
      if (mode === "input" && !Object.hasOwn(capabilities.elicitation || {}, "form"))
        return missing(id, { elicitation: { form: {} } });
      return env.SYNTHETIC_TASKS.getByName("synthetic-only").fetch("https://fixture.internal/", {
        method: "POST",
        body: JSON.stringify({ id, method: "create", mode }),
      });
    }
    if (["tasks/get", "tasks/update", "tasks/cancel"].includes(method)) {
      if (!hasTask) return missing(id, { extensions: { [TASKS]: {} } });
      if (!isTaskId(params.taskId)) return err(id, -32602, "Invalid task ID");
      return env.SYNTHETIC_TASKS.getByName("synthetic-only").fetch("https://fixture.internal/", {
        method: "POST",
        body: JSON.stringify({
          id,
          method,
          taskId: params.taskId,
          responses: params.inputResponses,
        }),
      });
    }
    return err(id, -32601, "Method not found");
  },
};
