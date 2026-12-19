const V = "2026-07-28",
  OLD = "2025-11-25",
  NS = "io.modelcontextprotocol/",
  SUB = NS + "subscriptionId";
const R = "core://synthetic-change/main.txt";
const SERVER = { name: "synthetic-core-stop-and-changes", version: "1.0.0" };
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/;
const CAP = {
  tools: { listChanged: true },
  prompts: { listChanged: true },
  resources: { subscribe: true, listChanged: true },
};
const LIMIT = 16,
  TICK = 550,
  TTL = 180000,
  MAX = 48;
const BASE = { "Cache-Control": "no-store", "X-Content-Type-Options": "nosniff" };
const SSE = {
  ...BASE,
  "Content-Type": "text/event-stream",
  "Cache-Control": "no-cache, no-store, no-transform",
  "X-Accel-Buffering": "no",
};
const obj = (x) => !!x && typeof x === "object" && !Array.isArray(x);
const cache = { ttlMs: 0, cacheScope: "public" };
const envelope = (id, result) => ({ jsonrpc: "2.0", id, result });
const complete = (modern, result) => ({ ...(modern && { resultType: "complete" }), ...result });
const plain = (id, result, modern) =>
  Response.json(envelope(id, complete(modern, result)), { headers: BASE });
const err = (id, code, message, status = 400) =>
  Response.json({ jsonrpc: "2.0", id, error: { code, message } }, { status, headers: BASE });
const note = (method, p) => ({ jsonrpc: "2.0", method, params: p });
const lines = (x) => new TextEncoder().encode("data: " + JSON.stringify(x) + "\n\n");
const schema = (run = false) => ({
  type: "object",
  properties: run ? { run: { type: "string", pattern: UUID.source } } : {},
  required: run ? ["run"] : [],
  additionalProperties: false,
});
const tools = [
  {
    name: "core_liveness_wait",
    description:
      "Wait for at most 9 seconds, doing only a bounded synthetic tick. For cancellation testing.",
    inputSchema: schema(true),
    annotations: { readOnlyHint: false, destructiveHint: false, openWorldHint: false },
  },
  {
    name: "core_liveness_status",
    description:
      "Read synthetic work status independently by its random trial UUID. No other data.",
    inputSchema: schema(true),
    annotations: { readOnlyHint: true, destructiveHint: false, openWorldHint: false },
  },
  {
    name: "core_change_once",
    description: "Increment the synthetic catalog and fake resource revision; no external effect.",
    inputSchema: schema(),
    annotations: { readOnlyHint: false, destructiveHint: false, openWorldHint: false },
  },
];
const data = (x) => ({
  content: [{ type: "text", text: JSON.stringify(x) }],
  structuredContent: x,
  isError: false,
});
const fakeResource = (uri, name) => ({ uri, name, mimeType: "text/plain" });
const fakePrompt = (name) => ({
  name,
  description: "Inert synthetic prompt marker",
  arguments: [],
});
const safeView = (x) =>
  x
    ? { phase: x.phase, ticks: x.ticks, limit: LIMIT, signal: x.signal, version: x.version }
    : { phase: "unknown", ticks: 0, limit: LIMIT, signal: null };
