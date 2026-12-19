const REVISION = "work-atomic-repro-disabled";
const HOST = "exact-verified-test-host.invalid",
  EXP = 0,
  NAME = "mcp-work-atomic-261218w-26b.txt",
  SIZE = 26,
  SHA = "ee18b731c0af3141bae53795a6d6aefaf24a33fc1c78f7b0184d14e260f19abf",
  MODERN = "2026-07-28",
  LEGACY = "2025-11-25",
  TOOL = "file_boundary_vendor_check";
const HTTPS_HOST_FAMILIES = ["openai.com", "chatgpt.com", "oaiusercontent.com", "oaistatic.com"];
const KNOWN_ORIGINS = new Set([
  "https://synthetic.oaiusercontent.com",
  "https://files.oaiusercontent.com",
  "https://chatgpt.com",
  "https://cdn.openai.com",
  "https://api.openai.com",
  "https://persistent.oaistatic.com",
  "https://files.chatgpt.com",
]);
function configuredOrigins(env) {
  try {
    const values = JSON.parse(env.PINNED_DOWNLOAD_ORIGINS || "[]");
    if (!Array.isArray(values)) return [];
    return values.filter((value) => {
      const url = new URL(value);
      return url.protocol === "https:" && !url.port && url.origin === value;
    });
  } catch {
    return [];
  }
}
const pins = (env, f) => f.signature === "AzureSAS" && configuredOrigins(env).includes(f.u.origin);
const caps = { tools: {} },
  info = { name: "synthetic-native-fileparams-bytes", version: "1.0.0" },
  h = { "Cache-Control": "no-store", "X-Content-Type-Options": "nosniff" };
