import http from "node:http";
import { randomUUID } from "node:crypto";
import { setTimeout as wait } from "node:timers/promises";
const version = "2025-11-25",
  name = "synthetic_legacy_task_form";
const fixed = (text) => ({ content: [{ type: "text", text }] });
const sessions = new Map(),
  ts = (x) => new Date(x).toISOString(),
  ttl = 90000;
const pending = new Map(),
  openStreams = new Map(),
  related = "io.modelcontextprotocol/related-task";
const valid = (x) => x === "input";
function state(id, r) {
  return {
    taskId: id,
    status: r.cancel
      ? "cancelled"
      : Date.now() < r.ready
        ? "working"
        : !r.answer
          ? "input_required"
          : "completed",
    createdAt: ts(r.created),
    lastUpdatedAt: ts(r.cancel || (Date.now() < r.ready && r.created) || r.ready),
    ttl,
    pollInterval: 500,
  };
}
http
  .createServer(async (req, res) => {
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
        openStreams.get(session)?.end();
        openStreams.delete(session);
        sessions.delete(session);
        console.log(JSON.stringify({ method: "HTTP DELETE", state: "closed" }));
        res.writeHead(204).end();
      } else res.writeHead(404).end();
      return;
    }
    if (req.method === "GET") {
      const validGet =
        !!rows &&
        req.headers["mcp-protocol-version"] === version &&
        String(req.headers.accept || "").includes("text/event-stream");
      console.log(
        JSON.stringify({
          method: "HTTP GET",
          state: validGet ? "same-session SSE opened" : "not a negotiated SSE request",
        }),
      );
      if (!validGet) {
        res.writeHead(400).end();
        return;
      }
      openStreams.get(session)?.end();
      openStreams.set(session, res);
      res.writeHead(200, { "content-type": "text/event-stream", "cache-control": "no-store" });
      res.flushHeaders();
      res.write(": ready\n\n");
      res.on("close", () => {
        if (openStreams.get(session) === res) openStreams.delete(session);
      });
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
      log("2025-11-25", {
        clientTasks: !!params.capabilities?.tasks,
        clientElicitation: Object.hasOwn(params.capabilities || {}, "elicitation"),
      });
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
    if (!method) {
      const p = pending.get(id);
      if (!p || p.session !== session) {
        log("unexpected response");
        res.writeHead(404).end();
        return;
      }
      const candidate = m.result?.content?.choice;
      const relatedMeta = m.result?._meta?.[related];
      const relatedCorrect = relatedMeta?.taskId === p.taskId;
      const responseMetaPresent = Object.hasOwn(m.result || {}, "_meta");
      const relatedKeyPresent = Object.hasOwn(m.result?._meta || {}, related);
      const relatedTaskIdPresent = Object.hasOwn(relatedMeta || {}, "taskId");
      const misplacedAtEnvelope = Object.hasOwn(m._meta || {}, related);
      const accepted = m.result?.action === "accept" && candidate === "BLUE" && relatedCorrect;
      p.row.answer = accepted ? "BLUE" : "REJECTED";
      p.row.ready = Date.now() + 500;
      pending.delete(id);
      console.log(
        JSON.stringify({
          method: "elicitation response",
          accepted,
          responseMetaPresent,
          relatedKeyPresent,
          relatedTaskIdPresent,
          relatedCorrect,
          misplacedAtEnvelope,
          actionAccepted: m.result?.action === "accept",
          fixedChoice: candidate === "BLUE",
          jsonError: !!m.error,
        }),
      );
      res.writeHead(202).end();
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
              properties: { mode: { type: "string", enum: ["input"] } },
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
        r = { created, ready: created + 650, mode };
      rows.set(tid, r);
      wait(900).then(() => {
        const s = openStreams.get(session);
        if (
          !s ||
          s.destroyed ||
          r.formSent ||
          !sessions.has(session) ||
          state(tid, r).status !== "input_required"
        ) {
          console.log(
            JSON.stringify({
              method: "elicitation/create",
              state: "no active same-session GET SSE at input_required",
            }),
          );
          return;
        }
        r.formSent = true;
        const rid = "form-" + randomUUID();
        pending.set(rid, { row: r, taskId: tid, session });
        const payload = {
          jsonrpc: "2.0",
          id: rid,
          method: "elicitation/create",
          params: {
            mode: "form",
            message: "Synthetic task on legacy GET SSE. Choose BLUE only.",
            requestedSchema: {
              type: "object",
              properties: { choice: { type: "string", enum: ["BLUE"] } },
              required: ["choice"],
            },
            _meta: { [related]: { taskId: tid } },
          },
        };
        s.write("event: message\ndata: " + JSON.stringify(payload) + "\n\n");
        console.log(
          JSON.stringify({
            method: "elicitation/create",
            state: "sent on same-session GET SSE",
            hasRelatedTask: true,
          }),
        );
        wait(50000).then(() => pending.delete(rid));
      });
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
    const deadline = Date.now() + 40000;
    while (
      ["working", "input_required"].includes(state(params.taskId, r).status) &&
      Date.now() < deadline &&
      !res.destroyed
    )
      await wait(100);
    if (res.destroyed) {
      log("result stream closed");
      return;
    }
    if (r.answer === "BLUE") {
      log("completed", { mode: "input" });
      ok({
        ...fixed("SYNTHETIC_LEGACY_GET_FORM_BLUE"),
        _meta: { [related]: { taskId: params.taskId } },
      });
    } else {
      log("no valid related Form response");
      error(-32603, "No valid related Form response");
    }
    return;
  })
  .listen(46477, "127.0.0.1");
