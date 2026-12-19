const PIN = [],
  REV = "work-exact-read-261219r";
const UI = "ui://fixed-widget-url-" + REV + "/index.html",
  MIME = "text/html;profile=mcp-app";
const SCRIPT = String.raw`(function privateTrial(pinned){
  const upload=document.getElementById('upload'), verify=document.getElementById('probe'), state=document.getElementById('state');
  const show=(status,data={})=>state.textContent=JSON.stringify({status,...data});
  const B="SYNTHETIC_MCP_FILE_261218\n",name="work-widget-origin-toy-261219r.txt",expected="ee18b731c0af3141bae53795a6d6aefaf24a33fc1c78f7b0184d14e260f19abf";
  let boot=false,ref;
  function qualify(raw){
   try{if(typeof raw!=="string"||raw.length>8192)return null;const u=new URL(raw),q=u.searchParams;
    if(u.protocol!=="https:"||u.port||u.username||u.password||u.hash||u.pathname.length<2)return null;
    if(!/^[a-z0-9]{3,24}\.blob\.core\.windows\.net$/.test(u.hostname))return null;
    for(const k of ["sp","se","sr","sig"])if(q.getAll(k).length!==1)return null;
    const exp=Date.parse(q.get("se"));if(q.get("sp")!=="r"||q.get("sr")!=="b"||q.has("si")||!q.get("sig")||!Number.isFinite(exp)||exp<=Date.now())return null;
    return u;
   }catch{return null;}
  }

  async function boundedRead(u){
   const abort=new AbortController(),timer=setTimeout(()=>abort.abort(),8000);
   try{
    const r=await fetch(u.href,{method:"GET",redirect:"error",credentials:"omit",cache:"no-store",referrerPolicy:"no-referrer",signal:abort.signal});
    if(r.status!==200){await r.body?.cancel();return show("REMOTE_HTTP_STATUS",{status:r.status,verifiedBytes:0});}
    const n=r.headers.get("content-length");if(n!==null&&n!=="26"){await r.body?.cancel();return show("BODY_SIZE_REFUSED",{verifiedBytes:0});}
    if(!r.body)return show("NO_READABLE_BODY",{verifiedBytes:0});
    const bytes=new Uint8Array(26),reader=r.body.getReader();let c=0;
    try{for(;;){const x=await reader.read();if(x.done)break;if(c+x.value.byteLength>26){await reader.cancel();return show("BODY_SIZE_REFUSED",{verifiedBytes:0});}bytes.set(x.value,c);c+=x.value.byteLength;}}finally{reader.releaseLock();}
    if(c!==26)return show("BODY_SIZE_MISMATCH",{verifiedBytes:c});
    const sha=Array.from(new Uint8Array(await crypto.subtle.digest("SHA-256",bytes)),x=>x.toString(16).padStart(2,"0")).join("");
    return show(sha===expected?"NATIVE_WORK_WIDGET_FIXED_BYTES_MATCH":"BODY_DIGEST_MISMATCH",{verifiedBytes:c,sha256Matches:sha===expected});
   }catch{return show(abort.signal.aborted?"READ_TIMEOUT":"HOST_OR_BROWSER_READ_BLOCKED",{verifiedBytes:0});}finally{clearTimeout(timer);}
  }
  window.addEventListener('message',e=>{if(boot||e.source!==parent||e.data?.jsonrpc!=="2.0"||e.data?.id!==1||e.data?.result?.protocolVersion!=="2026-01-26")return;boot=true;parent.postMessage({jsonrpc:"2.0",method:"ui/notifications/initialized",params:{}},e.origin==="null"?"*":e.origin);const native=typeof window.openai?.uploadFile==="function"&&typeof window.openai?.getFileDownloadUrl==="function";upload.disabled=!native;show(native?"READY":"NATIVE_HELPERS_UNAVAILABLE",{mode:pinned?"exact-read":"host-classify"});});
  parent.postMessage({jsonrpc:"2.0",id:1,method:"ui/initialize",params:{protocolVersion:"2026-01-26",appInfo:{name:"Work private owner native file check",version:"1.0.0"},appCapabilities:{}}},"*");
  upload.addEventListener("click",async e=>{if(!e.isTrusted||upload.disabled||!boot)return;upload.disabled=true;try{const f=new File([B],name,{type:"text/plain"});if(f.size!==26)return show("WRONG_FIXED_SIZE");const info=await window.openai.uploadFile(f,{library:false});if(typeof info?.fileId!=="string"||!info.fileId||info.fileId.length>1024)return show("NO_NATIVE_FILE_REFERENCE");ref=info.fileId;verify.disabled=false;show("FIXED_TOY_UPLOADED",{toyBytes:26,library:false});}catch{return show("NATIVE_UPLOAD_REJECTED");}});
  verify.addEventListener("click",async e=>{if(!e.isTrusted||verify.disabled||!ref)return;verify.disabled=true;try{const current=ref;ref=null;const response=await window.openai.getFileDownloadUrl({fileId:current});const u=qualify(response?.downloadUrl);if(!u)return show("NO_PUBLIC_AZURE_SHAPE_NO_GET",{verifiedBytes:0});
  if(u.origin!==pinned)return show("AZURE_ORIGIN_ROTATED_NO_GET",{verifiedBytes:0});return await boundedRead(u);
  }catch{return show("NATIVE_TEMP_REFERENCE_UNAVAILABLE",{verifiedBytes:0});}});
 })(${JSON.stringify(PIN[0] || "")});`;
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
            name: "synthetic_work_widget_exact_read",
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
        ";form-action 'none';base-uri 'none';object-src 'none'\"><title>Work native Widget origin trial</title><h2>Work native Widget origin trial</h2><p>Only the built-in fixed 26-byte toy. No user files.</p><button id=upload disabled>Upload fixed 26-byte toy</button><button id=probe disabled>Verify temporary URL</button><pre id=state>BOOTING</pre><script>" +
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
      p.name === "synthetic_work_widget_exact_read" &&
      p.arguments?.sample === "SAFE_TOY" &&
      Object.keys(p.arguments).length === 1
    )
      return out({
        content: [text("SYNTHETIC_WIDGET_ORIGIN_TRIAL_OPEN")],
        structuredContent: { status: "SYNTHETIC_WIDGET_ORIGIN_TRIAL_OPEN" },
      });
    return err(-32601, "Not part of the fixed toy fixture");
  },
};
