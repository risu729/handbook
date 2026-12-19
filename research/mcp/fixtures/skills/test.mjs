import worker from "./worker.mjs";
import assert from "node:assert/strict";
import { randomBytes, createHash } from "node:crypto";
const token = () => randomBytes(8).toString("hex");
const hits = [];
const env = { MARKER: token() + "." + token(), observe: (k) => hits.push(k) };
async function call(method, params = {}) {
  const r = await worker.fetch(
    new Request("https://example.invalid/mcp", {
      method: "POST",
      headers: { "Mcp-Protocol-Version": "2026-07-28" },
      body: JSON.stringify({ jsonrpc: "2.0", id: 1, method, params }),
    }),
    env,
  );
  assert.equal(r.status, 200);
  return r.json();
}
const discover = await call("server/discover");
assert.ok(discover.result.capabilities.extensions["io.modelcontextprotocol/skills"]);
const [skill] = (await call("skills/list")).result.skills;
assert.deepEqual((await call("skills/get", { uri: skill.uri })).result.skill, skill);
assert.equal(skill.resources.length, 2);
for (const { uri, digest, size } of skill.resources) {
  const [{ text }] = (await call("resources/read", { uri })).result.contents;
  assert.equal(Buffer.byteLength(text), size);
  assert.equal("sha256:" + createHash("sha256").update(text).digest("hex"), digest);
}
assert.equal((await call("skills/get", { uri: "skill://unknown" })).error.code, -32602);
assert.ok(!hits.some((k) => k.startsWith("tools/")));
hits.length = 0;
const read = (file) =>
  call("tools/call", { name: "read_synthetic_skill_file", arguments: { file } });
assert.match((await read("SKILL.md")).result.content[0].text, /references\/check.txt/);
assert.equal((await read("references/check.txt")).result.content[0].text.trim(), env.MARKER);
assert.equal((await read("other")).error.code, -32602);
assert.deepEqual(hits, ["tools/skill", "tools/reference"]);
console.log("Resource digests and independent tool fallback passed");
