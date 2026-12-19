const V = "2025-11-25",
  LIMIT = 16,
  INTERVAL = 1000,
  PATH = "/cursor-stop/mcp",
  OBS = "/cursor-stop/status";
const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const cache = { "Cache-Control": "no-store" };
function js(o, status = 200, headers = {}) {
  return Response.json(o, { status, headers: { ...cache, ...headers } });
}
const ok = (id, result, headers = {}) => js({ jsonrpc: "2.0", id, result }, 200, headers);
const fail = (id, code, message, status = 400) =>
  js({ jsonrpc: "2.0", id, error: { code, message } }, status);
const empty = (status) => new Response(null, { status, headers: cache });
function fixedEnv(e) {
  return (
    uuid.test(e.STOP_TRIAL || "") &&
    Number.isFinite(Number(e.STOP_EXPIRES)) &&
    Date.now() < Number(e.STOP_EXPIRES)
  );
}
const allowedId = (id) =>
  (typeof id === "string" && id.length <= 160) ||
  (typeof id === "number" && Number.isSafeInteger(id));
const view = (r) =>
  r
    ? {
        phase: r.phase,
        ticks: r.ticks,
        limit: LIMIT,
        signal: r.signal,
        streamClosed: r.streamClosed,
        sessionClosed: !!r.sessionClosed,
        notificationCount: r.notificationCount,
        matchingNotification: r.matchingNotification,
        requestIdType: r.requestIdType,
        progressTokenPresent: r.progressTokenPresent,
        elapsedMs: (r.finished ?? Date.now()) - r.started,
      }
    : {
        phase: "unknown",
        ticks: 0,
        limit: LIMIT,
        signal: null,
        streamClosed: false,
        notificationCount: 0,
        matchingNotification: false,
      };
