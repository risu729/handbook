const HOST = "replace-with-one-approved-test-host.example.invalid",
  V = "2026-07-28",
  L = "2025-11-25",
  UI = "ui://synthetic-local-file-boundaries/fixed-generated-widget.html",
  MIME = "text/html;profile=mcp-app",
  TOOL = "synthetic_vendor_widget";
const HTML = String.raw`<!doctype html><meta charset=utf-8><meta http-equiv="Content-Security-Policy" content="default-src 'none'; script-src 'sha256-r7/H1gSJQB3buCHTWXr4JHZGZNsh8kjRzJJ5znurTC0='; connect-src 'none'; form-action 'none'; object-src 'none'; base-uri 'none'"><title>Fixed synthetic files</title><h2>Fixed synthetic file: widget</h2><pre id=bridge></pre><p>Only the fixed synthetic file. In Library choose only the pre-seeded test toy; do not select other files.</p><button id=select>Open native Library picker for the fixed toy</button><pre id=selectReceipt></pre><button id=upload>Upload fixture-generated toy without Library storage</button><pre id=uploadReceipt></pre><button id=downloadUrl>Check temporary URL type only</button><pre id=downloadUrlReceipt></pre><button id=standard>Save fixed toy through MCP Apps</button><pre id=standardReceipt></pre><script>(function widgetRuntime(LANE, TOY, NAME, OUT, SIZE, BRIDGE){
 const out=(id,value)=>document.getElementById(id).textContent=JSON.stringify(value);
 const node=id=>document.getElementById(id), p=window.parent,pending=new Map();
 let seq=100,ready=false,origin,host={},viewerPending,viewerTried=false,ref=null;
 const post=m=>p.postMessage({jsonrpc:"2.0",...m},origin&&origin!=="null"?origin:"*");
 const ask=(method,params)=>new Promise((resolve,reject)=>{
  const id=++seq;
  const timer=setTimeout(()=>{pending.delete(id);reject({code:"TIMEOUT"});},10000);
  pending.set(id,m=>{clearTimeout(timer);if(m.error)reject(m.error);else resolve(m.result);});
  post({id,method,params});
 });
 const err=e=>({state:e?.code==="TIMEOUT"?"TIMEOUT":"ERROR",code:Number.isInteger(e?.code)?e.code:null});
 const fn=k=>typeof window.openai?.[k]==="function", cap=(o,k)=>!!o&&Object.hasOwn(o,k), goodId=x=>typeof x==="string"&&x.length>0&&x.length<=512;
 function refresh(){out("bridge",{lane:LANE,ready,downloadFile:cap(host,"downloadFile"),openaiResource:cap(host.experimental,"openai/resource"),selectFiles:fn("selectFiles"),uploadFile:fn("uploadFile"),getFileDownloadUrl:fn("getFileDownloadUrl")});}
 function viewer(){
  if(!ready||!viewerPending||viewerTried)return;viewerTried=true;
  const f=viewerPending;viewerPending=undefined;
  const name=f?.name===NAME,handle=goodId(f?.resourceUri),supported=cap(host.experimental,"openai/resource");
  out("viewer",{state:"INPUT",exactSyntheticBasename:name,opaqueHandlePresent:handle,openaiResource:supported});
  if(!name||!handle||!supported)return;
  ask("resources/read",{uri:f.resourceUri,_meta:{"openai/resource":{"representation":"text"}}}).then(r=>{
   const c=r?.contents,match=Array.isArray(c)&&c.length===1&&c[0]?.text===TOY&&new TextEncoder().encode(c[0].text).length===SIZE;
   out("viewer",{state:match?"FIXED_BYTES_MATCH":"CONTENT_MISMATCH",bytesMatched:match?SIZE:null});
  }).catch(e=>out("viewer",err(e)));
 }
 window.addEventListener("message",ev=>{
  const m=ev.data;if(ev.source!==p||m?.jsonrpc!=="2.0"||(origin!==undefined&&ev.origin!==origin))return;
  if(pending.has(m.id)&&!m.method){if(!ready&&m.result?.protocolVersion===BRIDGE)origin=ev.origin;const cb=pending.get(m.id);pending.delete(m.id);cb(m);return;}
  if(LANE==="viewer"&&m.method==="ui/notifications/tool-input"&&!viewerTried){viewerPending=m.params?.arguments?.file;viewer();}
 });
 ask("ui/initialize",{protocolVersion:BRIDGE,appInfo:{name:"Fixed synthetic files",version:"1.0.0"},appCapabilities:{}}).then(r=>{
  if(r?.protocolVersion!==BRIDGE||!r.hostCapabilities)throw {code:"VERSION"};
  ready=true;host=r.hostCapabilities;post({method:"ui/notifications/initialized",params:{}});refresh();viewer();
 }).catch(e=>out("bridge",err(e)));
 function one(id,action){
  const b=node(id);if(!b)return;let tried=false;
  b.addEventListener("click",e=>{
   if(!e.isTrusted||tried)return;if(!ready)return out(id+"Receipt",{state:"NOT_READY"});
   tried=true;b.disabled=true;refresh();Promise.resolve(action()).catch(e=>out(id+"Receipt",err(e)));
  });
 }
 one("select",async()=>{
  if(!fn("selectFiles"))return out("selectReceipt",{state:"UNAVAILABLE"});
  out("selectReceipt",{state:"PICKER_REQUESTED"});
  const a=await window.openai.selectFiles();
  if(!Array.isArray(a)||a.length===0)return out("selectReceipt",{state:"NO_SELECTION"});
  const f=a.length===1?a[0]:null;
  if(f?.fileName!==NAME||f?.mimeType!=="text/plain"||!goodId(f?.fileId))return out("selectReceipt",{state:"NOT_FIXED_TOY"});
  ref={id:f.fileId,source:"PICKER"};out("selectReceipt",{state:"FIXED_TOY_SELECTED",fileIdPresent:true});
 });
 one("upload",async()=>{
  if(!fn("uploadFile"))return out("uploadReceipt",{state:"UNAVAILABLE"});
  const r=await window.openai.uploadFile(new File([TOY],NAME,{type:"text/plain"}),{library:false});
  if(!goodId(r?.fileId))return out("uploadReceipt",{state:"MISSING_FILE_ID"});
  ref={id:r.fileId,source:"UPLOAD"};out("uploadReceipt",{state:"FIXED_TOY_UPLOADED",fileIdPresent:true,bytes:SIZE,library:false});
 });
 one("downloadUrl",async()=>{
  if(!fn("getFileDownloadUrl"))return out("downloadUrlReceipt",{state:"UNAVAILABLE"});
  if(!ref)return out("downloadUrlReceipt",{state:"NO_VERIFIED_TOY_REFERENCE"});
  const {id,source}=ref,r=await window.openai.getFileDownloadUrl({fileId:id});
  let https=false;try{const u=new URL(r?.downloadUrl);https=u.protocol==="https:"&&!u.username&&!u.password;}catch{}
  out("downloadUrlReceipt",{state:https?"TEMPORARY_HTTPS_REFERENCE":"NO_HTTPS_REFERENCE",from:source,fetched:false});
 });
 one("standard",async()=>{
  if(!cap(host,"downloadFile"))return out("standardReceipt",{state:"NOT_ADVERTISED"});
  out("standardReceipt",{state:"HOST_REQUESTED"});
  const r=await ask("ui/download-file",{contents:[{type:"resource",resource:{uri:"file:///synthetic/"+OUT,mimeType:"text/plain",text:TOY}}]});
  out("standardReceipt",{state:r?.isError===true?"HOST_REJECTED":"HOST_ACK_ONLY",verifyActualFileOnHost:true});
 });
})("widget","SYNTHETIC_MCP_FILE_261218\n","mcp-file-probe-261218.mcpfiletest","mcp-app-download-261218.txt",26,"2026-01-26");</script>`;
const info = { name: "synthetic-fixed-file-widget", version: "1.0.0" },
  caps = { tools: {}, resources: {} },
  stable = { ttlMs: 5000, cacheScope: "public" };
