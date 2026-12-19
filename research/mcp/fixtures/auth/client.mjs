import http from "node:http";
import https from "node:https";
import { readFileSync } from "node:fs";
import { randomBytes, timingSafeEqual } from "node:crypto";
import assert from "node:assert/strict";
import {
  Client,
  ClientCredentialsProvider,
  StreamableHTTPClientTransport,
} from "@modelcontextprotocol/client";

const version = "2026-07-28",
  marker = "SYNTHETIC_STANDARD_MCP_CLIENT_CREDENTIALS_OK";
const clientId = "synthetic-only-machine",
  clientSecret = randomBytes(32).toString("base64url");
const scope = "mcp:read",
  access = new Map(),
  counts = new Map();
const hit = (k) => counts.set(k, (counts.get(k) ?? 0) + 1);
const seen = (k) => counts.get(k) ?? 0;
const snapshot = () => Object.fromEntries(counts);
const read = async (req) => {
  let n = 0;
  const chunks = [];
  for await (const c of req) {
    n += c.length;
    if (n > 8192) throw new Error("BodyLimit");
    chunks.push(c);
  }
  return Buffer.concat(chunks).toString();
};
const eq = (x, y) => {
  const a = Buffer.from(x ?? ""),
    b = Buffer.from(y ?? "");
  return a.length === b.length && timingSafeEqual(a, b);
};
const respond = (res, status, json, headers = {}) => {
  res.writeHead(status, {
    "Content-Type": "application/json",
    "Cache-Control": "no-store",
    ...headers,
  });
  res.end(JSON.stringify(json));
};
let asOrigin, mcpOrigin, resource, fakeResource;
let advertiseAuthorizationEndpoint = true;
const tls = process.env.MCP_FIXTURE_CERT
  ? {
      key: readFileSync(process.env.MCP_FIXTURE_KEY),
      cert: readFileSync(process.env.MCP_FIXTURE_CERT),
    }
  : undefined;
const base = (server) => (tls ? "https" : "http") + "://127.0.0.1:" + server.address().port;
const listen = async (handler) => {
  const verify = (q, r) => handler(q, r).catch(() => respond(r, 400, { error: "invalid_request" }));
  const s = tls ? https.createServer(tls, verify) : http.createServer(verify);
  await new Promise((y) => s.listen(0, "127.0.0.1", y));
  return s;
};
const close = (s) =>
  new Promise((y) => {
    s.close(() => y());
    s.closeAllConnections();
  });
