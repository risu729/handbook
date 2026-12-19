import http from "node:http";
import { randomUUID } from "node:crypto";
import { setTimeout as wait } from "node:timers/promises";
const version = "2025-11-25",
  name = "synthetic_legacy_task";
const fixed = (text) => ({ content: [{ type: "text", text }] });
const sessions = new Map(),
  ts = (x) => new Date(x).toISOString(),
  ttl = 90000;
const valid = (x) => x === "done" || x === "cancel";
function state(id, r) {
  return {
    taskId: id,
    status: r.cancel ? "cancelled" : Date.now() < r.ready ? "working" : "completed",
    createdAt: ts(r.created),
    lastUpdatedAt: ts(r.cancel || (Date.now() < r.ready && r.created) || r.ready),
    ttl,
    pollInterval: 500,
  };
}
const server = http.createServer(async (req, res) => {
  const json = (body, status = 200, extra = {}) => {
    res.writeHead(status, {
      "content-type": "application/json",
      "cache-control": "no-store",
      ...extra,
    });
    res.end(JSON.stringify(body));
  };
  if (req.url !== "/mcp") {
    res.writeHead(404).end();
    return;
  }
  const session = req.headers["mcp-session-id"],
    rows = sessions.get(session);
  if (req.method === "DELETE") {
    if (rows) {
      sessions.delete(session);
      console.log(JSON.stringify({ method: "HTTP DELETE", state: "closed" }));
      res.writeHead(204).end();
    } else res.writeHead(404).end();
    return;
  }
  if (req.method !== "POST") {
    res.writeHead(405).end();
    return;
  }
  let s = "";
  for await (const c of req) {
    s += c;
    if (s.length > 8192) {
      res.writeHead(413).end();
      return;
    }
  }
  let m;
  try {
    m = JSON.parse(s);
  } catch {
    json({}, 400);
    return;
  }
  const { id, method, params = {} } = m;
  const log = (state, extra = {}) => console.log(JSON.stringify({ method, state, ...extra }));
  const ok = (result, headers) => json({ jsonrpc: "2.0", id, result }, 200, headers);
  const error = (code, message, status = 200) =>
    json({ jsonrpc: "2.0", id, error: { code, message } }, status);
  if (method === "initialize") {
    if (params.protocolVersion !== version) {
      log("wrong version");
      error(-32602, "Legacy 2025-11-25 only", 400);
      return;
    }
    if (sessions.size >= 2) {
      error(-32603, "Synthetic capacity");
      return;
    }
    const sid = randomUUID();
    sessions.set(sid, new Map());
    log("2025-11-25", { clientTasks: !!params.capabilities?.tasks });
    ok(
      {
        protocolVersion: version,
        serverInfo: { name: "synthetic-legacy-web-tasks", version: "1.0.0" },
        capabilities: {
          tools: {},
          tasks: { list: {}, cancel: {}, requests: { tools: { call: {} } } },
        },
      },
      { "mcp-session-id": sid },
    );
    return;
  }
  if (!rows) {
    log("unknown session");
    error(-32600, "Synthetic session required", 404);
    return;
  }
  if (req.headers["mcp-protocol-version"] !== version) {
    log("wrong version");
    error(-32602, "Legacy 2025-11-25 only", 400);
    return;
  }
  if (method.startsWith("notifications/")) {
    log("accepted notice");
    res.writeHead(202).end();
    return;
  }
  if (method === "tools/list") {
    log("ok");
    ok({
      tools: [
        {
          name,
          description: "Fixed toy only, no external actions.",
          inputSchema: {
            type: "object",
            properties: { mode: { type: "string", enum: ["done", "cancel"] } },
            required: ["mode"],
            additionalProperties: false,
          },
          execution: { taskSupport: "optional" },
          annotations: { readOnlyHint: true, openWorldHint: false },
        },
      ],
    });
    return;
  }
  for (const [k, r] of rows) if (Date.now() - r.created >= ttl) rows.delete(k);
  if (method === "tools/call") {
    const mode = params.arguments?.mode;
    if (params.name !== name || !valid(mode)) {
      error(-32602, "Fixed mode only");
      return;
    }
    if (!params.task) {
      log("sync", { mode, task: false });
      ok(fixed("SYNTHETIC_LEGACY_WEB_SYNC"));
      return;
    }
    if (rows.size >= 6) {
      error(-32603, "Synthetic capacity");
      return;
    }
    const created = Date.now(),
      tid = randomUUID(),
      r = { created, ready: created + (mode === "cancel" ? 45000 : 3000), mode };
    rows.set(tid, r);
    log("create", { mode, task: true, ttlPresent: Number.isFinite(params.task.ttl) });
    ok({ task: state(tid, r) });
    return;
  }
  if (method === "tasks/list") {
    log("ok", { count: rows.size });
    ok({ tasks: [...rows].map(([x, r]) => state(x, r)) });
    return;
  }
  if (!["tasks/get", "tasks/result", "tasks/cancel"].includes(method)) {
    log("not implemented");
    error(-32601, "Not implemented");
    return;
  }
  const r = rows.get(params.taskId);
  if (!r) {
    log("unknown task");
    error(-32602, "Unknown toy task");
    return;
  }
  if (method === "tasks/get") {
    const q = state(params.taskId, r);
    log(q.status, { mode: r.mode });
    ok(q);
    return;
  }
  if (method === "tasks/cancel") {
    if (state(params.taskId, r).status === "working") r.cancel = Date.now();
    const q = state(params.taskId, r);
    log(q.status, { mode: r.mode });
    ok(q);
    return;
  }
  log("requested", { mode: r.mode, taskState: state(params.taskId, r).status });
  while (state(params.taskId, r).status === "working" && !res.destroyed) await wait(100);
  const final = state(params.taskId, r).status;
  if (res.destroyed) {
    log("stream closed", { mode: r.mode });
    return;
  }
  log(final, { mode: r.mode });
  if (final === "cancelled") error(-32603, "Synthetic task cancelled");
  else
    ok({
      ...fixed("SYNTHETIC_LEGACY_WEB_DONE"),
      _meta: { "io.modelcontextprotocol/related-task": { taskId: params.taskId } },
    });
});
export default server;
