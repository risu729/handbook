const EXT = "io.modelcontextprotocol/files",
  V = "2026-07-28";
const NAME = "synthetic_verify_file",
  DL = "synthetic_download_file";
const MIME = "text/plain",
  FIXED = "SYNTHETIC_MCP_FILE_261217\n";
const BYTES = new TextEncoder().encode(FIXED),
  MAX = 32;
const INFO = { name: "synthetic-files-draft", version: "1.0.0" };
const meta = "io.modelcontextprotocol/clientCapabilities";
const J = (value, status = 200) =>
  new Response(JSON.stringify(value), {
    status,
    headers: { "content-type": "application/json", "cache-control": "no-store" },
  });
const EMPTY = () => new Response(null, { status: 204, headers: { "cache-control": "no-store" } });
const rpc = (id, r) => J({ jsonrpc: "2.0", id, result: { resultType: "complete", ...r } });
const error = (id, code, message, data) =>
  J({ jsonrpc: "2.0", id, error: { code, message, ...(data ? { data } : {}) } });
const textReply = (id, text, isError = false) =>
  rpc(id, { content: [{ type: "text", text }], ...(isError ? { isError: true } : {}) });
const missing = (id, cap) =>
  error(id, -32021, "Missing required client capability", {
    requiredCapabilities: { extensions: { [EXT]: { [cap]: {} } } },
  });
const rnd = () =>
  Array.from(crypto.getRandomValues(new Uint8Array(18)), (n) =>
    n.toString(16).padStart(2, "0"),
  ).join("");
const equal = (a, b) => a.length === b.length && a.every((n, i) => n === b[i]);
const b64 = (v) =>
  btoa(String.fromCharCode(...v))
    .replaceAll("+", "-")
    .replaceAll("/", "_")
    .replace(/=+$/, "");
const sha = async (v) => b64(new Uint8Array(await crypto.subtle.digest("SHA-256", v)));
const canon = (x) =>
  Array.isArray(x)
    ? JSON.stringify(x.map(canon))
    : x && typeof x === "object"
      ? JSON.stringify(
          Object.fromEntries(
            Object.keys(x)
              .sort()
              .map((k) => [k, canon(x[k])]),
          ),
        )
      : JSON.stringify(x);
