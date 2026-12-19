const V = "2026-07-28",
  LEGACY = ["2025-11-25", "2025-06-18", "2025-03-26"],
  E = "io.modelcontextprotocol/files",
  META = "io.modelcontextprotocol/clientCapabilities",
  FS = "io.modelcontextprotocol/resource-operations";
const UI = "ui://synthetic-file-trials/app.html",
  TOY = "SYNTHETIC_MCP_FILE_261218\n",
  NAME = "mcp-file-probe-261218.mcpfiletest";
const verSchema = { type: "object", additionalProperties: false, properties: {} },
  appSchema = {
    type: "object",
    properties: { sample: { type: "string", enum: ["SAFE_TOY"] } },
    required: ["sample"],
    additionalProperties: false,
  },
  cache = { ttlMs: 60000, cacheScope: "public" },
  mime = "text/plain";
const desc = {
  file_boundary_inspect: {
    description:
      "Read-only inspect actual native MCP file/Filesystem capability flags seen on the wire.",
    inputSchema: verSchema,
  },
  file_boundary_app: {
    description:
      "Open the controlled synthetic file widget. Use the rendered buttons, not a direct tool.",
    inputSchema: appSchema,
    _meta: { ui: { resourceUri: UI, visibility: ["model"] } },
  },
  file_boundary_view: {
    description: "Open a harmless custom file viewer for one exact synthetic file extension.",
    inputSchema: {
      type: "object",
      properties: {
        file: {
          type: "object",
          properties: { name: { type: "string" }, resourceUri: { type: "string" } },
          required: ["name", "resourceUri"],
          additionalProperties: false,
        },
      },
      required: ["file"],
      additionalProperties: false,
    },
    _meta: {
      ui: { resourceUri: UI, visibility: ["model"] },
      "openai/ui": { entrypoints: [{ type: "file", extensions: [".mcpfiletest"] }] },
    },
  },
  file_boundary_vendor_input: {
    description:
      "Only checks native OpenAI attachment handoff for the existing user-attached synthetic file. Do not invent a file id or download URL.",
    inputSchema: {
      type: "object",
      properties: {
        toy: {
          type: "object",
          properties: {
            download_url: { type: "string" },
            file_id: { type: "string" },
            file_name: { type: "string" },
            mime_type: { type: "string" },
          },
          required: ["download_url", "file_id"],
          additionalProperties: false,
        },
      },
      required: ["toy"],
      additionalProperties: false,
    },
    _meta: { "openai/fileParams": ["toy"] },
  },
  file_boundary_sep_download: {
    description:
      "Return only a standardized experimental file download target for one fixed synthetic text file.",
    inputSchema: verSchema,
  },
};
const info = { name: "synthetic-file-boundaries", version: "1.0.0" };
for (const [name, d] of Object.entries(desc)) {
  d.name = name;
  d.annotations = {
    readOnlyHint: true,
    destructiveHint: false,
    idempotentHint: true,
    openWorldHint: false,
  };
}
const J = (v, s = 200) => Response.json(v, { status: s, headers: { "cache-control": "no-store" } });
const rpc = (id, x, modern) =>
  J({ jsonrpc: "2.0", id, result: { ...(modern ? { resultType: "complete" } : {}), ...x } });
const error = (id, code, message, data) =>
  J({ jsonrpc: "2.0", id, error: { code, message, ...(data ? { data } : {}) } });
const NO = (id, cap) =>
  error(id, -32021, "Missing required client capability", {
    requiredCapabilities: { extensions: { [E]: { [cap]: {} } } },
  });
const text = (id, v, m, err = false) =>
  rpc(id, { content: [{ type: "text", text: v }], ...(err ? { isError: true } : {}) }, m);
const bytes = new TextEncoder().encode(TOY);
const sha = async (b) =>
  btoa(String.fromCharCode(...new Uint8Array(await crypto.subtle.digest("SHA-256", b))))
    .replaceAll("+", "-")
    .replaceAll("/", "_")
    .replaceAll("=", "");