const textResult = (x) => ({
  content: [{ type: "text", text: JSON.stringify(x) }],
  structuredContent: x,
  isError: false,
});
const schema = {
  type: "object",
  properties: { run: { type: "string", format: "uuid" } },
  required: ["run"],
  additionalProperties: false,
};
const toolInfo = [
  {
    name: "core_liveness_status",
    description:
      "Read the isolated synthetic cancellation trial status. Takes its one fixed toy UUID.",
    inputSchema: schema,
    annotations: { readOnlyHint: true },
  },
  {
    name: "core_liveness_wait",
    description:
      "Run the one approved synthetic timed trial, maximum 16 ticks and no external actions. Standard request cancellation uses this MCP session's actual request ID.",
    inputSchema: schema,
    annotations: { readOnlyHint: false, destructiveHint: false, openWorldHint: false },
  },
];
export default {
  async fetch(req, env) {
    const u = new URL(req.url);
    if (!fixedEnv(env) || ![PATH, OBS].includes(u.pathname)) return empty(404);
    const origin = req.headers.get("Origin");
    if (origin && origin !== u.origin) return empty(403);
    if (
      u.pathname === OBS &&
      (req.method !== "GET" || u.searchParams.get("run") !== env.STOP_TRIAL)
    )
      return empty(404);
    return env.STOP_STATE.get(
      env.STOP_STATE.idFromName("cursor-stop-only-" + env.STOP_TRIAL),
    ).fetch(req);
  },
};
export class StopTrial {
  constructor(state, env) {
    this.state = state;
    this.env = env;
    this.store = state.storage;
  }
  async change(run, fn) {
    return this.store.transaction(async (tx) => {
      const x = await tx.get("stop-run");
      if (!x || x.run !== run) return null;
      const result = fn(x);
      if (result !== false) await tx.put("stop-run", x);
      return view(x);
    });
  }
  async start(run, sid, rpc, token) {
    return this.store.transaction(async (tx) => {
      if (await tx.get("stop-run")) return false;
      await tx.put("stop-run", {
        run,
        sid,
        rpc,
        requestIdType: typeof rpc,
        phase: "running",
        ticks: 0,
        signal: null,
        streamClosed: false,
        notificationCount: 0,
        matchingNotification: false,
        progressTokenPresent: typeof token === "number" || typeof token === "string",
        started: Date.now(),
      });
      return true;
    });
  }
  async freshSession() {
    const now = Date.now(),
      id = crypto.randomUUID(),
      expires = Math.min(now + 480000, Number(this.env.STOP_EXPIRES));
    const res = await this.store.transaction(async (tx) => {
      const entries = await tx.list({ prefix: "stop-session:", limit: 41 });
      let current = 0;
      for (const [k, v] of entries)
        if (v > now) current++;
        else await tx.delete(k);
      if (current >= 32) return false;
      await tx.put("stop-session:" + id, expires);
      return true;
    });
    return res ? id : null;
  }
  async stopOn(sid, requestId) {
    const run = this.env.STOP_TRIAL;
    let stopped = false;
    await this.change(run, (r) => {
      if (r.phase !== "running") return false;
      r.notificationCount = Math.min(20, r.notificationCount + 1);
      if (r.sid !== sid || r.rpc !== requestId) return;
      r.matchingNotification = true;
      r.phase = "cancelled";
      r.signal = "notifications/cancelled";
      r.finished = Date.now();
      stopped = true;
    });
    if (stopped) await this.store.deleteAlarm();
  }
  async alarm() {
    const run = this.env.STOP_TRIAL;
    const x = await this.change(run, (r) => {
      if (r.phase !== "running") return false;
      if (!fixedEnv(this.env)) {
        r.phase = "expired";
        r.signal = "expiry";
        r.finished = Date.now();
        return;
      }
      if (++r.ticks >= LIMIT) {
        r.phase = "done";
        r.finished = Date.now();
      }
    });
    if (x?.phase === "running") await this.store.setAlarm(Date.now() + INTERVAL);
  }
  async fetch(req) {
    if (!fixedEnv(this.env)) return empty(404);
    const u = new URL(req.url),
      run = this.env.STOP_TRIAL;
    if (u.pathname === OBS) return js(view(await this.store.get("stop-run")));
    if (u.pathname !== PATH) return empty(404);
    if (!["POST", "DELETE"].includes(req.method))
      return new Response(null, { status: 405, headers: { ...cache, Allow: "POST, DELETE" } });
    const sid = req.headers.get("MCP-Session-Id") || "";
    const liveSession =
      uuid.test(sid) && (await this.store.get("stop-session:" + sid)) > Date.now();
    if (req.method === "DELETE") {
      if (!liveSession) return empty(404);
      await this.store.delete("stop-session:" + sid);
      await this.change(run, (r) => {
        if (r.sid === sid && r.phase === "running") {
          r.sessionClosed = true;
          return;
        }
        return false;
      });
      return empty(200);
    }
    let q;
    try {
      const b = await req.text();
      if (b.length > 8192) return fail(null, -32600, "Synthetic body too large", 413);
      q = JSON.parse(b);
    } catch {
      return fail(null, -32700, "Malformed JSON");
    }
    if (!q || Array.isArray(q) || q.jsonrpc !== "2.0" || typeof q.method !== "string")
      return fail(null, -32600, "Invalid JSON-RPC request");
    const { method, id } = q,
      p = q.params || {};
    if (method === "server/discover")
      return ok(id, {
        resultType: "complete",
        serverInfo: { name: "cursor-synthetic-stop-only", version: "1.0.0" },
        capabilities: { tools: {} },
        supportedVersions: [V],
      });
    if (method === "initialize") {
      if (!allowedId(id)) return fail(null, -32600, "Request ID required");
      const next = await this.freshSession();
      if (!next) return fail(id, -32000, "Synthetic session cap", 429);
      return ok(
        id,
        {
          protocolVersion: V,
          capabilities: { tools: {} },
          serverInfo: { name: "cursor-synthetic-stop-only", version: "1.0.0" },
        },
        { "MCP-Session-Id": next },
      );
    }
    if (method === "notifications/cancelled" && !Object.hasOwn(q, "id") && allowedId(p.requestId)) {
      await this.stopOn(liveSession ? sid : null, p.requestId);
      return liveSession ? empty(202) : empty(404);
    }
    if (!liveSession)
      return fail(allowedId(id) ? id : null, -32000, "Unknown or missing MCP session", 404);
    const proto = req.headers.get("MCP-Protocol-Version");
    if (proto && proto !== V)
      return fail(allowedId(id) ? id : null, -32600, "Unsupported protocol version");
    if (method === "notifications/initialized" && !Object.hasOwn(q, "id")) return empty(202);
    if (!allowedId(id)) return empty(202);
    const headers = { "MCP-Session-Id": sid };
    if (method === "ping") return ok(id, {}, headers);
    if (method === "tools/list") return ok(id, { tools: toolInfo }, headers);
    if (method !== "tools/call") return fail(id, -32601, "Unsupported method", 404);
    if (
      (p.name !== "core_liveness_status" && p.name !== "core_liveness_wait") ||
      p.arguments?.run !== run ||
      Object.keys(p.arguments || {}).length !== 1
    )
      return fail(id, -32602, "Expected the authorized synthetic run only");
    if (p.name === "core_liveness_status")
      return ok(id, textResult(view(await this.store.get("stop-run"))), headers);
    if (!(req.headers.get("Accept") || "").includes("text/event-stream"))
      return fail(id, -32600, "SSE Accept required");
    const token = p._meta?.progressToken;
    const started = await this.start(run, sid, id, token);
    if (!started) return fail(id, -32602, "Synthetic run already used");
    await this.store.setAlarm(Date.now() + INTERVAL);
    const state = this.state,
      store = this.store,
      record = this.change.bind(this),
      te = new TextEncoder();
    let closed = false;
    const stream = new ReadableStream({
      start(controller) {
        const emit = (x) => {
          if (!closed) controller.enqueue(te.encode("data: " + JSON.stringify(x) + "\n\n"));
        };
        state.waitUntil(
          (async () => {
            let last = -1;
            try {
              while (!closed) {
                const r = await store.get("stop-run");
                if (!r || r.phase !== "running") {
                  if (r?.phase === "done")
                    emit({ jsonrpc: "2.0", id, result: textResult(view(r)) });
                  if (!closed) controller.close();
                  break;
                }
                if (r.progressTokenPresent && r.ticks !== last)
                  emit({
                    jsonrpc: "2.0",
                    method: "notifications/progress",
                    params: { progressToken: token, progress: r.ticks, total: LIMIT },
                  });
                last = r.ticks;
                await new Promise((res) => setTimeout(res, 250));
              }
            } catch (e) {
              if (!closed)
                try {
                  controller.error(e);
                } catch {}
            }
          })(),
        );
      },
      cancel() {
        closed = true;
        state.waitUntil(
          record(run, (r) => {
            r.streamClosed = true;
          }),
        );
      },
    });
    return new Response(stream, {
      status: 200,
      headers: {
        ...cache,
        ...headers,
        "Content-Type": "text/event-stream",
        "X-Accel-Buffering": "no",
      },
    });
  }
}
