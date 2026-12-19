const FILE_NAME = "mcp-widget-private-library-261219l-26b.txt",
  TOY = "SYNTHETIC_MCP_FILE_261218\n",
  UI = "ui://fixed-widget-private-library-261219l/index.html",
  MIME = "text/html;profile=mcp-app";
function widget(mode) {
  const name = "mcp-widget-private-library-261219l-26b.txt",
    toy = "SYNTHETIC_MCP_FILE_261218\n",
    btn = document.getElementById("action"),
    state = document.getElementById("state");
  const show = (key, info = {}) => (state.textContent = JSON.stringify({ status: key, ...info }));
  let ready = false;
  window.addEventListener("message", (e) => {
    if (
      ready ||
      e.source !== parent ||
      e.data?.jsonrpc !== "2.0" ||
      e.data?.id !== 1 ||
      e.data?.result?.protocolVersion !== "2026-01-26"
    )
      return;
    ready = true;
    parent.postMessage(
      { jsonrpc: "2.0", method: "ui/notifications/initialized", params: {} },
      e.origin === "null" ? "*" : e.origin,
    );
    if (
      typeof window.openai?.uploadFile !== "function" ||
      typeof window.openai?.selectFiles !== "function"
    ) {
      show("NATIVE_LIBRARY_HELPERS_UNAVAILABLE");
      return;
    }
    btn.disabled = false;
    show("NATIVE_LIBRARY_HELPERS_READY", { mode });
  });
  parent.postMessage(
    {
      jsonrpc: "2.0",
      id: 1,
      method: "ui/initialize",
      params: {
        protocolVersion: "2026-01-26",
        appInfo: { name: "Private fixed toy library check", version: "1.0.0" },
        appCapabilities: {},
      },
    },
    "*",
  );
  btn.addEventListener("click", async (e) => {
    if (!e.isTrusted || btn.disabled || !ready) return;
    btn.disabled = true;
    try {
      if (mode === "SAVE") {
        const f = new File([toy], name, { type: "text/plain" });
        if (f.size !== 26) return show("LOCAL_SIZE_MISMATCH");
        const r = await window.openai.uploadFile(f, { library: true });
        return show(
          typeof r?.fileId === "string" && r.fileId.length > 0
            ? "NATIVE_LIBRARY_UPLOAD_RECEIPT"
            : "NATIVE_LIBRARY_UPLOAD_NO_REFERENCE",
          { requestedLibrary: true, toyBytes: 26 },
        );
      }
      const r = await window.openai.selectFiles();
      const exact = Array.isArray(r) && r.length === 1 && r[0]?.fileName === name;
      if (!exact) return show("NO_EXACT_SINGLE_TOY_SELECTED");
      return show("NATIVE_PERSISTED_TOY_SELECTED", {
        count: 1,
        exactName: true,
        mimeTypeText: r[0]?.mimeType === "text/plain",
        hasReference: typeof r[0]?.fileId === "string" && r[0].fileId.length > 0,
      });
    } catch {
      return show(
        mode === "SAVE" ? "NATIVE_LIBRARY_UPLOAD_REJECTED" : "NATIVE_LIBRARY_PICKER_REJECTED",
      );
    }
  });
}
const entry = (m) => UI + "?mode=" + m;
const rpcText = (text) => ({ type: "text", text });
export default {
  async fetch(req, env) {
    const path = new URL(req.url);
    if (
      path.pathname !== "/mcp" ||
      path.search ||
      !env.FIXTURE_KEY ||
      req.headers.get("Authorization") !== "Bearer " + env.FIXTURE_KEY ||
      !(Number(env.EXPIRES_MS) > Date.now())
    )
      return new Response(null, { status: 404 });
    if (req.method === "GET") return new Response(null, { status: 405 });
    if (req.method !== "POST") return new Response(null, { status: 404 });
    let m;
    try {
      const body = await req.text();
      if (body.length > 32768) return new Response(null, { status: 413 });
      m = JSON.parse(body);
    } catch {
      return new Response(null, { status: 400 });
    }
    if (m?.jsonrpc !== "2.0" || typeof m.method !== "string")
      return new Response(null, { status: 400 });
    const p = m.params || {},
      version = req.headers.get("MCP-Protocol-Version") || p.protocolVersion;
    const modern = m.method === "server/discover" || version === "2026-07-28";
    const out = (result) =>
      Response.json(
        {
          jsonrpc: "2.0",
          id: m.id,
          result: { ...(modern ? { resultType: "complete" } : {}), ...result },
        },
        { headers: { "Cache-Control": "no-store" } },
      );
    const cap = { tools: {}, resources: {} },
      serverInfo = { name: "private-fixed-widget-library", version: "1.0" },
      cache = modern ? { ttlMs: 0, cacheScope: "private" } : {};
    if (m.method === "initialize")
      return out({ protocolVersion: "2025-11-25", capabilities: cap, serverInfo });
    if (m.method === "server/discover")
      return out({
        supportedVersions: ["2026-07-28", "2025-11-25"],
        capabilities: cap,
        serverInfo,
        ...cache,
      });
    if (m.method.startsWith("notifications/")) return new Response(null, { status: 202 });
    if (m.method === "ping") return out({});
    const tools = ["SAVE", "PICK"].map((mode) => ({
      name: mode === "SAVE" ? "private_fixed_library_save" : "private_fixed_library_pick",
      description:
        mode === "SAVE"
          ? "Opens an inert widget. Operator button requests native Library persistence of the built-in fixed 26-byte toy only."
          : "Opens an inert widget. Operator button selects ONLY the previously saved exact synthetic toy in native Library.",
      annotations: { readOnlyHint: mode === "PICK", openWorldHint: false, destructiveHint: false },
      inputSchema: {
        type: "object",
        properties: { sample: { type: "string", enum: ["SAFE_TOY"] } },
        required: ["sample"],
        additionalProperties: false,
      },
      _meta: { ui: { resourceUri: entry(mode) }, "openai/outputTemplate": entry(mode) },
    }));
    if (m.method === "tools/list") return out({ ...cache, tools });
    if (m.method === "resources/list")
      return out({
        ...cache,
        resources: ["SAVE", "PICK"].map((mode) => ({
          uri: entry(mode),
          name: "Private library fixed toy " + mode,
          mimeType: MIME,
        })),
      });
    if (m.method === "resources/templates/list") return out({ ...cache, resourceTemplates: [] });
    if (m.method === "resources/read") {
      const mode = ["SAVE", "PICK"].find((mode) => p.uri === entry(mode));
      if (mode) {
        const script = "(" + widget.toString() + ")(" + JSON.stringify(mode) + ")";
        const hash = btoa(
          String.fromCharCode(
            ...new Uint8Array(
              await crypto.subtle.digest("SHA-256", new TextEncoder().encode(script)),
            ),
          ),
        );
        const html =
          "<!doctype html><meta charset=utf-8><meta http-equiv=\"Content-Security-Policy\" content=\"default-src 'none';script-src 'sha256-" +
          hash +
          "';connect-src 'none';form-action 'none';base-uri 'none'\"><title>Private fixed toy Library check</title><h2>Private fixed toy Library check</h2><p>Only " +
          FILE_NAME +
          "; no external requests or user files.</p><button id=action disabled>" +
          (mode === "SAVE"
            ? "Save fixed 26-byte toy to Library"
            : "Pick the one saved synthetic toy") +
          "</button><pre id=state>BOOTING</pre><script>" +
          script +
          "</script>";
        return out({
          ...cache,
          contents: [
            {
              uri: p.uri,
              mimeType: MIME,
              text: html,
              _meta: {
                ui: { csp: { connectDomains: [], resourceDomains: [] } },
                "openai/widgetCSP": { connect_domains: [], resource_domains: [] },
              },
            },
          ],
        });
      }
    }
    if (
      m.method === "tools/call" &&
      tools.some((tool) => tool.name === p.name) &&
      p.arguments?.sample === "SAFE_TOY" &&
      Object.keys(p.arguments).length === 1
    )
      return out({
        content: [rpcText("PRIVATE_FIXED_WIDGET_LIBRARY_OPEN")],
        structuredContent: { status: "PRIVATE_FIXED_WIDGET_LIBRARY_OPEN" },
      });
    return Response.json({
      jsonrpc: "2.0",
      id: m.id,
      error: { code: -32601, message: "Outside the fixed toy fixture" },
    });
  },
};