function sameKeys(x, allowed) {
  return (
    x &&
    typeof x === "object" &&
    !Array.isArray(x) &&
    Object.keys(x).every((k) => allowed.includes(k))
  );
}
const inputSchema = {
  type: "object",
  required: ["file"],
  additionalProperties: false,
  properties: {
    mode: { enum: ["normal", "short"] },
    file: {
      type: "object",
      required: ["id", "mimeType", "size", "digest"],
      additionalProperties: false,
      "x-mcp-file": { accept: [MIME], maxSize: MAX },
      properties: {
        id: { type: "string", minLength: 1, maxLength: 128 },
        name: { type: "string", enum: ["synthetic.txt"] },
        mimeType: { const: MIME },
        size: { type: "integer", minimum: 0, maximum: MAX },
        digest: {
          type: "object",
          properties: {
            algorithm: { const: "sha-256" },
            value: { type: "string", pattern: "^[A-Za-z0-9_-]{43}$" },
          },
          required: ["algorithm", "value"],
          additionalProperties: false,
        },
        data: { type: "string" },
      },
    },
  },
};
async function bounded(req, max) {
  const cl = Number(req.headers.get("content-length"));
  if (cl > max) return null;
  const reader = req.body?.getReader();
  if (!reader) return new Uint8Array();
  const buffer = new Uint8Array(max);
  let n = 0;
  while (true) {
    const { value, done } = await reader.read();
    if (done) break;
    if (value.length > max - n) {
      void reader.cancel();
      return null;
    }
    buffer.set(value, n);
    n += value.length;
  }
  return buffer.slice(0, n);
}
export class SyntheticFileStage {
  constructor(ctx) {
    this.ctx = ctx;
  }
  async fetch(req) {
    const x = await req.json();
    return this.ctx.blockConcurrencyWhile(async () => {
      const st = this.ctx.storage,
        n = Date.now(),
        rows = (await st.get("active")) || {};
      for (const [k, v] of Object.entries(rows)) if (v.expires <= n) delete rows[k];
      async function persisted() {
        if (Object.keys(rows).length) {
          await st.put("active", rows);
          await st.setAlarm(Math.min(...Object.values(rows).map((x) => x.expires)));
        } else await st.delete("active");
      }
      if (x.kind === "request" || x.kind === "download") {
        if (Object.keys(rows).length > 24) return textReply(x.id, "SYNTHETIC_TEST_CAPACITY", true);
        const target = rnd(),
          state = rnd(),
          expires = n + (x.short ? 1900 : 25000);
        rows[target] = {
          kind: x.kind,
          state,
          expires,
          args: x.args,
          settings: x.settings,
          accepted: false,
          consumed: false,
          bytes: null,
        };
        await persisted();
        const prefix = x.kind === "request" ? "/synthetic-upload/" : "/synthetic-download/";
        const link = {
          path: prefix + target,
          credentials: "omit",
          expiresAt: new Date(expires).toISOString(),
        };
        if (x.kind === "download")
          return rpc(x.id, {
            content: [{ type: "text", text: "SYNTHETIC_DOWNLOAD_READY" }],
            _meta: {
              [EXT]: {
                downloads: [
                  {
                    ...link,
                    name: "synthetic.txt",
                    mimeType: MIME,
                    size: BYTES.length,
                    digest: { algorithm: "sha-256", value: await sha(BYTES) },
                  },
                ],
              },
            },
          });
        return rpc(x.id, {
          resultType: "input_required",
          requestState: state,
          _meta: {
            [EXT]: {
              uploads: [
                { ...link, fileId: x.fileId, method: "PUT", headers: { "Content-Type": MIME } },
              ],
            },
          },
        });
      }
      if (x.kind === "downloadGet") {
        const row = rows[x.target];
        if (!row || row.kind !== "download") return new Response("not found", { status: 404 });
        return new Response(BYTES, {
          headers: {
            "content-type": MIME,
            "content-length": String(BYTES.length),
            "cache-control": "no-store",
          },
        });
      }
      if (x.kind === "put") {
        const row = rows[x.target];
        if (!row || row.kind !== "request") return new Response("not found", { status: 404 });
        if (row.accepted || row.consumed) return new Response("already written", { status: 409 });
        const incoming = Uint8Array.from(x.bytes);
        if (!equal(incoming, BYTES))
          return new Response("synthetic payload mismatch", { status: 422 });
        row.bytes = x.bytes;
        row.accepted = true;
        await persisted();
        return EMPTY();
      }
      if (x.kind === "retry") {
        const row = Object.values(rows).find((v) => v.kind === "request" && v.state === x.state);
        if (!row || row.args !== x.args || row.settings !== x.settings || row.consumed)
          return error(x.id, -32602, "Invalid, expired, or completed request state");
        if (!row.accepted || !row.bytes || (await sha(Uint8Array.from(row.bytes))) !== x.digest)
          return textReply(x.id, "SYNTHETIC_FILE_NOT_CONFIRMED", true);
        row.consumed = true;
        await persisted();
        return textReply(x.id, "SYNTHETIC_FILE_OUT_OF_BAND_OK");
      }
      return new Response("not found", { status: 404 });
    });
  }
  async alarm() {
    const st = this.ctx.storage,
      n = Date.now(),
      rows = (await st.get("active")) || {};
    for (const [k, v] of Object.entries(rows)) if (v.expires <= n) delete rows[k];
    if (Object.keys(rows).length) {
      await st.put("active", rows);
      await st.setAlarm(Math.min(...Object.values(rows).map((x) => x.expires)));
    } else await st.delete("active");
  }
}
export default {
  async fetch(req, env) {
    const u = new URL(req.url);
    const doRequest = (x) =>
      env.FILE_STAGE.getByName("synthetic-stage-only").fetch("https://fixture.internal/", {
        method: "POST",
        body: JSON.stringify(x),
      });
    const target = /^\/mcp\/synthetic-(upload|download)\/([0-9a-f]{36})$/.exec(u.pathname);
    if (target) {
      if (req.headers.has("authorization") || req.headers.has("cookie") || u.search)
        return new Response("credentials not accepted", { status: 400 });
      if (target[1] === "download" && req.method === "GET")
        return doRequest({ kind: "downloadGet", target: target[2] });
      if (target[1] !== "upload" || req.method !== "PUT")
        return new Response("method not allowed", { status: 405 });
      if (req.headers.get("content-type") !== MIME)
        return new Response("wrong content type", { status: 415 });
      if (!req.headers.has("content-length"))
        return new Response("content length required", { status: 411 });
      const bytes = await bounded(req, MAX);
      if (bytes === null) return new Response("too large", { status: 413 });
      return doRequest({ kind: "put", target: target[2], bytes: [...bytes] });
    }
    if (u.pathname !== "/mcp") return new Response("not found", { status: 404 });
    if (req.headers.get("Authorization") !== "Bearer " + env.TEST_KEY || !env.TEST_KEY)
      return new Response("fixture authorization required", { status: 401 });
    if (req.method !== "POST") return new Response("method not allowed", { status: 405 });
    const buf = await bounded(req, 3000);
    if (buf === null) return new Response("too large", { status: 413 });
    let body;
    try {
      body = JSON.parse(new TextDecoder().decode(buf));
    } catch {
      return error(null, -32700, "Malformed synthetic request");
    }
    const { id = null, method, params = {} } = body || {};
    if (body?.jsonrpc !== "2.0" || typeof method !== "string" || !params)
      return error(id, -32600, "Invalid request");
    if (req.headers.get("mcp-protocol-version") !== V)
      return error(id, -32022, "Unsupported protocol version", { supported: [V] });
    if (
      req.headers.get("mcp-method") !== method ||
      (method === "tools/call" && req.headers.get("mcp-name") !== params.name)
    )
      return error(id, -32020, "Header mismatch");
    const caps = params._meta?.[meta]?.extensions?.[EXT],
      settings = canon(caps || {});
    const supported = caps && Object.hasOwn(caps, "upload"),
      download = caps && Object.hasOwn(caps, "download");
    if (method === "server/discover")
      return rpc(id, {
        _meta: { "io.modelcontextprotocol/serverInfo": INFO },
        supportedVersions: [V],
        ttlMs: 0,
        cacheScope: "private",
        capabilities: { tools: {}, extensions: { [EXT]: { upload: {}, maxInlineBytes: MAX } } },
      });
    if (method === "tools/list")
      return rpc(id, {
        ttlMs: 0,
        cacheScope: "private",
        tools: [
          ...(caps
            ? [
                {
                  name: NAME,
                  description: "Verify only a fixed synthetic file and return a marker.",
                  inputSchema,
                },
              ]
            : []),
          {
            name: DL,
            description: "Return only a fixed experimental synthetic download.",
            inputSchema: { type: "object", properties: {}, additionalProperties: false },
          },
        ],
      });
    if (method !== "tools/call") return error(id, -32601, "Unknown RPC");
    if (params.name === DL) {
      if (!download) return missing(id, "download");
      if (params.arguments && Object.keys(params.arguments).length)
        return error(id, -32602, "Invalid synthetic download request");
      return doRequest({ id, kind: "download" });
    }
    const a = params.arguments,
      f = a?.file;
    if (Object.hasOwn(params, "requestState")) {
      if (typeof params.requestState !== "string" || !f || params.name !== NAME)
        return error(id, -32602, "Invalid request state");
      return doRequest({
        id,
        kind: "retry",
        state: params.requestState,
        args: canon(a),
        settings,
        digest: f.digest?.value,
      });
    }
    if (
      params.name !== NAME ||
      !sameKeys(a, ["file", "mode"]) ||
      !sameKeys(f, ["id", "name", "size", "mimeType", "digest", "data"]) ||
      !(a.mode === undefined || ["normal", "short"].includes(a.mode)) ||
      typeof f.id !== "string" ||
      !/^[A-Za-z0-9_-]{1,128}$/.test(f.id) ||
      (f.name !== undefined && f.name !== "synthetic.txt") ||
      f.mimeType !== MIME ||
      !Number.isInteger(f.size) ||
      ![0, BYTES.length].includes(f.size) ||
      !sameKeys(f.digest, ["algorithm", "value"]) ||
      f.digest.algorithm !== "sha-256" ||
      typeof f.digest.value !== "string" ||
      !/^[A-Za-z0-9_-]{43}$/.test(f.digest.value)
    ) {
      return textReply(id, "SYNTHETIC_FILE_METADATA_REJECTED", true);
    }
    if (Object.hasOwn(f, "data") || f.size === 0) {
      if (
        Object.hasOwn(f, "data") &&
        (typeof f.data !== "string" || f.data.length > Math.ceil(MAX / 3) * 4)
      )
        return textReply(id, "SYNTHETIC_INLINE_REJECTED", true);
      let data;
      try {
        data = Uint8Array.from(atob(f.data ?? ""), (c) => c.charCodeAt(0));
      } catch {
        return textReply(id, "SYNTHETIC_INLINE_REJECTED", true);
      }
      if (
        data.length !== f.size ||
        (await sha(data)) !== f.digest.value ||
        !(f.size === 0 || equal(data, BYTES))
      )
        return textReply(id, "SYNTHETIC_INLINE_REJECTED", true);
      return textReply(id, f.size ? "SYNTHETIC_FILE_INLINE_OK" : "SYNTHETIC_EMPTY_WITHOUT_TARGET");
    }
    if (!supported) return missing(id, "upload");
    return doRequest({
      id,
      kind: "request",
      args: canon(a),
      settings,
      fileId: f.id,
      short: a.mode === "short",
    });
  },
};