const EXPORT_SCRIPT = `
const marker=(name,value)=>document.getElementById(name).textContent=JSON.stringify(value);
const pending=new Map();
let msgId=100, ready=false, parentOrigin, standardAttempted=false, vendorAttempted=false; const parentWin=window.parent;
const post=(p)=>parentWin.postMessage({jsonrpc:"2.0",...p},parentOrigin && parentOrigin!=="null"?parentOrigin:"*");
function ask(method,params){
  const id=++msgId;
  return new Promise((resolve,reject)=>{
    const timer=setTimeout(()=>{pending.delete(id); reject({kind:"TIMEOUT"});},8000);
    pending.set(id,(data)=>{clearTimeout(timer); if(data.error) reject(data.error); else resolve(data.result);});post({id,method,params});
  });
}
const toy="SYNTHETIC_MCP_FILE_261218\\n", fileName="mcp-file-probe-261218.mcpfiletest";
marker("ready","BOOT");
addEventListener("message",ev=>{
  const msg=ev.data;
  if(ev.source!==parentWin||!msg||msg.jsonrpc!=="2.0"||(parentOrigin!==undefined&&ev.origin!==parentOrigin))return;
  if(!ready&&pending.has(msg.id)&&!msg.method&&msg.result?.protocolVersion==="2026-01-26")parentOrigin=ev.origin;
  if(pending.has(msg.id)&&!msg.method){const cb=pending.get(msg.id);pending.delete(msg.id);cb(msg);return;}
  if(msg.method==="ui/notifications/tool-input"){
    const f=msg.params?.arguments?.file;
    marker("fileInput",{hasSyntheticName:f?.name===fileName,hasHostHandle:typeof f?.resourceUri==="string"});
    if(f?.name===fileName&&typeof f.resourceUri==="string"&&f.resourceUri.length<604){
      ask("resources/read",{uri:f.resourceUri,_meta:{"openai/resource":{"representation":"text"}}}).then(r=>{
        marker("fileRead",{toyMatches:r?.contents?.some(c=>c?.text===toy)===true, returnedContents:Array.isArray(r?.contents)});
      }).catch(e=>marker("fileRead",{errorCode:e.code??null,kind:e.kind??"RPC_ERROR"}));
    }
  }
});
ask("ui/initialize",{protocolVersion:"2026-01-26",appInfo:{name:"Synthetic native file boundaries",version:"1.0.0"},appCapabilities:{}}).then(r=>{
  if(r?.protocolVersion!=="2026-01-26"||!r?.hostCapabilities)throw {kind:"UI_VERSION"};
  ready=true; post({method:"ui/notifications/initialized",params:{}});
  marker("ready",{ready:true,hasHostDownload:!!r?.hostCapabilities?.downloadFile,hasResourceHook:!!r?.hostCapabilities?.experimental?.["openai/resource"],uploadHelper:typeof window.openai?.uploadFile==="function",urlHelper:typeof window.openai?.getFileDownloadUrl==="function",pickerHelper:typeof window.openai?.selectFiles==="function"});
}).catch(e=>marker("ready",{errorCode:e.code??null,kind:e.kind??"RPC_ERROR"}));
document.getElementById("standard").addEventListener("click",async(event)=>{
  if(!event.isTrusted||standardAttempted)return;
  if(!ready)return marker("standardResult",{notReady:true});
  standardAttempted=true;
  marker("standardResult",{sent:true});
  try { const result=await ask("ui/download-file",{contents:[{type:"resource",resource:{uri:"file:///synthetic/mcp-app-standard-261218.txt",mimeType:"text/plain",text:toy}}]});
    marker("standardResult",{returned:true,isError:result?.isError===true,accepted:result?.accepted??null});
  } catch(e){marker("standardResult",{errorCode:e.code??null,kind:e.kind??"RPC_ERROR"});}
});
document.getElementById("vendor").addEventListener("click",async(event)=>{
  if(!event.isTrusted||!ready||vendorAttempted)return;
  vendorAttempted=true;
  const openai=window.openai;
  if(typeof openai?.uploadFile!=="function"||typeof openai?.getFileDownloadUrl!=="function")return marker("vendorResult",{unavailable:true});
  marker("vendorResult",{sent:true});
  try {
    const file=new File([toy],fileName,{type:"text/plain"});
    const up=await openai.uploadFile(file,{library:false});
    if(typeof up?.fileId!=="string")return marker("vendorResult",{uploadFileId:false});
    const url=await openai.getFileDownloadUrl({fileId:up.fileId});
    marker("vendorResult",{uploadFileId:true,temporaryDownloadUrl:typeof (url?.downloadUrl??url?.url??url)==="string"});
  } catch(e){marker("vendorResult",{error:true,code:typeof e?.code==="number"?e.code:null});}
});
`;
const UIHTML = (sig) =>
  "<!doctype html><html lang=en><head><meta charset=utf-8><meta http-equiv=\"Content-Security-Policy\" content=\"default-src 'none'; script-src 'sha256-" +
  sig +
  "'; connect-src 'none'; object-src 'none'; form-action 'none'; base-uri 'none'\"><title>Synthetic file boundaries</title></head><body><h2>Synthetic file boundaries</h2><pre id=ready></pre><button id=standard type=button>Run native MCP Apps download</button><pre id=standardResult></pre><button id=vendor type=button>Run OpenAI toy upload and file URL</button><pre id=vendorResult></pre><pre id=fileInput></pre><pre id=fileRead></pre><script>" +
  EXPORT_SCRIPT +
  "</script></body></html>";
