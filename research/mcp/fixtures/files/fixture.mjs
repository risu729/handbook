import { createServer } from "node:http";
import { createHash } from "node:crypto";
import { pathToFileURL } from "node:url";
export const TOY = "SYNTHETIC_MCP_FILE_261218\n",
  NAME = "mcp-file-probe-261218.mcpfiletest",
  OUT = "mcp-app-download-261218.txt";
export const SIZE = Buffer.byteLength(TOY),
  SHA = createHash("sha256").update(TOY).digest("hex");
const V = "2026-07-28",
  L = "2025-11-25",
  BRIDGE = "2026-01-26",
  MIME = "text/html;profile=mcp-app";
const TOOLS = {
  widget: "synthetic_vendor_widget",
  standard: "synthetic_standard_download",
  viewer: "synthetic_desktop_viewer",
};
const uri = (lane) => "ui://synthetic-local-file-boundaries/" + lane + ".html";
const noExtra = { type: "object", additionalProperties: false };
const inputs = {
  sample: {
    ...noExtra,
    required: ["sample"],
    properties: { sample: { type: "string", enum: ["SAFE_TOY"] } },
  },
  viewer: {
    ...noExtra,
    required: ["file"],
    properties: {
      file: {
        ...noExtra,
        required: ["name", "resourceUri"],
        properties: {
          name: { type: "string", enum: [NAME] },
          resourceUri: { type: "string", minLength: 1, maxLength: 512 },
        },
      },
    },
  },
};
const shape = (x, keys) => !!x && typeof x === "object" && Object.keys(x).sort().join(",") === keys;
function widgetRuntime(LANE, TOY, NAME, OUT, SIZE, BRIDGE) {
  const out = (id, value) => (document.getElementById(id).textContent = JSON.stringify(value));
  const node = (id) => document.getElementById(id),
    p = window.parent,
    pending = new Map();
  let seq = 100,
    ready = false,
    origin,
    host = {},
    viewerPending,
    viewerTried = false,
    ref = null;
  const post = (m) =>
    p.postMessage({ jsonrpc: "2.0", ...m }, origin && origin !== "null" ? origin : "*");
  const ask = (method, params) =>
    new Promise((resolve, reject) => {
      const id = ++seq;
      const timer = setTimeout(() => {
        pending.delete(id);
        reject({ code: "TIMEOUT" });
      }, 10000);
      pending.set(id, (m) => {
        clearTimeout(timer);
        if (m.error) reject(m.error);
        else resolve(m.result);
      });
      post({ id, method, params });
    });
  const err = (e) => ({
    state: e?.code === "TIMEOUT" ? "TIMEOUT" : "ERROR",
    code: Number.isInteger(e?.code) ? e.code : null,
  });
  const fn = (k) => typeof window.openai?.[k] === "function",
    cap = (o, k) => !!o && Object.hasOwn(o, k),
    goodId = (x) => typeof x === "string" && x.length > 0 && x.length <= 512;
  function refresh() {
    out("bridge", {
      lane: LANE,
      ready,
      downloadFile: cap(host, "downloadFile"),
      openaiResource: cap(host.experimental, "openai/resource"),
      selectFiles: fn("selectFiles"),
      uploadFile: fn("uploadFile"),
      getFileDownloadUrl: fn("getFileDownloadUrl"),
    });
  }
  function viewer() {
    if (!ready || !viewerPending || viewerTried) return;
    viewerTried = true;
    const f = viewerPending;
    viewerPending = undefined;
    const name = f?.name === NAME,
      handle = goodId(f?.resourceUri),
      supported = cap(host.experimental, "openai/resource");
    out("viewer", {
      state: "INPUT",
      exactSyntheticBasename: name,
      opaqueHandlePresent: handle,
      openaiResource: supported,
    });
    if (!name || !handle || !supported) return;
    ask("resources/read", {
      uri: f.resourceUri,
      _meta: { "openai/resource": { representation: "text" } },
    })
      .then((r) => {
        const c = r?.contents,
          match =
            Array.isArray(c) &&
            c.length === 1 &&
            c[0]?.text === TOY &&
            new TextEncoder().encode(c[0].text).length === SIZE;
        out("viewer", {
          state: match ? "FIXED_BYTES_MATCH" : "CONTENT_MISMATCH",
          bytesMatched: match ? SIZE : null,
        });
      })
      .catch((e) => out("viewer", err(e)));
  }
  window.addEventListener("message", (ev) => {
    const m = ev.data;
    if (ev.source !== p || m?.jsonrpc !== "2.0" || (origin !== undefined && ev.origin !== origin))
      return;
    if (pending.has(m.id) && !m.method) {
      if (!ready && m.result?.protocolVersion === BRIDGE) origin = ev.origin;
      const cb = pending.get(m.id);
      pending.delete(m.id);
      cb(m);
      return;
    }
    if (LANE === "viewer" && m.method === "ui/notifications/tool-input" && !viewerTried) {
      viewerPending = m.params?.arguments?.file;
      viewer();
    }
  });
  ask("ui/initialize", {
    protocolVersion: BRIDGE,
    appInfo: { name: "Fixed synthetic files", version: "1.0.0" },
    appCapabilities: {},
  })
    .then((r) => {
      if (r?.protocolVersion !== BRIDGE || !r.hostCapabilities) throw { code: "VERSION" };
      ready = true;
      host = r.hostCapabilities;
      post({ method: "ui/notifications/initialized", params: {} });
      refresh();
      viewer();
    })
    .catch((e) => out("bridge", err(e)));
  function one(id, action) {
    const b = node(id);
    if (!b) return;
    let tried = false;
    b.addEventListener("click", (e) => {
      if (!e.isTrusted || tried) return;
      if (!ready) return out(id + "Receipt", { state: "NOT_READY" });
      tried = true;
      b.disabled = true;
      refresh();
      Promise.resolve(action()).catch((e) => out(id + "Receipt", err(e)));
    });
  }
  one("select", async () => {
    if (!fn("selectFiles")) return out("selectReceipt", { state: "UNAVAILABLE" });
    out("selectReceipt", { state: "PICKER_REQUESTED" });
    const a = await window.openai.selectFiles();
    if (!Array.isArray(a) || a.length === 0) return out("selectReceipt", { state: "NO_SELECTION" });
    const f = a.length === 1 ? a[0] : null;
    if (f?.fileName !== NAME || f?.mimeType !== "text/plain" || !goodId(f?.fileId))
      return out("selectReceipt", { state: "NOT_FIXED_TOY" });
    ref = { id: f.fileId, source: "PICKER" };
    out("selectReceipt", { state: "FIXED_TOY_SELECTED", fileIdPresent: true });
  });
  one("upload", async () => {
    if (!fn("uploadFile")) return out("uploadReceipt", { state: "UNAVAILABLE" });
    const a = node("toy").files,
      f = a.length === 1 ? a[0] : null;
    if (f?.name !== NAME || f?.size !== SIZE || (await f.text()) !== TOY)
      return out("uploadReceipt", { state: "NOT_FIXED_TOY" });
    const r = await window.openai.uploadFile(new File([TOY], NAME, { type: "text/plain" }), {
      library: false,
    });
    if (!goodId(r?.fileId)) return out("uploadReceipt", { state: "MISSING_FILE_ID" });
    ref = { id: r.fileId, source: "UPLOAD" };
    out("uploadReceipt", {
      state: "FIXED_TOY_UPLOADED",
      fileIdPresent: true,
      bytes: SIZE,
      library: false,
    });
  });
  one("downloadUrl", async () => {
    if (!fn("getFileDownloadUrl")) return out("downloadUrlReceipt", { state: "UNAVAILABLE" });
    if (!ref) return out("downloadUrlReceipt", { state: "NO_VERIFIED_TOY_REFERENCE" });
    const { id, source } = ref,
      r = await window.openai.getFileDownloadUrl({ fileId: id });
    let https = false;
    try {
      const u = new URL(r?.downloadUrl);
      https = u.protocol === "https:" && !u.username && !u.password;
    } catch {}
    out("downloadUrlReceipt", {
      state: https ? "TEMPORARY_HTTPS_REFERENCE" : "NO_HTTPS_REFERENCE",
      from: source,
      fetched: false,
    });
  });
  one("standard", async () => {
    if (!cap(host, "downloadFile")) return out("standardReceipt", { state: "NOT_ADVERTISED" });
    out("standardReceipt", { state: "HOST_REQUESTED" });
    const r = await ask("ui/download-file", {
      contents: [
        {
          type: "resource",
          resource: { uri: "file:///synthetic/" + OUT, mimeType: "text/plain", text: TOY },
        },
      ],
    });
    out("standardReceipt", {
      state: r?.isError === true ? "HOST_REJECTED" : "HOST_ACK_ONLY",
      verifyActualFileOnHost: true,
    });
  });
}
export function js(lane) {
  return (
    "(" +
    widgetRuntime.toString() +
    ")(" +
    [lane, TOY, NAME, OUT, SIZE, BRIDGE].map((x) => JSON.stringify(x)).join(",") +
    ");"
  );
}
export function html(lane) {
  const script = js(lane),
    hash = createHash("sha256").update(script).digest("base64");
  const controls = {
    widget:
      '<p>Only the fixed synthetic file. In Library choose only the pre-seeded test toy; do not select other files.</p><button id=select>Open native Library picker for the fixed toy</button><pre id=selectReceipt></pre><label for=toy>Choose fixed local toy</label><input id=toy type=file accept=".mcpfiletest"><button id=upload>Upload toy without Library storage</button><pre id=uploadReceipt></pre><button id=downloadUrl>Check temporary URL type only</button><pre id=downloadUrlReceipt></pre>',
    standard:
      "<button id=standard>Run standard Apps download of fixed 26-byte toy</button><pre id=standardReceipt></pre>",
    viewer:
      "<p>Desktop file entrypoint, read only. Open just the named synthetic toy.</p><pre id=viewer></pre>",
  };
  return (
    "<!doctype html><meta charset=utf-8><meta http-equiv=\"Content-Security-Policy\" content=\"default-src 'none'; script-src 'sha256-" +
    hash +
    "'; connect-src 'none'; form-action 'none'; object-src 'none'; base-uri 'none'\"><title>Fixed synthetic files</title><h2>Fixed synthetic file: " +
    lane +
    "</h2><pre id=bridge></pre>" +
    controls[lane] +
    "<script>" +
    script +
    "</script>"
  );
}
export function handle(lane, msg, wire) {
  const p = msg?.params ?? {},
    id = msg?.id ?? null,
    method = msg?.method,
    modern =
      method === "server/discover" ||
      wire === V ||
      p?._meta?.["io.modelcontextprotocol/protocolVersion"] === V;
  const err = (code, message) => ({ jsonrpc: "2.0", id, error: { code, message } });
  const ok = (result) => ({
    jsonrpc: "2.0",
    id,
    result: { ...(modern ? { resultType: "complete" } : {}), ...result },
  });
  const serverInfo = { name: "synthetic-local-files-" + lane, version: "1.0.0" },
    capabilities = { tools: {}, resources: {} },
    cache = modern ? { ttlMs: 60000, cacheScope: "private" } : {};
  if (!Object.hasOwn(TOOLS, lane) || msg?.jsonrpc !== "2.0")
    return err(-32600, "Invalid synthetic request");
  if (method === "initialize") return ok({ protocolVersion: L, serverInfo, capabilities });
  if (method === "notifications/initialized") return null;
  if (method === "server/discover")
    return ok({
      serverInfo,
      supportedVersions: [V, L],
      ...cache,
      capabilities: {
        ...capabilities,
        extensions: { "io.modelcontextprotocol/ui": { mimeTypes: [MIME] } },
      },
    });
  if (method === "ping") return ok({});
  if (method === "tools/list") {
    const viewer = lane === "viewer";
    return ok({
      tools: [
        {
          name: TOOLS[lane],
          description: "Fixed synthetic case only; use rendered native product controls.",
          inputSchema: viewer ? inputs.viewer : inputs.sample,
          annotations: {
            readOnlyHint: true,
            destructiveHint: false,
            idempotentHint: true,
            openWorldHint: false,
          },
          _meta: {
            ui: { resourceUri: uri(lane), visibility: ["model"] },
            ...(viewer
              ? { "openai/ui": { entrypoints: [{ type: "file", extensions: [".mcpfiletest"] }] } }
              : {}),
          },
        },
      ],
      ...cache,
    });
  }
  if (method === "resources/list")
    return ok({
      resources: [{ name: "Fixed synthetic " + lane, uri: uri(lane), mimeType: MIME }],
      ...cache,
    });
  if (method === "resources/templates/list") return ok({ resourceTemplates: [], ...cache });
  if (method === "resources/read") {
    if (p.uri !== uri(lane)) return err(-32602, "Only the local UI resource is available");
    return ok({
      contents: [
        {
          uri: uri(lane),
          mimeType: MIME,
          text: html(lane),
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
  }
  if (method !== "tools/call") return err(-32601, "Unknown synthetic method");
  const a = p.arguments;
  if (p.name !== TOOLS[lane]) return err(-32602, "Wrong synthetic lane");
  if (lane === "viewer") {
    const f = a?.file;
    if (
      !shape(a, "file") ||
      !shape(f, "name,resourceUri") ||
      f.name !== NAME ||
      typeof f.resourceUri !== "string" ||
      !f.resourceUri ||
      f.resourceUri.length > 512
    )
      return err(-32602, "Only fixed basename and host handle are allowed");
    return ok({
      content: [{ type: "text", text: "SYNTHETIC_DESKTOP_VIEWER_OPEN" }],
      structuredContent: { fixedName: true, hostHandlePresent: true },
    });
  }
  if (!shape(a, "sample") || a.sample !== "SAFE_TOY") return err(-32602, "Only SAFE_TOY");
  return ok({
    content: [{ type: "text", text: "SYNTHETIC_FILE_WIDGET_OPEN" }],
    structuredContent: { lane, marker: "SYNTHETIC_FILE_WIDGET_OPEN" },
  });
}
export function listen(port = 0) {
  const methods = new Set([
      "server/discover",
      "initialize",
      "notifications/initialized",
      "ping",
      "tools/list",
      "tools/call",
      "resources/list",
      "resources/read",
      "resources/templates/list",
    ]),
    counts = Object.create(null);
  return createServer(async (req, res) => {
    const send = (code, obj) => {
      res.writeHead(code, {
        "Content-Type": "application/json",
        "Cache-Control": "no-store",
        "X-Content-Type-Options": "nosniff",
      });
      res.end(obj === undefined ? "" : JSON.stringify(obj));
    };
    if (
      req.socket.remoteAddress !== "127.0.0.1" ||
      !/^127\.0\.0\.1:\d+$/.test(req.headers.host ?? "") ||
      req.headers.origin ||
      req.headers.authorization ||
      req.headers.cookie
    )
      return send(403);
    if (req.method === "GET" && req.url === "/counts") return send(200, counts);
    const lane = Object.keys(TOOLS).find((k) => req.url === "/" + k + "/mcp");
    if (req.method !== "POST" || !lane) return send(404);
    if (!/^application\/json(?:\s*;|$)/i.test(req.headers["content-type"] ?? "")) return send(415);
    let size = 0,
      parts = [];
    try {
      for await (const part of req) {
        size += part.length;
        if (size > 16384) return send(413);
        parts.push(part);
      }
      const m = JSON.parse(Buffer.concat(parts).toString("utf8"));
      const key = lane + ":" + (methods.has(m?.method) ? m.method : "other");
      counts[key] = Math.min((counts[key] ?? 0) + 1, 1000);
      const result = handle(lane, m, req.headers["mcp-protocol-version"]);
      return result ? send(result.error ? 400 : 200, result) : send(202);
    } catch {
      return send(400);
    }
  }).listen(port, "127.0.0.1");
}
if (import.meta.url === pathToFileURL(process.argv[1] ?? "").href) {
  const port = Number(process.env.PORT ?? 8791);
  if (!Number.isInteger(port) || port < 1024 || port > 65535)
    throw new Error("set unprivileged loopback PORT");
  const srv = listen(port);
  srv.on("listening", () =>
    console.log(
      "Fixed synthetic MCP fixture: http://127.0.0.1:" +
        port +
        " ({widget,standard,viewer}/mcp, /counts)",
    ),
  );
}
