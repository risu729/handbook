const PIN = [],
  REV = "work-only-261219q";
const UI = "ui://fixed-widget-url-" + REV + "/index.html",
  MIME = "text/html;profile=mcp-app";
const SCRIPT =
  "(" +
  String.raw`function widget(pinned){
 const set=(state,o={})=>document.getElementById("state").textContent=JSON.stringify({state,...o});
 const upload=document.getElementById("upload"), run=document.getElementById("probe");
 const toy="SYNTHETIC_MCP_FILE_261218\n", mime="text/plain", name="work-widget-temporary-toy-261219q.txt", sha="ee18b731c0af3141bae53795a6d6aefaf24a33fc1c78f7b0184d14e260f19abf";
 let ref=null, boot=false;
 const supports=() => typeof window.openai?.uploadFile==="function" && typeof window.openai?.getFileDownloadUrl==="function";
 const classify=(raw)=>{
  try {
   const u=new URL(raw);
   const azure=/^[a-z0-9]{3,24}\.blob\.core\.windows\.net$/.test(u.hostname);
   const g=u.searchParams;
   const sas=g.get("sp")==="r" && g.get("se") && Date.parse(g.get("se"))>Date.now() && !!g.get("sig");
   const clean=u.protocol==="https:" && !u.port && !u.hash && !u.username && !u.password && u.pathname.length>1 && u.href.length<=8192;
   const approvedHost=u.hostname==="synthetic.oaiusercontent.com"||u.hostname==="files.oaiusercontent.com"||u.hostname==="estuary.chatgpt.com"||(azure&&sas);
   return clean&&approvedHost&&(u.hostname!=="synthetic.oaiusercontent.com"||(sas&&g.get("sr")==="b"&&!g.has("si")))?u:null;
  } catch {return null;}
 };
 const read=async(u)=>{
  const c=new AbortController(), t=setTimeout(()=>c.abort(),8000);
  let r;
  try{r=await fetch(u.href,{method:"GET",redirect:"error",credentials:"omit",referrerPolicy:"no-referrer",cache:"no-store",signal:c.signal});
   if(r.status!==200)return set("REMOTE_HTTP_STATUS",{status:r.status,bytes:0});
   const n=r.headers.get("content-length"); if(n!==null&&n!=="26"){await r.body?.cancel();return set("RESPONSE_SIZE_REFUSED",{bytes:0});}
   if(!r.body)return set("NO_READABLE_BODY",{bytes:0});
   const d=new Uint8Array(26), reader=r.body.getReader();let used=0;
   try{for(;;){const chunk=await reader.read();if(chunk.done)break;if(used+chunk.value.byteLength>26){await reader.cancel();return set("RESPONSE_SIZE_REFUSED",{bytes:0});}d.set(chunk.value,used);used+=chunk.value.byteLength;}}finally{reader.releaseLock();}
   if(used!==26)return set("BODY_SIZE_MISMATCH",{bytes:used});
   const hash=Array.from(new Uint8Array(await crypto.subtle.digest("SHA-256",d)),x=>x.toString(16).padStart(2,"0")).join("");
   return set(hash===sha?"WIDGET_NATIVE_FIXED_BYTES_MATCH":"BODY_DIGEST_MISMATCH",{bytes:used,sha256Matches:hash===sha});
  }catch(e){return set(c.signal.aborted?"READ_TIMEOUT":"READ_BLOCKED",{status:r?.status||null,bytes:0});}
  finally{clearTimeout(t);}
 };
 window.addEventListener("message",e=>{if(e.source!==parent||e.data?.jsonrpc!=="2.0"||e.data?.id!==1||e.data?.result?.protocolVersion!=="2026-01-26"||boot)return;boot=true;parent.postMessage({jsonrpc:"2.0",method:"ui/notifications/initialized",params:{}},e.origin==="null"?"*":e.origin);upload.disabled=!supports();set(supports()?"READY":"NATIVE_WIDGET_HELPERS_UNAVAILABLE");});
 parent.postMessage({jsonrpc:"2.0",id:1,method:"ui/initialize",params:{protocolVersion:"2026-01-26",appInfo:{name:"Work High fixed widget temporary URL proof",version:"1.0.0"},appCapabilities:{}}},"*");
 upload.addEventListener("click",async e=>{if(!e.isTrusted||upload.disabled||!boot||!supports())return;upload.disabled=true;try{
  const r=await window.openai.uploadFile(new File([toy],name,{type:mime}),{library:false});
  if(typeof r?.fileId!=="string"||r.fileId.length<1||r.fileId.length>1024)return set("NO_VALID_HOST_FILE_REFERENCE");
  ref=r.fileId;run.disabled=false;set("FIXED_TOY_UPLOADED",{bytes:26,library:false});
 }catch{return set("NATIVE_UPLOAD_REJECTED");}});
 run.addEventListener("click",async e=>{if(!e.isTrusted||run.disabled||!ref)return;run.disabled=true;
  try{const r=await window.openai.getFileDownloadUrl({fileId:ref});const u=classify(r?.downloadUrl);
   if(!u)return set("REFERENCE_CLASSIFICATION_REJECTED",{bytes:0});
   if(!pinned.includes(u.origin))return set("REFERENCE_ONLY_NO_GET",{host:u.hostname.endsWith(".blob.core.windows.net")?"UNPINNED_PUBLIC_AZURE_PATTERN":"UNPINNED_PLATFORM",bytes:0});
   return await read(u);
  }catch{return set("TEMP_REFERENCE_UNAVAILABLE",{bytes:0});}});
}` +
  ")(" +
  JSON.stringify(PIN) +
  ");";