const desc = {
  name: TOOL,
  title: "Check a single fixed native attachment",
  description:
    "Only the one approved synthetic 26-byte attachment passed by genuine OpenAI native file parameters. Do not invent or copy references or choose another file.",
  inputSchema: {
    type: "object",
    properties: {
      input: {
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
      trial: { type: "string", enum: ["atomic_once", "read_once"] },
      proof_gate: { type: "string", pattern: "^[0-9a-f]{32}$" },
    },
    required: ["input", "trial", "proof_gate"],
    additionalProperties: false,
  },
  annotations: {
    readOnlyHint: true,
    idempotentHint: false,
    openWorldHint: false,
    destructiveHint: false,
  },
  _meta: { "openai/fileParams": ["input"] },
};
const CTRL = "work_attachment_control";
const ctrlDesc = {
  name: CTRL,
  title: "Fixed Work plug-in reachability",
  description: "Independent ordinary MCP tool, no files and no external request.",
  inputSchema: { type: "object", additionalProperties: false },
  annotations: { readOnlyHint: true, destructiveHint: false, openWorldHint: false },
};
const no = () => new Response(null, { status: 404, headers: h });
function eq(a, b) {
  if (typeof a !== "string" || typeof b !== "string" || a.length !== b.length) return false;
  let d = 0;
  for (let i = 0; i < a.length; i++) d |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return d === 0;
}
function props(f) {
  if (
    !f ||
    typeof f !== "object" ||
    Array.isArray(f) ||
    Object.keys(f).some((x) => !["download_url", "file_id", "file_name", "mime_type"].includes(x))
  )
    return { safe: false };
  const name = f.file_name === NAME,
    mime = f.mime_type === undefined || f.mime_type === "text/plain",
    opaque =
      typeof f.file_id === "string" &&
      f.file_id.length > 0 &&
      f.file_id.length <= 512 &&
      !/[\u0000-\u001f\u007f]/.test(f.file_id);
  let u;
  try {
    if (
      typeof f.download_url !== "string" ||
      f.download_url.length > 4500 ||
      /[\r\n]/.test(f.download_url)
    )
      return { safe: false, name, mime, opaque };
    u = new URL(f.download_url);
  } catch {
    return { safe: false, name, mime, opaque };
  }
  const family = HTTPS_HOST_FAMILIES.find((s) => u.hostname === s || u.hostname.endsWith("." + s));
  const clean = u.protocol === "https:" && !u.username && !u.password && !u.port && !u.hash;
  const azureStorageHost =
    clean && /^[a-z0-9]{3,24}\.blob\.core\.windows\.net$/.test(u.hostname) ? u.hostname : null;
  const specifiedName = u.searchParams.get("rscd");
  const nameSigned =
    typeof specifiedName === "string" &&
    specifiedName.length < 512 &&
    (specifiedName.includes('filename="' + NAME + '"') ||
      specifiedName.includes("filename*=UTF-8''" + NAME));
  const pathFamily = u.pathname.includes("/files/")
    ? "files"
    : u.pathname.includes("/backend-api/")
      ? "backend-api"
      : u.pathname.includes("/file")
        ? "file"
        : "other";
  const match =
    opaque &&
    (u.pathname.split("/").some((x) => {
      try {
        return decodeURIComponent(x) === f.file_id;
      } catch {
        return false;
      }
    }) ||
      ["id", "file_id"].some((k) => u.searchParams.get(k) === f.file_id));
  let et = u.searchParams.get("se"),
    sig = u.searchParams.get("sig"),
    signature = "none",
    expiry = false,
    readScope = false;
  if (
    et &&
    sig &&
    u.searchParams.get("sp") === "r" &&
    u.searchParams.get("sr") === "b" &&
    sig.length >= 24
  ) {
    signature = "AzureSAS";
    let t = Date.parse(et);
    expiry = t > Date.now() && t <= Date.now() + 24 * 60000 * 60;
    readScope = true;
  } else if (
    u.searchParams.get("X-Amz-Algorithm") === "AWS4-HMAC-SHA256" &&
    /^[a-f0-9]{64}$/i.test(u.searchParams.get("X-Amz-Signature") ?? "")
  ) {
    signature = "AWS4";
    let d = u.searchParams.get("X-Amz-Date") ?? "",
      n = Number(u.searchParams.get("X-Amz-Expires"));
    const a = /^(\d{4})(\d{2})(\d{2})T(\d{2})(\d{2})(\d{2})Z$/.exec(d);
    let start = a ? Date.parse(a.slice(1, 4).join("-") + "T" + a.slice(4, 7).join(":") + "Z") : NaN;
    expiry =
      Number.isFinite(start) &&
      n > 0 &&
      n <= 86400 &&
      start + n * 1000 > Date.now() &&
      start < Date.now() + 300000;
    readScope = true;
  } else if (u.searchParams.has("sig") && u.searchParams.has("expires")) {
    signature = "KnownSignedExpiryFields";
    const t = Number(u.searchParams.get("expires"));
    expiry =
      Number.isInteger(t) &&
      t * 1000 > Date.now() &&
      t * 1000 <= Date.now() + 86400000 &&
      (u.searchParams.get("sig")?.length ?? 0) >= 24;
    readScope = true;
  } else if (u.searchParams.has("sig") || u.searchParams.has("token"))
    signature = "OtherSignedFields";
  return {
    safe: true,
    name,
    mime,
    opaque,
    clean,
    azureStorageHost,
    nameSigned,
    family: family ?? "other",
    knownOrigin: KNOWN_ORIGINS.has(u.origin) ? u.origin : null,
    linked: match,
    pathFamily,
    signature,
    expiry,
    readScope,
    u,
    fileId: f.file_id,
  };
}
function view(f) {
  const { u, fileId, ...p } = f;
  return p;
}
async function readCapped(r) {
  const len = r.headers.get("Content-Length");
  if (len !== null && len !== "26") return { error: "SIZE_OR_REPRESENTATION_MISMATCH" };
  const rd = r.body?.getReader();
  if (!rd) return { error: "EMPTY_RESPONSE" };
  const all = new Uint8Array(26);
  let n = 0;
  try {
    for (;;) {
      const x = await rd.read();
      if (x.done) break;
      n += x.value.byteLength;
      if (n > SIZE) {
        await rd.cancel();
        return { error: "SIZE_CAP" };
      }
      all.set(x.value, n - x.value.byteLength);
    }
  } finally {
    rd.releaseLock();
  }
  if (n !== SIZE) return { error: "WRONG_SIZE", n };
  const hash = [...new Uint8Array(await crypto.subtle.digest("SHA-256", all))]
    .map((x) => x.toString(16).padStart(2, "0"))
    .join("");
  return { n, match: hash === SHA };
}
export class Once {
  constructor(state, env) {
    this.state = state;
    this.env = env;
  }
  async fetch(req) {
    const lane = new URL(req.url).pathname;
    if (Date.now() > EXP) return no();
    if (req.method === "POST" && lane === "/safe-witness") {
      const a = await req.json();
      await this.state.storage.put("class_witness", a);
      return Response.json({ accepted: true }, { headers: h });
    }
    if (req.method === "POST" && lane.startsWith("/signal/")) {
      const key = lane.slice(8);
      if (!["ordinary", "nativeClassify", "nativeRead", "malformed"].includes(key)) return no();
      await this.state.storage.transaction(async (tx) => {
        await tx.put("count:" + key, ((await tx.get("count:" + key)) ?? 0) + 1);
      });
      return Response.json({ accepted: true }, { headers: h });
    }
    if (req.method === "GET" && lane === "/receipt") {
      const r = await this.state.storage.get("receipt");
      return Response.json(
        {
          reserved: (await this.state.storage.get("reserved")) === true,
          bound: typeof (await this.state.storage.get("bound")) === "string",
          revision: REVISION,
          receipt: r ?? null,
          pinnedConfigured: configuredOrigins(this.env).length > 0,
          lastClassification: (await this.state.storage.get("class_witness")) ?? null,
          counters: Object.fromEntries(
            await Promise.all(
              ["ordinary", "nativeClassify", "nativeRead", "malformed"].map(async (key) => [
                key,
                (await this.state.storage.get("count:" + key)) ?? 0,
              ]),
            ),
          ),
        },
        { headers: h },
      );
    }
    if (req.method !== "POST" || lane !== "/atomic") return no();
    let f;
    try {
      f = props(await req.json());
    } catch {
      return no();
    }

    if (
      !f.safe ||
      !f.name ||
      !f.mime ||
      !f.clean ||
      !f.opaque ||
      !f.expiry ||
      !f.readScope ||
      !(f.knownOrigin || f.azureStorageHost)
    )
      return Response.json({ status: "REFUSED_BY_TEST_GUARD", bytesFetched: false });
    const kp = await crypto.subtle.importKey(
      "raw",
      new TextEncoder().encode(this.env.FIXED_TEST_GATE),
      { name: "HMAC", hash: "SHA-256" },
      false,
      ["sign"],
    );
    const fp = [
      ...new Uint8Array(
        await crypto.subtle.sign(
          "HMAC",
          kp,
          new TextEncoder().encode(JSON.stringify([f.u.origin, f.u.pathname, f.fileId])),
        ),
      ),
    ]
      .map((x) => x.toString(16).padStart(2, "0"))
      .join("");
    if (!pins(this.env, f))
      return Response.json({ status: "ATOMIC_EXACT_ORIGIN_REFUSED", bytesFetched: false });
    await this.state.storage.put("class_witness", {
      revision: REVISION,
      exactOrigin: true,
      nameMatches: true,
      clean: true,
      readScope: true,
      expiry: true,
      opaque: true,
      pinnedExactly: true,
    });
    const acquired = await this.state.storage.transaction(async (tx) => {
      if ((await tx.get("reserved")) || (await tx.get("bound"))) return false;
      await tx.put("bound", fp);
      await tx.put("reserved", true);
      return true;
    });
    if (!acquired)
      return Response.json({ status: "ONE_GET_ALREADY_RESERVED", bytesFetched: false });
    if (!eq(await this.state.storage.get("bound"), fp))
      return Response.json({ status: "ATOMIC_EXACT_BIND_MISMATCH", bytesFetched: false });
    const ac = new AbortController(),
      timeout = setTimeout(() => ac.abort(), 8500);
    let result;
    try {
      const resp = await fetch(f.u.href, {
        method: "GET",
        redirect: "manual",
        credentials: "omit",
        cache: "no-store",
        headers: { Accept: "text/plain, application/octet-stream" },
        signal: ac.signal,
      });
      if (resp.status !== 200)
        result = { status: "NO_USABLE_HTTP_BODY", httpStatus: resp.status, bytesFetched: false };
      else {
        const ct = resp.headers.get("Content-Type")?.split(";")[0].trim().toLowerCase();
        if (ct !== "text/plain" && ct !== "application/octet-stream")
          result = { status: "CONTENT_TYPE_REFUSED", httpStatus: 200, bytesFetched: false };
        else {
          const z = await readCapped(resp);
          result = {
            status: z.error ?? (z.match ? "NATIVE_FILEPARAMS_FIXED_BYTES_MATCH" : "HASH_MISMATCH"),
            bytesFetched: z.match === true,
            byteCount: z.n ?? null,
            sha256Matches: z.match === true,
          };
        }
      }
    } catch {
      result = { status: "BOUNDED_FETCH_FAILED", bytesFetched: false };
    } finally {
      clearTimeout(timeout);
    }
    await this.state.storage.put("receipt", result);
    return Response.json(result, { headers: h });
  }
}
export default {
  async fetch(req, env) {
    const u = new URL(req.url);
    if (
      Date.now() <= EXP &&
      u.hostname === HOST &&
      u.protocol === "https:" &&
      u.pathname === "/receipt" &&
      !u.search &&
      req.method === "GET" &&
      env.EXACT_PORTAL_TEST_TOKEN &&
      eq(req.headers.get("Authorization"), "Bearer " + env.EXACT_PORTAL_TEST_TOKEN) &&
      eq(req.headers.get("X-Exact-Test-Gate"), env.FIXED_TEST_GATE)
    )
      return env.EXACT_ONCE.getByName("atomic").fetch("https://internal.invalid/receipt");
    if (
      !env.FIXED_TEST_GATE ||
      Date.now() > EXP ||
      u.hostname !== HOST ||
      u.protocol !== "https:" ||
      u.pathname !== "/mcp" ||
      u.search ||
      req.method !== "POST" ||
      !env.EXACT_PORTAL_TEST_TOKEN ||
      !eq(req.headers.get("Authorization"), "Bearer " + env.EXACT_PORTAL_TEST_TOKEN) ||
      !/^application\/json(?:\s*;|$)/i.test(req.headers.get("Content-Type") ?? "")
    )
      return no();
    const rd = req.body?.getReader();
    if (!rd) return no();
    let size = 0;
    const parts = [];
    try {
      for (;;) {
        const x = await rd.read();
        if (x.done) break;
        size += x.value.length;
        if (size > 8192) {
          await rd.cancel();
          return no();
        }
        parts.push(x.value);
      }
    } catch {
      return no();
    }
    const b = new Uint8Array(size);
    let j = 0;
    for (const p of parts) {
      b.set(p, j);
      j += p.length;
    }
    let m;
    try {
      m = JSON.parse(new TextDecoder().decode(b));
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
        req.headers.get("MCP-Protocol-Version") === MODERN ||
        p?._meta?.["io.modelcontextprotocol/protocolVersion"] === MODERN;
    const ok = (x) =>
      Response.json(
        { jsonrpc: "2.0", id, result: { ...(modern ? { resultType: "complete" } : {}), ...x } },
        { headers: h },
      );
    const out = (x) => ok({ content: [{ type: "text", text: x.status }], structuredContent: x });
    const cache = modern ? { ttlMs: 5000, cacheScope: "private" } : {};
    switch (m.method) {
      case "initialize":
        return ok({ protocolVersion: LEGACY, serverInfo: info, capabilities: caps });
      case "server/discover":
        return ok({
          serverInfo: info,
          supportedVersions: [MODERN, LEGACY],
          capabilities: caps,
          ...cache,
        });
      case "notifications/initialized":
        return new Response(null, { status: 202, headers: h });
      case "ping":
        return ok({});
      case "tools/list":
        return ok({ tools: [desc], ...cache });
      case "prompts/list":
        return ok({ prompts: [], ...cache });
      case "resources/list":
        return ok({ resources: [], ...cache });
      case "resources/templates/list":
        return ok({ resourceTemplates: [], ...cache });
      case "tools/call": {
        const a = p.arguments;
        if (
          p.name !== TOOL ||
          !a ||
          Object.keys(a).length !== 3 ||
          !eq(a.proof_gate, env.FIXED_TEST_GATE) ||
          !["atomic_once", "read_once"].includes(a.trial)
        )
          return out({ status: "EXACT_ATOMIC_TEST_GATE_REQUIRED", bytesFetched: false });
        const f = props(a.input);
        if (
          !f.safe ||
          !f.name ||
          !f.mime ||
          !f.clean ||
          !f.opaque ||
          !f.expiry ||
          !f.readScope ||
          !pins(env, f)
        ) {
          return out({
            status: "ATOMIC_NATIVE_ATTACHMENT_GUARD_REFUSED",
            revision: REVISION,
            bytesFetched: false,
            nameMatches: f.name === true,
            clean: f.clean === true,
            exactOrigin: !!f.u && pins(env, f),
            signature: f.signature ?? "none",
          });
        }
        const d = env.EXACT_ONCE.getByName("atomic");
        await d.fetch("https://internal.invalid/signal/nativeRead", { method: "POST" });
        const receipt = await d.fetch("https://internal.invalid/atomic", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(a.input),
        });
        return out(await receipt.json());
      }
    }
    return Response.json(
      {
        jsonrpc: "2.0",
        id,
        error: { code: -32602, message: "Only the fixed synthetic attachment test is available" },
      },
      { headers: h },
    );
  },
};