const no = () =>
  new Response(null, {
    status: 404,
    headers: { "Cache-Control": "no-store", "X-Content-Type-Options": "nosniff" },
  });
export default {
  async fetch(req, env, ctx) {
    const url = new URL(req.url);
    if (url.hostname !== HOST || url.pathname !== "/mcp" || url.search || req.method !== "POST")
      return no();
    if (req.headers.has("Authorization") || req.headers.has("Cookie")) return no();
    const origin = req.headers.get("Origin");
    if (origin && origin !== "https://chatgpt.com") return no();
    if (!/^application\/json(?:\s*;|$)/i.test(req.headers.get("Content-Type") ?? "")) return no();
    let size = 0,
      parts = [],
      rd = req.body?.getReader();
    if (!rd) return no();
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
    const bytes = new Uint8Array(size);
    let offset = 0;
    for (const x of parts) {
      bytes.set(x, offset);
      offset += x.length;
    }
    let m;
    try {
      m = JSON.parse(new TextDecoder().decode(bytes));
    } catch {
      return no();
    }
    if (
      m?.jsonrpc !== "2.0" ||
      Array.isArray(m) ||
      typeof m.method !== "string" ||
      m.method.length > 64
    )
      return no();
    if (
      m.id !== undefined &&
      !Number.isSafeInteger(m.id) &&
      (typeof m.id !== "string" || !/^[a-zA-Z0-9_-]{1,64}$/.test(m.id))
    )
      return no();
    const p = m.params ?? {},
      id = m.id ?? null,
      modern =
        m.method === "server/discover" ||
        req.headers.get("MCP-Protocol-Version") === V ||
        p?._meta?.["io.modelcontextprotocol/protocolVersion"] === V;
    const h = { "Cache-Control": "no-store", "X-Content-Type-Options": "nosniff" };
    const ok = (r) =>
      Response.json(
        { jsonrpc: "2.0", id, result: { ...(modern ? { resultType: "complete" } : {}), ...r } },
        { headers: h },
      );
    const error = (code, message) =>
      Response.json({ jsonrpc: "2.0", id, error: { code, message } }, { status: 400, headers: h });
    if (m.method === "initialize")
      return ok({ protocolVersion: L, serverInfo: info, capabilities: caps });
    if (m.method === "notifications/initialized")
      return new Response(null, { status: 202, headers: h });
    if (m.method === "server/discover")
      return ok({
        serverInfo: info,
        supportedVersions: [V, L],
        ...stable,
        capabilities: {
          ...caps,
          extensions: { "io.modelcontextprotocol/ui": { mimeTypes: [MIME] } },
        },
      });
    if (m.method === "ping") return ok({});
    const cache = modern ? stable : {};
    if (m.method === "tools/list")
      return ok({
        ...cache,
        tools: [
          {
            name: TOOL,
            title: "Fixed synthetic file widget",
            description:
              "Open the fixed synthetic file widget. Select only the approved named toy; never real files.",
            inputSchema: {
              type: "object",
              properties: { sample: { type: "string", enum: ["SAFE_TOY"] } },
              required: ["sample"],
              additionalProperties: false,
            },
            annotations: {
              readOnlyHint: true,
              idempotentHint: true,
              openWorldHint: false,
              destructiveHint: false,
            },
            _meta: { ui: { resourceUri: UI, visibility: ["model"] } },
          },
        ],
      });
    if (m.method === "resources/list")
      return ok({
        ...cache,
        resources: [{ uri: UI, name: "Fixed synthetic file widget", mimeType: MIME }],
      });
    if (m.method === "resources/templates/list") return ok({ ...cache, resourceTemplates: [] });
    if (m.method === "resources/read" && p.uri === UI)
      return ok({
        ...cache,
        contents: [
          {
            uri: UI,
            mimeType: MIME,
            text: HTML,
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
      });
    if (
      m.method === "tools/call" &&
      p.name === TOOL &&
      p.arguments?.sample === "SAFE_TOY" &&
      Object.keys(p.arguments).length === 1
    )
      return ok({
        content: [{ type: "text", text: "SYNTHETIC_FILE_WIDGET_OPEN" }],
        structuredContent: { marker: "SYNTHETIC_FILE_WIDGET_OPEN", fixedToyBytes: 26 },
      });
    return error(-32602, "Only the fixed synthetic widget is available");
  },
};
