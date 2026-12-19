// Reusable only behind an exact owner-authenticated staging Portal. No credential is embedded.
// Replace the invalid host and 0 with one newly approved host and an absolute expiry (epoch ms).
// Put a one-shot random upstream bearer in secret binding EXACT_PORTAL_TEST_TOKEN; never in source.
// Stay fail-closed, disable previews/logging, and delete all temporary objects after the run.
const HOST = "replace-only-with-exact-approved-host.invalid",
  EXP = 0,
  V = "2026-07-28",
  LEGACY = "2025-11-25",
  UI = "ui://fixed-web-byte-trial/claude-web-261218c.html",
  TYPE = "text/html;profile=mcp-app",
  TOOL = "fixed_web_download_app",
  SCRIPT = String.raw`(() => {
  const state=document.getElementById('state'), d=document.getElementById('download');
  const pending=new Map(); let origin,seq=10,hostDownload=false,ready=false;
  const post=(x)=>parent.postMessage({jsonrpc:'2.0',...x},origin||'*');
  const call=(method,params)=>new Promise((resolve,reject)=>{const id=++seq;const t=setTimeout(()=>{pending.delete(id);reject({code:'TIMEOUT'});},12000);pending.set(id,m=>{clearTimeout(t);m.error?reject(m.error):resolve(m.result);});post({id,method,params});});
  addEventListener('message',e=>{const m=e.data;if(e.source!==parent||m?.jsonrpc!=='2.0'||(origin&&e.origin!==origin)||m.method||!pending.has(m.id))return;
  if(!origin&&!m.error)origin=e.origin;const next=pending.get(m.id);pending.delete(m.id);next(m);});
  call('ui/initialize',{protocolVersion:'2026-01-26',appInfo:{name:'Fixed Claude web download',version:'1.0.0'},appCapabilities:{}}).then(x=>{
    ready=true;hostDownload=!!x?.hostCapabilities?.downloadFile;
    post({method:'ui/notifications/initialized',params:{}});
    state.textContent='FIXED_WEB_BYTE_WIDGET_READY hostDownload='+hostDownload;
    d.disabled=!hostDownload;
  }).catch(()=>{state.textContent='FIXED_WEB_BYTE_WIDGET_INIT_FAILED';});
  d.addEventListener('click',async e=>{if(!e.isTrusted||!ready||!hostDownload||d.disabled)return;d.disabled=true;
    state.textContent='FIXED_WEB_DOWNLOAD_REQUESTED';
    try { const ret=await call('ui/download-file',{contents:[{type:'resource',resource:{uri:'file:///synthetic/mcp-app-claude-web-fixed-261218c.txt',mimeType:'text/plain',text:'SYNTHETIC_MCP_FILE_261218\n'}}]});
      state.textContent=ret?.isError?'FIXED_WEB_DOWNLOAD_REJECTED':'FIXED_WEB_DOWNLOAD_HOST_ACK';
    } catch(e){state.textContent='FIXED_WEB_DOWNLOAD_ERROR '+(Number.isInteger(e?.code)?e.code:e?.code==='TIMEOUT'?'TIMEOUT':'OTHER');}
  },{once:true});
})();`;
const info = { name: "fixed-web-byte-trial", version: "1.0.0" },
  caps = { tools: {}, resources: {} };