async function read(req) {
  if (!req.body) throw Error();
  let n = 0,
    text = "",
    dec = new TextDecoder();
  const reader = req.body.getReader();
  for (;;) {
    const it = await reader.read();
    if (it.done) break;
    n += it.value.length;
    if (n > 8192) {
      await reader.cancel();
      throw Error();
    }
    text += dec.decode(it.value, { stream: true });
  }
  return JSON.parse(text + dec.decode());
}
async function ledger(env, method, p = {}) {
  const r = await env.CORE_STATE.getByName("fixed-synthetic-ledger-v1").fetch(
    "https://synthetic.invalid/" + method,
    { method: "POST", body: JSON.stringify(p) },
  );
  return r.json();
}
function delay(ms, signal) {
  return new Promise((resolve) => {
    if (signal?.aborted) {
      resolve();
      return;
    }
    let timer;
    const done = () => {
      clearTimeout(timer);
      signal?.removeEventListener("abort", done);
      resolve();
    };
    timer = setTimeout(done, ms);
    signal?.addEventListener("abort", done, { once: true });
  });
}
function pipe(req, ctx, onFinish, modern = true) {
  let controller,
    gone = false,
    finished = false,
    signal = "";
  const abort = new AbortController();
  function drop(kind) {
    if (finished || gone) return;
    gone = true;
    signal = kind;
    if (modern) abort.abort();
  }
  const watcher = () => drop("request.signal");
  if (req.signal?.aborted) watcher();
  else req.signal?.addEventListener("abort", watcher, { once: true });
  const stream = new ReadableStream({
    start(c) {
      controller = c;
    },
    cancel() {
      drop("stream.cancel");
    },
  });
  const ctxStream = {
    get gone() {
      return gone;
    },
    get cause() {
      return signal;
    },
    wait: (ms) => delay(ms, abort.signal),
    emit(x) {
      if (gone) return;
      try {
        controller.enqueue(lines(x));
      } catch {
        drop("enqueue.closed");
      }
    },
    close() {
      if (finished) return;
      finished = true;
      req.signal?.removeEventListener("abort", watcher);
      if (!gone)
        try {
          controller.close();
        } catch {}
    },
  };
  ctx.waitUntil(
    Promise.resolve()
      .then(() => onFinish(ctxStream))
      .catch(() => {})
      .finally(() => ctxStream.close()),
  );
  return new Response(stream, { headers: SSE });
}
const subscriptionMethods = {
  toolsListChanged: "notifications/tools/list_changed",
  promptsListChanged: "notifications/prompts/list_changed",
  resourcesListChanged: "notifications/resources/list_changed",
};
export default {
  async fetch(req, env, ctx) {
    const url = new URL(req.url),
      origin = req.headers.get("Origin");
    if (url.pathname !== "/mcp") return new Response("Not found", { status: 404, headers: BASE });
    if (origin && origin !== url.origin)
      return new Response("Invalid Origin", { status: 403, headers: BASE });
    if (req.method !== "POST")
      return new Response("POST required", { status: 405, headers: { ...BASE, Allow: "POST" } });
    let q;
    try {
      q = await read(req);
    } catch {
      return err(null, -32700, "Malformed or oversized JSON");
    }
    if (
      !obj(q) ||
      q.jsonrpc !== "2.0" ||
      typeof q.method !== "string" ||
      ("params" in q && !obj(q.params))
    )
      return err(null, -32600, "Expected one request");
    const { method, id } = q,
      p = q.params ?? {},
      wire = req.headers.get("Mcp-Protocol-Version"),
      body = p._meta?.[NS + "protocolVersion"];
    const modern = Boolean(
      body || wire === V || method === "server/discover" || method === "subscriptions/listen",
    );
    const valid = ["string", "number"].includes(typeof id);
    if (modern && (!wire || wire !== body || req.headers.get("Mcp-Method") !== method))
      return err(valid ? id : null, -32020, "Missing or mismatched MCP metadata");
    if ((modern && wire !== V) || (!modern && wire && wire !== OLD))
      return err(valid ? id : null, -32022, "Unsupported protocol");
    if (!modern && method === "notifications/initialized" && !valid)
      return new Response(null, { status: 202, headers: BASE });
    if (!modern && method === "notifications/cancelled" && !valid) {
      if (UUID.test(p.requestId ?? ""))
        await ledger(env, "stop", {
          run: p.requestId,
          cause: "notifications/cancelled",
          version: OLD,
        });
      return new Response(null, { status: 202, headers: BASE });
    }
    if (!valid) return err(null, -32600, "Expected a request ID");
    if (!modern && method === "initialize")
      return plain(
        id,
        {
          protocolVersion: OLD,
          serverInfo: SERVER,
          capabilities: { tools: {}, prompts: {}, resources: {} },
        },
        false,
      );
    if (method === "server/discover")
      return plain(
        id,
        { ...cache, serverInfo: SERVER, supportedVersions: [V, OLD], capabilities: CAP },
        true,
      );
    if (method === "ping") return plain(id, {}, modern);
    if (method === "tools/list") {
      const { revision } = await ledger(env, "snapshot");
      const extra =
        revision > 0
          ? [
              {
                name: "core_tick_revision_" + revision,
                description: "Contains no external state",
                inputSchema: schema(),
                annotations: { readOnlyHint: true },
              },
            ]
          : [];
      return plain(id, { ...(modern && cache), tools: [...tools, ...extra] }, modern);
    }
    if (method === "resources/list") {
      const { revision } = await ledger(env, "snapshot");
      return plain(
        id,
        {
          ...(modern && cache),
          resources: [
            fakeResource(R, "Synthetic text"),
            ...(revision > 0
              ? [
                  fakeResource(
                    "core://synthetic-change/revision-" + revision + ".txt",
                    "Synthetic revision " + revision,
                  ),
                ]
              : []),
          ],
        },
        modern,
      );
    }
    if (method === "prompts/list") {
      const { revision } = await ledger(env, "snapshot");
      return plain(
        id,
        {
          ...(modern && cache),
          prompts: [
            fakePrompt("core_change_baseline"),
            ...(revision > 0 ? [fakePrompt("core_change_revision_" + revision)] : []),
          ],
        },
        modern,
      );
    }
    if (
      ["tools/call", "resources/read", "prompts/get"].includes(method) &&
      modern &&
      req.headers.get("Mcp-Name") !== (p.name ?? p.uri)
    )
      return err(id, -32020, "Mcp-Name mismatch");
    if (method === "resources/read") {
      const { revision } = await ledger(env, "snapshot");
      if (
        p.uri !== R &&
        (revision <= 0 || p.uri !== "core://synthetic-change/revision-" + revision + ".txt")
      )
        return err(id, -32602, "Unknown synthetic resource");
      return plain(
        id,
        {
          ...(modern && cache),
          contents: [
            { uri: p.uri, mimeType: "text/plain", text: "SYNTHETIC_RESOURCE_REVISION_" + revision },
          ],
        },
        modern,
      );
    }
    if (method === "prompts/get") {
      const { revision } = await ledger(env, "snapshot");
      if (
        p.name !== "core_change_baseline" &&
        (revision <= 0 || p.name !== "core_change_revision_" + revision)
      )
        return err(id, -32602, "Unknown synthetic prompt");
      return plain(
        id,
        {
          description: "Inert synthetic marker",
          messages: [
            {
              role: "user",
              content: { type: "text", text: "SYNTHETIC_PROMPT_REVISION_" + revision },
            },
          ],
        },
        modern,
      );
    }
    if (method === "subscriptions/listen") {
      const requested = p.notifications ?? {};
      if (!obj(requested)) return err(id, -32602, "Expected notification filter");
      const allow = {};
      for (const key of Object.keys(subscriptionMethods))
        if (requested[key] === true) allow[key] = true;
      if (
        Array.isArray(requested.resourceSubscriptions) &&
        requested.resourceSubscriptions.includes(R)
      )
        allow.resourceSubscriptions = [R];
      const meta = { _meta: { [SUB]: id } };
      const { revision: initial } = await ledger(env, "snapshot");
      return pipe(req, ctx, async (s) => {
        let previous = initial;
        s.emit(note("notifications/subscriptions/acknowledged", { ...meta, notifications: allow }));
        for (let i = 0; i < 24 && !s.gone; i++) {
          await s.wait(300);
          if (s.gone) break;
          const { revision } = await ledger(env, "snapshot");
          if (revision !== previous) {
            for (const [k, m] of Object.entries(subscriptionMethods))
              if (allow[k]) s.emit(note(m, meta));
            if (allow.resourceSubscriptions)
              s.emit(note("notifications/resources/updated", { ...meta, uri: R }));
            previous = revision;
          }
        }
        if (!s.gone) s.emit(envelope(id, complete(true, meta)));
      });
    }
    if (method !== "tools/call") return err(id, -32601, "Method not found", 404);
    const a = p.arguments ?? {};
    if (!obj(a)) return err(id, -32602, "Expected tool arguments");
    if (p.name === "core_change_once" && !Object.keys(a).length) {
      const revision = await ledger(env, "change");
      if (revision.error) return err(id, -32000, "Synthetic change budget exhausted", 429);
      return plain(
        id,
        data({ status: "SYNTHETIC_CORE_CHANGE_COMMITTED", revision: revision.revision }),
        modern,
      );
    }
    if (["core_liveness_status", "core_liveness_wait"].includes(p.name)) {
      if (Object.keys(a).length !== 1 || !UUID.test(a.run ?? ""))
        return err(id, -32602, "Expected exactly one random trial UUID");
      if (p.name === "core_liveness_status")
        return plain(id, data(await ledger(env, "status", { run: a.run })), modern);
      if (!modern && id !== a.run)
        return err(
          id,
          -32602,
          "Legacy control scopes cancellation to the trial UUID used as request ID",
        );
      const version = modern ? V : OLD,
        begin = await ledger(env, "start", { run: a.run, version });
      if (!begin.ok)
        return err(id, -32000, "Already started or synthetic trial budget exhausted", 429);
      const token = p._meta?.progressToken;
      return pipe(
        req,
        ctx,
        async (s) => {
          const notify = (ticks) => {
            if (typeof token === "number" || typeof token === "string")
              s.emit(
                note("notifications/progress", {
                  progressToken: token,
                  progress: ticks,
                  total: LIMIT,
                }),
              );
          };
          notify(0);
          for (let i = 0; i < LIMIT; i++) {
            await s.wait(TICK);
            if (modern && s.gone) {
              await ledger(env, "stop", { run: a.run, version, cause: s.cause });
              return;
            }
            const n = await ledger(env, "tick", { run: a.run });
            if (n.phase !== "running" && n.phase !== "done") return;
            notify(n.ticks);
            if (n.phase === "done") {
              s.emit(envelope(id, complete(modern, data(n))));
              return;
            }
          }
        },
        modern,
      );
    }
    if (/^core_tick_revision_\d+$/.test(p.name ?? "") && !Object.keys(a).length) {
      const { revision } = await ledger(env, "snapshot");
      if (revision > 0 && p.name === "core_tick_revision_" + revision)
        return plain(id, data({ status: "SYNTHETIC_TOOL_REVISION_" + revision }), modern);
    }
    return err(id, -32602, "Unknown synthetic tool or arguments");
  },
};
export class CoreState {
  constructor(state) {
    this.store = state.storage;
  }
  async alarm() {
    await this.store.transaction(async (s) => {
      const d = await s.get("d");
      if (!d) return;
      const now = Date.now();
      for (const [k, v] of Object.entries(d.runs)) if (now >= v.expires) delete d.runs[k];
      if (!Object.keys(d.runs).length && now >= d.last + TTL) {
        await s.delete("d");
        return;
      }
      await s.put("d", d);
      await s.setAlarm(now + 60000);
    });
  }
  async fetch(req) {
    const kind = new URL(req.url).pathname.slice(1),
      a = await req.json(),
      now = Date.now();
    const result = await this.store.transaction(async (s) => {
      const d = (await s.get("d")) ?? { runs: {}, revision: 0, last: 0 };
      if (kind === "snapshot") return { revision: d.revision };
      if (kind === "status") {
        const r = d.runs[a.run];
        return safeView(r && now < r.expires ? r : null);
      }
      if (kind === "change") {
        if (d.last > now - 250) return { error: "too_soon" };
        d.last = now;
        d.revision = (d.revision % 100000) + 1;
        await s.put("d", d);
        if (!(await s.getAlarm())) await s.setAlarm(now + 60000);
        return { revision: d.revision };
      }
      if (!UUID.test(a.run ?? "")) return { error: "invalid" };
      let run = d.runs[a.run];
      if (kind === "start") {
        for (const [k, v] of Object.entries(d.runs)) if (now >= v.expires) delete d.runs[k];
        if (d.runs[a.run] || Object.keys(d.runs).length >= MAX) return { ok: false };
        run = d.runs[a.run] = {
          version: a.version,
          phase: "running",
          ticks: 0,
          signal: null,
          expires: now + TTL,
        };
        await s.put("d", d);
        if (!(await s.getAlarm())) await s.setAlarm(now + 60000);
        return { ok: true };
      }
      if (!run || run.expires <= now || run.phase !== "running")
        return safeView(run && now < run.expires ? run : null);
      if (kind === "stop" && run.version === a.version) {
        run.phase = "cancelled";
        run.signal = a.cause;
        await s.put("d", d);
        return safeView(run);
      }
      if (kind === "tick") {
        if (++run.ticks >= LIMIT) run.phase = "done";
        await s.put("d", d);
      }
      return safeView(run);
    });
    return Response.json(result, { headers: BASE });
  }
}
