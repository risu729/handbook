import assert from "node:assert/strict";
import { createHash, randomBytes } from "node:crypto";
import { namespace } from "./memory.mjs";
import schema from "./core/schema.mjs";
import session, { StopTrial } from "./core/session.mjs";
import sender, { State as Sender } from "./events/sender.mjs";
import receiver, { State as Receiver } from "./events/receiver.mjs";
import maps from "./auth/maps.mjs";
import tasks from "./cards/worker.mjs";
import lanes, { FileBoundaryCounter } from "./files/lanes.mjs";

const v = "2026-07-28",
  ns = "io.modelcontextprotocol/";
const base = "https://fixture.invalid";
const key = randomBytes(32).toString("hex");
const auth = { Authorization: "Bearer " + key };
function rpc(method, params = {}, headers = {}, path = "/mcp") {
  const body = {
    jsonrpc: "2.0",
    id: 1,
    method,
    params: { ...params, _meta: { [ns + "protocolVersion"]: v } },
  };
  return new Request(base + path, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      "Mcp-Method": method,
      "Mcp-Name": params.name || "",
      "Mcp-Protocol-Version": v,
      ...headers,
    },
    body: JSON.stringify(body),
  });
}
for (const mode of ["valid", "invalid_result", "tool_error", "mixed_types"]) {
  const { result } = await (
    await schema.fetch(rpc("tools/call", { name: "core_schema_probe", arguments: { mode } }))
  ).json();
  assert.equal(result.isError, mode === "tool_error");
  if (!result.isError)
    assert.equal(
      typeof result.structuredContent.value,
      mode === "invalid_result" ? "string" : "number",
    );
  if (mode === "mixed_types") assert.equal(result.content.length, 3);
}
const env = { STOP_TRIAL: crypto.randomUUID(), STOP_EXPIRES: Date.now() + 60000 };
env.STOP_STATE = namespace(StopTrial, env);
const init = await session.fetch(
  rpc("initialize", { protocolVersion: "2025-11-25" }, {}, "/cursor-stop/mcp"),
  env,
);
assert.ok(init.headers.get("mcp-session-id"));
const secrets = {
  FIXTURE_ACCESS: key,
  FIXTURE_SIGNING: "whsec_" + randomBytes(32).toString("base64"),
};
const target = { ...secrets };
target.TEST_STATE = namespace(Receiver, target);
const source = {
  ...secrets,
  RECEIVER: { fetch: (url, init) => receiver.fetch(new Request(url, init), target) },
};
source.TEST_STATE = namespace(Sender, source);
const ack = await sender.fetch(
  rpc(
    "events/subscribe",
    {
      name: "synthetic.webhook",
      arguments: {},
      delivery: {
        mode: "webhook",
        secret: secrets.FIXTURE_SIGNING,
        url: "https://events.example.invalid/callback",
      },
    },
    auth,
  ),
  source,
);
assert.ok((await ack.json()).result.id);
for (const path of ["/emit", "/terminate"]) {
  const receipt = await (
    await sender.fetch(new Request(base + path, { method: "POST", headers: auth }), source)
  ).json();
  assert.ok(receipt.delivered);
  if (path === "/emit") assert.ok(receipt.retried);
}
const counts = await (
  await receiver.fetch(new Request(base + "/observed", { headers: auth }), target)
).json();
assert.deepEqual(counts, { verification: 1, attempts: 2, events: 1, terminated: 1 });

const probe = {
  PROBE_EXPIRES_UTC: new Date(Date.now() + 60000).toISOString(),
  PROBE_HEADER_NAME: "X-Test-Probe",
  PROBE_SHA256: createHash("sha256").update(key).digest("hex"),
  MAPS: {
    fetch: async (_, opts) => {
      const { method } = JSON.parse(opts.body);
      return Response.json({
        result:
          method === "tools/list"
            ? { tools: [{ name: "resolve_names" }] }
            : {
                structuredContent: {
                  results: [{ entity: { place: "places/fixture" }, confidence: "HIGH" }],
                },
              },
      });
    },
  },
};
assert.equal(
  (await maps.fetch(new Request(base + "/control", { method: "POST" }), probe)).status,
  404,
);
const result = await (
  await maps.fetch(
    new Request(base + "/control", { method: "POST", headers: { "X-Test-Probe": key } }),
    probe,
  )
).json();
assert.equal(result.matchCount, 1);
assert.equal(result.firstPlaceIdPresent, true);
const card = await tasks.fetch(new Request(base + "/mcp/server-card"), {});
assert.equal(card.status, 200);
assert.equal(
  (
    await tasks.fetch(
      new Request(base + "/mcp/server-card", {
        headers: { "If-None-Match": card.headers.get("etag") },
      }),
      {},
    )
  ).status,
  304,
);
const pending = [];
for (const path of ["/mcp", "/viewer/mcp", "/fileparams/mcp"]) {
  const response = await lanes.fetch(
    rpc("tools/list", {}, {}, path),
    { COUNTERS: namespace(FileBoundaryCounter) },
    { waitUntil: (p) => pending.push(p) },
  );
  assert.ok((await response.json()).result.tools.length);
}
await Promise.all(pending);
for (const variant of ["url", "reference", "library", "classify", "read"]) {
  const { default: widget } = await import("./files/" + variant + ".mjs");
  const config = { FIXTURE_KEY: key, EXPIRES_MS: Date.now() + 60000 };
  assert.equal((await widget.fetch(rpc("tools/list", {}, auth), { FIXTURE_KEY: key })).status, 404);
  const r = await widget.fetch(rpc("tools/list", {}, auth), config);
  assert.ok((await r.json()).result.tools.length, variant);
}
for (const variant of ["atomic", "two-stage", "download", "widget"]) {
  const { default: disabled } = await import("./files/" + variant + ".mjs");
  assert.equal((await disabled.fetch(rpc("tools/list"), {})).status, 404);
}
console.log("Worker checks passed with in-memory bindings and synthetic data");
