import http from "node:http";
import { randomUUID } from "node:crypto";
const v = "2026-07-28",
  ext = "io.modelcontextprotocol/tasks",
  cap = "io.modelcontextprotocol/clientCapabilities",
  toy = "synthetic_web_task";
const info = {
  name: "org.example.synthetic/tasks-web",
  title: "Fixed synthetic Web Tasks",
  version: "1.0.0",
};
const result = (text) => ({ resultType: "complete", content: [{ type: "text", text }] });
const schema = {
  type: "object",
  properties: { mode: { type: "string", enum: ["done", "input", "cancel"] } },
  required: ["mode"],
  additionalProperties: false,
};
const form = {
  fixed: {
    method: "elicitation/create",
    params: {
      mode: "form",
      message: "Synthetic task: choose BLUE or GREEN.",
      requestedSchema: {
        type: "object",
        properties: { choice: { type: "string", enum: ["BLUE", "GREEN"] } },
        required: ["choice"],
      },
    },
  },
};
const rows = new Map();
const iso = (x) => new Date(x).toISOString();
function state(id, r, t) {
  const status = r.cancel
    ? "cancelled"
    : t < r.ready
      ? "working"
      : r.mode === "input" && !r.answer
        ? "input_required"
        : "completed";
  return {
    taskId: id,
    status,
    createdAt: iso(r.created),
    lastUpdatedAt: iso(r.changed),
    ttlMs: 90000,
    pollIntervalMs: 500,
    ...(status === "input_required" ? { inputRequests: form } : {}),
    ...(status === "completed"
      ? { result: result("SYNTHETIC_WEB_TASK_" + (r.answer || "DONE")) }
      : {}),
  };
}
const server = http.createServer(async (req, res) => {
  const send = (payload, status = 200) => {
    res.writeHead(status, { "content-type": "application/json", "cache-control": "no-store" });
    res.end(JSON.stringify(payload));
  };
  if (req.url !== "/mcp" || req.method !== "POST") {
    res.writeHead(404);
    res.end();
    return;
  }
  let raw = "";
  for await (const c of req) {
    raw += c;
    if (raw.length > 8192) {
      res.writeHead(413);
      res.end();
      return;
    }
  }
  let obj;
  try {
    obj = JSON.parse(raw);
  } catch {
    send({}, 400);
    return;
  }
  const { id, method, params = {} } = obj,
    h = req.headers;
  const ok = (body = {}, type = "complete") =>
    send({
      jsonrpc: "2.0",
      id,
      result: { resultType: type, _meta: { "io.modelcontextprotocol/serverInfo": info }, ...body },
    });
  const err = (code, message, status = 200) =>
    send({ jsonrpc: "2.0", id, error: { code, message } }, status);
  const name =
    method === "tools/call"
      ? params.name
      : method?.startsWith("tasks/")
        ? params.taskId
        : undefined;
  const cs = params._meta?.[cap] || {},
    task = Object.hasOwn(cs.extensions || {}, ext),
    formCap = Object.hasOwn(cs.elicitation || {}, "form");
  const wireOk =
    h["mcp-protocol-version"] === v &&
    h["mcp-method"] === method &&
    (!name || h["mcp-name"] === name);
  const row = rows.get(params.taskId),
    t = Date.now();
  for (const [key, r] of rows) if (t - r.created >= 90000) rows.delete(key);
  const log = (state, mode) =>
    console.log(
      JSON.stringify({ method, wireOk, task, formCap, state, ...(mode ? { mode } : {}) }),
    );
  if (!wireOk) {
    log("bad-envelope");
    err(-32020, "Unexpected protocol envelope", 400);
    return;
  }
  if (method === "server/discover") {
    log("ok");
    ok({ supportedVersions: [v], capabilities: { tools: {}, extensions: { [ext]: {} } } });
    return;
  }
  if (method === "tools/list") {
    log("ok");
    ok({
      ttlMs: 1000,
      cacheScope: "public",
      tools: [
        {
          name: toy,
          description: "Fully synthetic asynchronous test; fixed values only.",
          inputSchema: schema,
          annotations: { readOnlyHint: true, openWorldHint: false },
        },
      ],
    });
    return;
  }
  if (method === "tools/call") {
    const mode = params.arguments?.mode;
    if (params.name !== toy || !["done", "input", "cancel"].includes(mode)) {
      err(-32602, "Use only the fixed mode");
      return;
    }
    if (!task || (mode === "input" && !formCap)) {
      log("required capability not present", mode);
      err(-32021, "Missing required client capability");
      return;
    }
    if (rows.size >= 8) {
      err(-32603, "Fixture capacity");
      return;
    }
    const newId = randomUUID();
    const record = {
      mode,
      created: t,
      changed: t,
      ready: t + (mode === "done" ? 1800 : mode === "input" ? 600 : 45000),
    };
    rows.set(newId, record);
    log("create", mode);
    ok(state(newId, record, t), "task");
    return;
  }
  if (method?.startsWith("tasks/") && !task) {
    log("required capability not present");
    err(-32021, "Missing required client capability");
    return;
  }
  if (
    ["tasks/get", "tasks/update", "tasks/cancel"].includes(method) &&
    (!row || !rows.has(params.taskId))
  ) {
    log("missing");
    err(-32602, "Toy task expired or missing");
    return;
  }
  if (method === "tasks/get") {
    const p = state(params.taskId, row, t);
    log(p.status, row.mode);
    ok(p);
    return;
  }
  if (method === "tasks/update") {
    const r = params.inputResponses?.fixed;
    if (state(params.taskId, row, t).status !== "input_required") {
      log("not input_required", row.mode);
      err(-32602, "Not waiting");
      return;
    }
    if (r?.action !== "accept" || !["BLUE", "GREEN"].includes(r.content?.choice)) {
      log("non-fixed-input", row.mode);
      err(-32602, "Only fixed choice permitted");
      return;
    }
    row.answer = r.content.choice;
    row.changed = t;
    row.ready = t + 600;
    log("fixed accepted", row.mode);
    ok();
    return;
  }
  if (method === "tasks/cancel") {
    const s = state(params.taskId, row, t).status;
    if (s === "working" || s === "input_required") {
      row.cancel = true;
      row.changed = t;
    }
    log(state(params.taskId, row, t).status, row.mode);
    ok();
    return;
  }
  log("method unavailable");
  err(-32601, "Not supported on narrow toy fixture");
});
export default server;