const desc = {
  name: TOOL,
  title: "Fixed download widget",
  description:
    "Opens one inert widget for the fixed synthetic 26-byte file. Do not read or select any user file.",
  inputSchema: {
    type: "object",
    properties: { sample: { type: "string", enum: ["SAFE_TOY"] } },
    required: ["sample"],
    additionalProperties: false,
  },
  annotations: {
    readOnlyHint: true,
    destructiveHint: false,
    idempotentHint: true,
    openWorldHint: false,
  },
  _meta: { ui: { resourceUri: UI, visibility: ["model"] } },
};
const headers = { "Cache-Control": "no-store", "X-Content-Type-Options": "nosniff" };
const no = () => new Response(null, { status: 404, headers });
function equal(a, b) {
  if (typeof a !== "string" || typeof b !== "string" || a.length !== b.length) return false;
  let d = 0;
  for (let i = 0; i < a.length; i++) d |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return d === 0;
}
async function html() {
  const hash = btoa(
    String.fromCharCode(
      ...new Uint8Array(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(SCRIPT))),
    ),
  );
  return (
    "<!doctype html><meta charset=utf-8><meta http-equiv=\"Content-Security-Policy\" content=\"default-src 'none'; script-src 'sha256-" +
    hash +
    "'; connect-src 'none'; form-action 'none'; object-src 'none'; base-uri 'none'\"><title>Fixed synthetic bytes</title><h2>Fixed synthetic download only</h2><button id=download disabled>Save the fixed toy</button><pre id=state>BOOT</pre><script>" +
    SCRIPT +
    "</script>"
  );
}
export default {
  async fetch(req, env) {
    const u = new URL(req.url);
    if (
      Date.now() > EXP ||
      u.protocol !== "https:" ||
      u.hostname !== HOST ||
      u.pathname !== "/mcp" ||
      u.search ||
      req.method !== "POST" ||
      !env.EXACT_PORTAL_TEST_TOKEN ||
      !equal(req.headers.get("Authorization"), "Bearer " + env.EXACT_PORTAL_TEST_TOKEN)
    )
      return no();
    if (!/^application\/json(?:\s*;|$)/i.test(req.headers.get("Content-Type") ?? "")) return no();
    const rd = req.body?.getReader();
    if (!rd) return no();
    let size = 0;
    const parts = [];
    try {
      for (;;) {
        const x = await rd.read();
        if (x.done) break;
        size += x.value.length;
        if (size > 4096) {
          await rd.cancel();
          return no();
        }
        parts.push(x.value);
      }
    } catch {
      return no();
    }
    const all = new Uint8Array(size);
    let idx = 0;
    for (const x of parts) {
      all.set(x, idx);
      idx += x.length;
    }
    let m;
    try {
      m = JSON.parse(new TextDecoder().decode(all));
    } catch {
      return no();
    }
    if (m?.jsonrpc !== "2.0" || Array.isArray(m) || typeof m.method !== "string") return no();
    if (
      m.id !== undefined &&
      !Number.isSafeInteger(m.id) &&
      (typeof m.id !== "string" || !/^[A-Za-z0-9_:-]{1,84}$/.test(m.id))
    )
      return no();
    const p = m.params ?? {},
      id = m.id ?? null,
      modern =
        m.method === "server/discover" ||
        req.headers.get("MCP-Protocol-Version") === V ||
        p?._meta?.["io.modelcontextprotocol/protocolVersion"] === V;
    const ok = (x) =>
      Response.json(
        { jsonrpc: "2.0", id, result: { ...(modern ? { resultType: "complete" } : {}), ...x } },
        { headers },
      );
    const cache = modern ? { ttlMs: 5000, cacheScope: "public" } : {};
    switch (m.method) {
      case "initialize":
        return ok({ protocolVersion: LEGACY, serverInfo: info, capabilities: caps });
      case "server/discover":
        return ok({
          serverInfo: info,
          supportedVersions: [V, LEGACY],
          capabilities: {
            ...caps,
            extensions: { "io.modelcontextprotocol/ui": { mimeTypes: [TYPE] } },
          },
          ...cache,
        });
      case "notifications/initialized":
        return new Response(null, { status: 202, headers });
      case "ping":
        return ok({});
      case "tools/list":
        return ok({ tools: [desc], ...cache });
      case "prompts/list":
        return ok({ prompts: [], ...cache });
      case "resources/list":
        return ok({
          resources: [{ uri: UI, name: "Fixed synthetic download", mimeType: TYPE }],
          ...cache,
        });
      case "resources/templates/list":
        return ok({ resourceTemplates: [], ...cache });
      case "resources/read":
        if (p.uri === UI)
          return ok({
            contents: [
              {
                uri: UI,
                mimeType: TYPE,
                text: await html(),
                _meta: {
                  ui: {
                    csp: {
                      connectDomains: [],
                      resourceDomains: [],
                      frameDomains: [],
                      baseUriDomains: [],
                    },
                    permissions: {},
                    prefersBorder: true,
                  },
                },
              },
            ],
            ...cache,
          });
        break;
      case "tools/call":
        if (
          p.name === TOOL &&
          p.arguments?.sample === "SAFE_TOY" &&
          Object.keys(p.arguments ?? {}).length === 1
        )
          return ok({
            content: [{ type: "text", text: "FIXED_WEB_BYTE_WIDGET_OPEN" }],
            structuredContent: { marker: "FIXED_WEB_BYTE_WIDGET_OPEN", fixedToyBytes: 26 },
          });
        break;
    }
    return Response.json(
      {
        jsonrpc: "2.0",
        id,
        error: { code: -32602, message: "Only the fixed synthetic download fixture is available" },
      },
      { headers },
    );
  },
};