const as = await listen(async (req, res) => {
  if (req.method === "GET" && req.url === "/.well-known/oauth-authorization-server") {
    hit("as_metadata");
    return respond(res, 200, {
      issuer: asOrigin + "/",
      ...(advertiseAuthorizationEndpoint && {
        authorization_endpoint: asOrigin + "/not-implemented",
      }),
      token_endpoint: asOrigin + "/token",
      grant_types_supported: ["client_credentials"],
      token_endpoint_auth_methods_supported: ["client_secret_basic"],
      scopes_supported: [scope],
      response_types_supported: [],
    });
  }
  if (req.url === "/not-implemented") hit("as_auth_endpoint_requested");
  if (req.method !== "POST" || req.url !== "/token")
    return respond(res, 404, { error: "not_found" });
  hit("as_token");
  const p = new URLSearchParams(await read(req));
  if (p.get("grant_type") !== "client_credentials")
    return respond(res, 400, { error: "unsupported_grant_type" });
  const auth = req.headers.authorization ?? "";
  if (
    !auth.startsWith("Basic ") ||
    !eq(Buffer.from(auth.slice(6), "base64").toString(), clientId + ":" + clientSecret)
  ) {
    hit("as_invalid_client");
    return respond(res, 401, { error: "invalid_client" });
  }
  if (p.has("scope")) hit("as_explicit_scope");
  const want = p.get("scope") ?? scope;
  if (want !== scope) {
    hit("as_invalid_scope");
    return respond(res, 400, { error: "invalid_scope" });
  }
  if (p.get("resource") !== resource) {
    hit("as_invalid_target");
    return respond(res, 400, { error: "invalid_target" });
  }
  const tok = randomBytes(24).toString("base64url");
  access.set(tok, { scope: want, resource, clientId, expires: Date.now() + 45000 });
  hit("as_issue_basic");
  return respond(res, 200, {
    access_token: tok,
    token_type: "Bearer",
    expires_in: 45,
    scope: want,
  });
});
asOrigin = base(as);
const mcp = await listen(async (req, res) => {
  if (req.method === "GET" && req.url === "/.well-known/oauth-protected-resource/mcp") {
    hit("resource_metadata");
    return respond(res, 200, {
      resource,
      authorization_servers: [asOrigin + "/"],
      scopes_supported: [scope],
      bearer_methods_supported: ["header"],
    });
  }
  if (req.url === "/browser-redirect") {
    hit("browser_requested");
    return respond(res, 404, {});
  }
  if (req.url !== "/mcp" && req.url !== "/wrong-audience")
    return respond(res, 404, { error: "not_found" });
  const tok = (req.headers.authorization ?? "").match(/^Bearer (.+)$/)?.[1],
    item = access.get(tok);
  if (req.headers["cf-access-client-id"] || req.headers["cf-access-client-secret"])
    hit("cloudflare_header_present");
  if (!item || item.expires <= Date.now() || item.resource !== mcpOrigin + req.url) {
    hit("resource_401");
    const challenge =
      'Bearer resource_metadata="' +
      mcpOrigin +
      '/.well-known/oauth-protected-resource/mcp", scope="' +
      scope +
      '"';
    return respond(res, 401, {}, { "WWW-Authenticate": challenge });
  }
  if (req.method === "GET") return respond(res, 405, { error: "method_not_allowed" });
  if (req.method !== "POST") return respond(res, 405, { error: "method_not_allowed" });
  const q = JSON.parse(await read(req));
  const modern = req.headers["mcp-protocol-version"] === version || q.method === "server/discover";
  if (q.method === "notifications/initialized") {
    res.writeHead(202);
    res.end();
    return;
  }
  const ok = (result) =>
    respond(res, 200, {
      jsonrpc: "2.0",
      id: q.id,
      result: { ...(modern ? { resultType: "complete" } : {}), ...result },
    });
  const info = { name: "local synthetic standards-only resource", version: "1.0" };
  if (q.method === "server/discover") {
    hit("mcp_discover_auth");
    return ok({
      serverInfo: info,
      capabilities: { tools: {} },
      supportedVersions: [version],
      ttlMs: 0,
      cacheScope: "private",
    });
  }
  if (q.method === "initialize") {
    hit("mcp_initialize_auth");
    return ok({
      serverInfo: info,
      capabilities: { tools: {} },
      protocolVersion: q.params.protocolVersion,
    });
  }
  if (q.method === "tools/list")
    return ok({
      tools: [
        {
          name: "whoami",
          description: "Return only an inert synthetic credential witness.",
          inputSchema: { type: "object", properties: {}, additionalProperties: false },
        },
      ],
    });
  if (q.method === "tools/call" && q.params.name === "whoami" && item.scope === scope) {
    hit("mcp_whoami_auth");
    return ok({
      content: [
        {
          type: "text",
          text: JSON.stringify({ marker, clientId: item.clientId, scope: item.scope }),
        },
      ],
      isError: false,
    });
  }
  if (q.method === "ping") return ok({});
  return respond(res, 404, {
    jsonrpc: "2.0",
    id: q.id,
    error: { code: -32601, message: "No such fixed fixture function" },
  });
});
mcpOrigin = base(mcp);
resource = mcpOrigin + "/mcp";
fakeResource = mcpOrigin + "/wrong-audience";
const open = async (expectedIssuer, secret = clientSecret) => {
  const p = new ClientCredentialsProvider({
    clientId,
    clientSecret: secret,
    scope,
    expectedIssuer,
  });
  const c = new Client(
    { name: "official released Node client", version: "synthetic-1" },
    { versionNegotiation: { mode: "auto" } },
  );
  const t = new StreamableHTTPClientTransport(new URL(resource), { authProvider: p });
  try {
    await c.connect(t);
    return { c, p, t };
  } catch (e) {
    await c.close().catch(() => {});
    throw e;
  }
};
const rawRpc = (u, headers = {}) =>
  fetch(u, {
    method: "POST",
    headers: {
      "content-type": "application/json",
      accept: "application/json, text/event-stream",
      ...headers,
    },
    body: '{"jsonrpc":"2.0","id":"raw-unprivileged","method":"ping"}',
    redirect: "error",
  });