async function widget() {
  const d = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(EXPORT_SCRIPT));
  const sig = btoa(String.fromCharCode(...new Uint8Array(d)));
  return {
    uri: UI,
    mimeType: "text/html;profile=mcp-app",
    text: UIHTML(sig),
    _meta: {
      ui: {
        csp: { connectDomains: [], resourceDomains: [], frameDomains: [], baseUriDomains: [] },
        permissions: {},
        prefersBorder: true,
      },
    },
  };
}
function declared(params) {
  return (params?._meta?.[META] ?? params?.capabilities ?? {}).extensions ?? {};
}
function cap(ext, name) {
  return !!ext[E] && Object.hasOwn(ext[E], name);
}
export class FileBoundaryCounter {
  constructor(ctx) {
    this.ctx = ctx;
  }
  async fetch(req) {
    const v = await req.json();
    const rows = (await this.ctx.storage.get("counts")) ?? {};
    if (v.read === true) return J(rows);
    if (typeof v.key !== "string" || !/^[A-Za-z0-9_:/-]{1,120}$/.test(v.key))
      return new Response(null, { status: 400 });
    if (Object.keys(rows).length < 96 || v.key in rows) {
      rows[v.key] = Math.min((rows[v.key] ?? 0) + 1, 1000);
      await this.ctx.storage.put("counts", rows, { allowUnconfirmed: true });
    }
    return new Response(null, { status: 204 });
  }
}
export default {
  async fetch(req, env, ctx) {
    const url = new URL(req.url);
    const count = (key) =>
      env.COUNTERS.getByName("one").fetch("https://synthetic.invalid/internal", {
        method: "POST",
        body: JSON.stringify({ key }),
      });
    if (url.pathname === "/diagnostic") {
      if (
        req.headers.get("Authorization") !== "Bearer " + env.FIXTURE_READ_KEY ||
        !env.FIXTURE_READ_KEY
      )
        return new Response(null, { status: 404 });
      return env.COUNTERS.getByName("one").fetch("https://synthetic.invalid/internal", {
        method: "POST",
        body: '{"read":true}',
      });
    }
    if (
      url.pathname === "/mcp/fixed-file-261218" &&
      req.method === "GET" &&
      !url.search &&
      !req.headers.has("Authorization") &&
      !req.headers.has("Cookie")
    ) {
      ctx.waitUntil(count("download:fixedGet"));
      return new Response(TOY, {
        headers: {
          "Content-Type": mime,
          "Content-Disposition": 'attachment; filename="mcp-sep-download-261218.txt"',
          "Cache-Control": "no-store",
        },
      });
    }
    const lanes = { "/mcp": "app", "/fileparams/mcp": "vendor", "/viewer/mcp": "viewer" };
    const lane = lanes[url.pathname];
    if (!lane || req.method !== "POST") return new Response(null, { status: 405 });
    if (Number(req.headers.get("content-length")) > 16384)
      return new Response(null, { status: 413 });
    const reader = req.body?.getReader();
    let pieces = [],
      size = 0;
    if (!reader) return new Response(null, { status: 400 });
    for (;;) {
      const piece = await reader.read();
      if (piece.done) break;
      size += piece.value.length;
      if (size > 16384) {
        await reader.cancel();
        return new Response(null, { status: 413 });
      }
      pieces.push(piece.value);
    }
    const b = new Uint8Array(size);
    let off = 0;
    for (const p of pieces) {
      b.set(p, off);
      off += p.length;
    }
    let message;
    try {
      message = JSON.parse(new TextDecoder().decode(b));
    } catch {
      return error(null, -32700, "Invalid request");
    }
    const id = message?.id ?? null,
      method = message?.method,
      p = message?.params ?? {};
    const wire = req.headers.get("MCP-Protocol-Version");
    const core = p?._meta?.["io.modelcontextprotocol/protocolVersion"];
    const current = wire === V || core === V || method === "server/discover";
    const label = current ? "2026" : wire && LEGACY.includes(wire) ? wire : "legacy-unspecified";
    const ext = declared(p),
      file = Object.hasOwn(ext, E),
      fs = Object.hasOwn(ext, FS);
    const tracked = new Set([
      "initialize",
      "server/discover",
      "tools/list",
      "resources/list",
      "resources/read",
      "resources/stat",
      "resources/directory/read",
      "tools/call",
    ]);
    const safeMethod = tracked.has(method) ? method : "other";
    const safeTool = safeMethod === "tools/call" && Object.hasOwn(desc, p.name) ? ":" + p.name : "";
    ctx.waitUntil(
      count(
        lane +
          ":" +
          label +
          ":" +
          safeMethod +
          safeTool +
          ":f" +
          Number(file) +
          ":s" +
          Number(fs) +
          (file ? ":u" + Number(cap(ext, "upload")) + ":d" + Number(cap(ext, "download")) : ""),
      ),
    );
    if (method === "initialize")
      return rpc(
        id,
        {
          protocolVersion: LEGACY.includes(p.protocolVersion) ? p.protocolVersion : LEGACY[0],
          serverInfo: info,
          capabilities: { tools: {}, resources: {} },
        },
        false,
      );
    if (method === "notifications/initialized") return new Response(null, { status: 202 });
    if (method === "server/discover")
      return rpc(
        id,
        {
          serverInfo: info,
          supportedVersions: [V, "2025-11-25"],
          ttlMs: 60000,
          cacheScope: "public",
          capabilities: {
            tools: {},
            resources: {},
            extensions: {
              "io.modelcontextprotocol/ui": { mimeTypes: ["text/html;profile=mcp-app"] },
            },
          },
        },
        true,
      );
    if (method === "ping") return rpc(id, {}, current);
    if (method === "tools/list")
      return rpc(
        id,
        {
          tools:
            lane === "app"
              ? [desc.file_boundary_app]
              : lane === "vendor"
                ? [desc.file_boundary_vendor_input]
                : [desc.file_boundary_view],
          ...(current ? { ttlMs: 60000, cacheScope: "public" } : {}),
        },
        current,
      );
    if (method === "resources/list")
      return rpc(
        id,
        {
          resources:
            lane === "vendor"
              ? []
              : [{ name: "Synthetic File Widget", uri: UI, mimeType: "text/html;profile=mcp-app" }],
          ...(current ? { ttlMs: 60000, cacheScope: "public" } : {}),
        },
        current,
      );
    if (method === "resources/templates/list") return rpc(id, { resourceTemplates: [] }, current);
    if (method === "resources/read") {
      if (p.uri === UI && lane !== "vendor")
        return rpc(id, { ...(current ? cache : {}), contents: [await widget()] }, current);
      if (p.uri === "mem://synthetic-file-boundaries/toy")
        return rpc(id, { contents: [{ uri: p.uri, text: TOY, mimeType: mime }] }, current);
      return error(id, -32602, "Unknown synthetic resource");
    }
    if (
      method === "resources/stat" &&
      current &&
      fs &&
      p.uri === "mem://synthetic-file-boundaries/toy"
    )
      return rpc(
        id,
        {
          uri: p.uri,
          kind: "file",
          type: "file",
          size: bytes.length,
          revision: "toy-r1",
          ttlMs: 0,
          cacheScope: "private",
        },
        true,
      );
    if (
      method === "resources/directory/read" &&
      current &&
      fs &&
      p.uri === "mem://synthetic-file-boundaries/"
    )
      return rpc(
        id,
        {
          entries: [
            { uri: "mem://synthetic-file-boundaries/toy", name: "toy", kind: "file", type: "file" },
          ],
          ttlMs: 0,
          cacheScope: "private",
        },
        true,
      );
    if (method !== "tools/call") return error(id, -32601, "Unknown protocol method");
    switch (p.name) {
      case "file_boundary_inspect":
        return rpc(
          id,
          {
            content: [{ type: "text", text: "SYNTHETIC_CAPABILITY_BOUNDARIES" }],
            structuredContent: {
              wire: label,
              fileCapability: file,
              upload: cap(ext, "upload"),
              download: cap(ext, "download"),
              filesystem: fs,
            },
          },
          current,
        );
      case "file_boundary_app":
        if (
          lane !== "app" ||
          p.arguments?.sample !== "SAFE_TOY" ||
          Object.keys(p.arguments).length !== 1
        )
          return error(id, -32602, "Expected fixed synthetic toy");
        return rpc(
          id,
          {
            content: [{ type: "text", text: "SYNTHETIC_FILE_BOUNDARY_WIDGET_FALLBACK" }],
            structuredContent: { marker: "SYNTHETIC_WIDGET_OPEN" },
          },
          current,
        );
      case "file_boundary_view": {
        const f = p.arguments?.file;
        if (lane !== "viewer") return error(id, -32602, "Wrong test route");
        if (f?.name !== NAME || typeof f.resourceUri !== "string")
          return text(id, "SYNTHETIC_OPENAI_VIEW_REJECTED", current, true);
        ctx.waitUntil(count("openai:actualViewerToolCall"));
        return text(id, "SYNTHETIC_OPENAI_VIEW_OPENED", current);
      }
      case "file_boundary_vendor_input": {
        const f = p.arguments?.toy;
        if (lane !== "vendor") return error(id, -32602, "Wrong test route");
        let acceptable = false;
        try {
          const u = new URL(f?.download_url);
          acceptable = u.protocol === "https:" && !u.port && !u.username && !u.password;
        } catch {}
        const hasId = typeof f?.file_id === "string" && f.file_id.length > 0;
        if (acceptable && hasId) ctx.waitUntil(count("openai:fileParamRefReceived"));
        return rpc(
          id,
          {
            content: [
              {
                type: "text",
                text:
                  acceptable && hasId
                    ? "SYNTHETIC_OPENAI_FILE_REF_RECEIVED"
                    : "SYNTHETIC_OPENAI_FILE_REF_ABSENT",
              },
            ],
            structuredContent: {
              fileIdPresent: hasId,
              httpsDownloadUrlPresent: acceptable,
              bytesFetched: false,
            },
          },
          current,
        );
      }
      case "file_boundary_sep_download":
        if (!current || !cap(ext, "download")) return NO(id, "download");
        return rpc(
          id,
          {
            content: [{ type: "text", text: "SYNTHETIC_SEP_DOWNLOAD_TARGET" }],
            _meta: {
              [E]: {
                downloads: [
                  {
                    path: "fixed-file-261218",
                    credentials: "omit",
                    name: "mcp-sep-download-261218.txt",
                    mimeType: mime,
                    size: bytes.length,
                    digest: { algorithm: "sha-256", value: await sha(bytes) },
                  },
                ],
              },
            },
          },
          true,
        );
      default:
        return error(id, -32602, "Unknown synthetic tool");
    }
  },
};