const CACHE = { ttlMs: 0, cacheScope: "private" };
const no = () => new Response(null, { status: 404, headers: { "Cache-Control": "no-store" } });
const text = (z) => ({ type: "text", text: z });
export default {
  async fetch(req, env) {
    const url = new URL(req.url);
    if (
      url.pathname !== "/mcp" ||
      url.search ||
      !env.FIXTURE_KEY ||
      req.headers.get("Authorization") !== "Bearer " + env.FIXTURE_KEY ||
      !(Number(env.EXPIRES_MS) > Date.now())
    )
      return no();
    if (req.method === "GET") return new Response(null, { status: 405 });
    if (req.method !== "POST") return no();
    let m;
    try {
      const t = await req.text();
      if (t.length > 32768) return no();
      m = JSON.parse(t);
    } catch {
      return no();
    }
    if (m?.jsonrpc !== "2.0") return no();
    const p = m.params || {},
      v = req.headers.get("MCP-Protocol-Version") || p.protocolVersion;
    const modern = m.method === "server/discover" || v === "2026-07-28";
    const out = (result) =>
      Response.json(
        {
          jsonrpc: "2.0",
          id: m.id,
          result: { ...(modern ? { resultType: "complete" } : {}), ...result },
        },
        { headers: { "Cache-Control": "no-store" } },
      );
    const err = (code, message) =>
      Response.json(
        { jsonrpc: "2.0", id: m.id, error: { code, message } },
        { headers: { "Cache-Control": "no-store" } },
      );
    const serverInfo = { name: "fixed-widget-temporary-url", version: "1.0" },
      capabilities = { tools: {}, resources: {} };
    if (m.method === "initialize")
      return out({ protocolVersion: "2025-11-25", serverInfo, capabilities });
    if (m.method === "server/discover")
      return out({
        supportedVersions: ["2026-07-28", "2025-11-25"],
        capabilities,
        serverInfo,
        ...CACHE,
      });
    if (m.method.startsWith("notifications/")) return new Response(null, { status: 202 });
    if (m.method === "ping") return out({});
    const cache = modern ? CACHE : {};
    if (m.method === "tools/list")
      return out({
        ...cache,
        tools: [
          {
            name: "synthetic_work_widget_temp_bytes",
            description:
              "Opens only the temporary fixed-toy Widget. No external action until the operator clicks on this app.",
            annotations: { readOnlyHint: true, openWorldHint: false, destructiveHint: false },
            inputSchema: {
              type: "object",
              properties: { sample: { type: "string", enum: ["SAFE_TOY"] } },
              required: ["sample"],
              additionalProperties: false,
            },
            _meta: { ui: { resourceUri: UI }, "openai/outputTemplate": UI },
          },
        ],
      });
    if (m.method === "resources/list")
      return out({
        ...cache,
        resources: [{ uri: UI, name: "Fixed widget URL toy", mimeType: MIME }],
      });
    if (m.method === "resources/templates/list") return out({ ...cache, resourceTemplates: [] });
    if (m.method === "resources/read" && p.uri === UI) {
      const hash = btoa(
        String.fromCharCode(
          ...new Uint8Array(
            await crypto.subtle.digest("SHA-256", new TextEncoder().encode(SCRIPT)),
          ),
        ),
      );
      const html =
        "<!doctype html><meta charset=utf-8><meta http-equiv=\"Content-Security-Policy\" content=\"default-src 'none';script-src 'sha256-" +
        hash +
        "';connect-src " +
        (PIN.join(" ") || "'none'") +
        ";form-action 'none';base-uri 'none';object-src 'none'\"><title>Work High fixed widget temporary URL</title><h2>Work High fixed widget temporary URL</h2><p>Only the built-in fixed 26-byte toy. No user files.</p><button id=upload disabled>Upload fixed 26-byte toy</button><button id=probe disabled>Verify temporary URL</button><pre id=state>BOOTING</pre><script>" +
        SCRIPT +
        "</script>";
      return out({
        ...cache,
        contents: [
          {
            uri: UI,
            mimeType: MIME,
            text: html,
            _meta: {
              ui: { csp: { connectDomains: PIN, resourceDomains: [] } },
              "openai/widgetCSP": { connect_domains: PIN, resource_domains: [] },
            },
          },
        ],
      });
    }
    if (
      m.method === "tools/call" &&
      p.name === "synthetic_work_widget_temp_bytes" &&
      p.arguments?.sample === "SAFE_TOY" &&
      Object.keys(p.arguments).length === 1
    )
      return out({
        content: [text("SYNTHETIC_WIDGET_TEMPORARY_URL_OPEN")],
        structuredContent: { status: "SYNTHETIC_WIDGET_TEMPORARY_URL_OPEN" },
      });
    return err(-32601, "Not part of the fixed toy fixture");
  },
};