const basic = "Basic " + Buffer.from(clientId + ":" + clientSecret).toString("base64");
const rawToken = (data) =>
  fetch(asOrigin + "/token", {
    method: "POST",
    headers: { Authorization: basic, "Content-Type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({ grant_type: "client_credentials", ...data }),
    redirect: "error",
  });

try {
  let r = await rawRpc(resource);
  assert.equal(r.status, 401);
  assert.match(r.headers.get("www-authenticate"), /oauth-protected-resource/);
  console.log("UNAUTHENTICATED_401_RFC9728_DISCOVERY");
  advertiseAuthorizationEndpoint = false;
  await assert.rejects(
    () => open(asOrigin + "/"),
    (e) => String(e).includes("authorization_endpoint"),
  );
  assert.equal(seen("as_token"), 0);
  console.log("SDK_METADATA_NO_AUTHORIZATION_ENDPOINT_REJECTED_BEFORE_TOKEN");
  advertiseAuthorizationEndpoint = true;
  const rr = await open(asOrigin + "/");
  const response = await rr.c.callTool({ name: "whoami", arguments: {} }),
    proof = JSON.parse(response.content[0].text);
  assert.deepEqual(proof, { marker, clientId, scope });
  assert.equal(rr.p.tokens()?.token_type, "Bearer");
  assert.ok(seen("as_issue_basic") === 1);
  assert.equal(seen("as_explicit_scope"), 1);
  assert.equal(seen("mcp_discover_auth"), 1);
  assert.ok(!seen("browser_requested"));
  console.log("SDK_POSITIVE", proof.marker, proof.scope, "modern-discover=1");
  const stamp = seen("as_token");
  await assert.rejects(
    () => open(mcpOrigin + "/"),
    (e) =>
      e.name === "AuthorizationServerMismatchError" ||
      /issuer mismatch|authorization server mismatch|different issuer/i.test(e.message),
  );
  assert.equal(seen("as_token"), stamp);
  console.log("SDK_PINNED_WRONG_ISSUER_REJECTS_BEFORE_SECRET_TRANSMISSION");
  await assert.rejects(() => open(asOrigin + "/", "wrong-synthetic-secret"));
  assert.ok(seen("as_invalid_client") > 0);
  console.log("SDK_WRONG_SECRET_REJECTED");
  r = await rawToken({ scope: "mcp:write", resource });
  assert.equal(r.status, 400);
  assert.equal((await r.json()).error, "invalid_scope");
  console.log("RAW_WRONG_SCOPE_400");
  r = await rawToken({ scope, resource: fakeResource });
  assert.equal(r.status, 400);
  assert.equal((await r.json()).error, "invalid_target");
  console.log("RAW_WRONG_REQUEST_RESOURCE_400");
  const valid = rr.p.tokens().access_token;
  r = await rawRpc(fakeResource, { Authorization: "Bearer " + valid });
  assert.equal(r.status, 401);
  console.log("RESOURCE_WRONG_AUDIENCE_401");
  r = await rawRpc(resource, {
    "CF-Access-Client-Id": "synthetic-header-only",
    "CF-Access-Client-Secret": "synthetic-header-only",
  });
  assert.equal(r.status, 401);
  console.log("RAW_SERVICE_AUTH_STYLE_HEADERS_ALONE_401");
  access.get(valid).expires = Date.now() - 1;
  r = await rawRpc(resource, { Authorization: "Bearer " + valid });
  assert.equal(r.status, 401);
  console.log("RAW_EXPIRED_TOKEN_401");
  assert.equal(seen("as_auth_endpoint_requested"), 0);
  await rr.c.close();
  console.log("COUNTS", JSON.stringify(snapshot()));
} finally {
  await close(mcp);
  await close(as);
}
