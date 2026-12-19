const CUR = "2026-07-28",
  OLD = "2025-11-25",
  NS = "io.modelcontextprotocol/";
const CACHE = { cacheScope: "public", ttlMs: 0 };
const SERVER = { name: "synthetic-core-output-schema-control", version: "1.0.0" };
const out = {
  type: "object",
  properties: { marker: { type: "string" }, value: { type: "integer" } },
  required: ["marker", "value"],
  additionalProperties: false,
};
const input = {
  type: "object",
  properties: {
    mode: { type: "string", enum: ["valid", "invalid_result", "tool_error", "mixed_types"] },
  },
  required: ["mode"],
  additionalProperties: false,
};
const tool = {
  name: "core_schema_probe",
  description:
    "Synthetic read-only output schema controls; one mode intentionally violates its declared schema for test purposes.",
  inputSchema: input,
  outputSchema: out,
  annotations: {
    readOnlyHint: true,
    destructiveHint: false,
    idempotentHint: true,
    openWorldHint: false,
  },
};
const text = (text) => ({ type: "text", text });
const response = (id, v, http = 200) =>
  Response.json(
    { jsonrpc: "2.0", id, ...v },
    { status: http, headers: { "Cache-Control": "no-store", "X-Content-Type-Options": "nosniff" } },
  );
const error = (id, code, message, http = 400) => response(id, { error: { code, message } }, http);
async function read(req) {
  let n = 0,
    s = "",
    d = new TextDecoder();
  if (!req.body) throw new Error("Missing");
  const r = req.body.getReader();
  for (;;) {
    const x = await r.read();
    if (x.done) break;
    n += x.value.length;
    if (n > 8192) {
      await r.cancel();
      throw new Error("Too long");
    }
    s += d.decode(x.value, { stream: true });
  }
  return JSON.parse(s + d.decode());
}
export default {
  async fetch(req) {
    const u = new URL(req.url),
      origin = req.headers.get("Origin");
    if (u.pathname !== "/mcp") return new Response("Not found", { status: 404 });
    if (origin && origin !== u.origin) return new Response("Forbidden", { status: 403 });
    if (req.method !== "POST") return new Response("POST required", { status: 405 });
    let q;
    try {
      q = await read(req);
    } catch {
      return error(null, -32700, "Bad JSON");
    }
    if (q?.jsonrpc !== "2.0" || typeof q.method !== "string")
      return error(null, -32600, "Bad request");
    const p = q.params ?? {},
      h = req.headers.get("Mcp-Protocol-Version"),
      body = p._meta?.[NS + "protocolVersion"];
    const modern = Boolean(body || h === CUR || q.method === "server/discover"),
      id = q.id;
    if (modern && (!h || h !== body || req.headers.get("Mcp-Method") !== q.method))
      return error(id ?? null, -32020, "Header mismatch");
    if ((modern && h !== CUR) || (!modern && h && h !== OLD))
      return error(id ?? null, -32022, "Version not supported");
    const ok = (x) => response(id, { result: { ...(modern && { resultType: "complete" }), ...x } });
    if (q.method === "notifications/initialized" && !modern && id === undefined)
      return new Response(null, { status: 202 });
    if (!["number", "string"].includes(typeof id)) return error(null, -32600, "Valid ID required");
    if (q.method === "initialize" && !modern)
      return ok({ protocolVersion: OLD, serverInfo: SERVER, capabilities: { tools: {} } });
    if (q.method === "server/discover")
      return ok({
        ...CACHE,
        supportedVersions: [CUR, OLD],
        serverInfo: SERVER,
        capabilities: { tools: {} },
      });
    if (q.method === "tools/list") return ok({ ...(modern && CACHE), tools: [tool] });
    if (q.method === "ping") return ok({});
    if (q.method !== "tools/call") return error(id, -32601, "Method not found", 404);
    if (modern && req.headers.get("Mcp-Name") !== p.name)
      return error(id, -32020, "Tool routing header mismatch");
    const mode = p.arguments?.mode;
    if (
      p.name !== tool.name ||
      !p.arguments ||
      Object.keys(p.arguments).length !== 1 ||
      !input.properties.mode.enum.includes(mode)
    )
      return error(id, -32602, "Invalid synthetic arguments");
    if (mode === "tool_error")
      return ok({ isError: true, content: [text("SYNTHETIC_SCHEMA_TOOL_ERROR")] });
    const marker =
      mode === "invalid_result"
        ? "SYNTHETIC_SCHEMA_INTENTIONAL_MISMATCH"
        : "SYNTHETIC_SCHEMA_MATCHES";
    const extra =
      mode === "mixed_types"
        ? [
            {
              type: "resource_link",
              uri: "core://synthetic-output/reference.txt",
              name: "Synthetic fixture reference",
              mimeType: "text/plain",
            },
            {
              type: "resource",
              resource: {
                uri: "core://synthetic-output/embedded.txt",
                mimeType: "text/plain",
                text: "SYNTHETIC_EMBEDDED_CONTENT",
              },
            },
          ]
        : [];
    return ok({
      isError: false,
      structuredContent: { marker, value: mode === "invalid_result" ? "42" : 42 },
      content: [text(marker), ...extra],
    });
  },
};
