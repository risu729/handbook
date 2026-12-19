import assert from "node:assert/strict";
import vm from "node:vm";
import { createHash } from "node:crypto";
import { once } from "node:events";
import { TOY, NAME, OUT, SHA, SIZE, js, html, listen } from "./fixture.mjs";
assert.equal(SIZE, 26);
const srv = listen();
await once(srv, "listening");
try {
  const base = "http://127.0.0.1:" + srv.address().port;
  assert.equal(srv.address().address, "127.0.0.1");
  const rpc = async (lane, method, params = {}, version = "2026-07-28", headers = {}) => {
    const r = await fetch(base + "/" + lane + "/mcp", {
      method: "POST",
      headers: { "Content-Type": "application/json", "MCP-Protocol-Version": version, ...headers },
      body: JSON.stringify({ jsonrpc: "2.0", id: 1, method, params }),
    });
    return { status: r.status, data: await r.text().then((t) => (t ? JSON.parse(t) : null)) };
  };
  for (const [lane, name] of Object.entries({
    widget: "synthetic_vendor_widget",
    standard: "synthetic_standard_download",
    viewer: "synthetic_desktop_viewer",
  })) {
    assert.equal(
      (await rpc(lane, "initialize", {}, "2025-11-25")).data.result.protocolVersion,
      "2025-11-25",
    );
    assert.deepEqual((await rpc(lane, "server/discover")).data.result.supportedVersions, [
      "2026-07-28",
      "2025-11-25",
    ]);
    const tool = (await rpc(lane, "tools/list")).data.result.tools[0];
    assert.equal(tool.name, name);
    assert.equal(Boolean(tool._meta["openai/ui"]), lane === "viewer");
    if (lane === "viewer")
      assert.deepEqual(tool._meta["openai/ui"].entrypoints, [
        { type: "file", extensions: [".mcpfiletest"] },
      ]);
    const r = await rpc(lane, "resources/read", { uri: tool._meta.ui.resourceUri });
    assert.equal(r.data.result.contents[0].text, html(lane));
    const hash = createHash("sha256").update(js(lane)).digest("base64");
    assert.ok(r.data.result.contents[0].text.includes("script-src 'sha256-" + hash + "'"));
    assert.equal(
      (await rpc(lane, "resources/read", { uri: "host-resource://fixed-local-test" })).status,
      400,
    );
    assert.equal(
      (
        await rpc(lane, "tools/call", {
          name,
          arguments:
            lane === "viewer"
              ? { file: { name: NAME, resourceUri: "host-resource://opaque-fixed" } }
              : { sample: "SAFE_TOY" },
        })
      ).status,
      200,
    );
    assert.equal(
      (await rpc(lane, "tools/call", { name, arguments: { sample: "NOT_TOY" } })).status,
      400,
    );
  }
  assert.equal(
    (await rpc("widget", "tools/list", {}, "2026-07-28", { Origin: "https://irrelevant.invalid" }))
      .status,
    403,
  );
  assert.equal((await fetch(base + "/external")).status, 404);
  const c = await fetch(base + "/counts").then((r) => r.json());
  assert.ok(c["viewer:tools/call"] === 2 && !JSON.stringify(c).includes("opaque-fixed"));
} finally {
  srv.close();
  await once(srv, "close");
}
const tick = () => new Promise((r) => setImmediate(r));
function host(
  lane,
  {
    picker = [{ fileName: NAME, mimeType: "text/plain", fileId: "private-test-ref" }],
    uploadBytes = TOY,
    allowDownload = true,
  } = {},
) {
  const uiIds = {
    widget: [
      "select",
      "selectReceipt",
      "upload",
      "uploadReceipt",
      "toy",
      "downloadUrl",
      "downloadUrlReceipt",
    ],
    standard: ["standard", "standardReceipt"],
    viewer: ["viewer"],
  };
  const calls = [],
    items = Object.fromEntries(
      ["bridge", ...uiIds[lane]].map((id) => [
        id,
        {
          textContent: "",
          events: {},
          addEventListener(ev, cb) {
            this.events[ev] = cb;
          },
        },
      ]),
    );
  let on;
  if (lane === "widget") items.toy.files = [new File([uploadBytes], NAME, { type: "text/plain" })];
  const p = {
    postMessage(m) {
      calls.push([m.method, m.params]);
      const result =
        m.method === "ui/initialize"
          ? {
              protocolVersion: "2026-01-26",
              hostCapabilities: {
                ...(allowDownload ? { downloadFile: {} } : {}),
                experimental: { "openai/resource": {} },
              },
            }
          : m.method === "resources/read"
            ? { contents: [{ text: TOY }] }
            : {};
      if (m.id)
        queueMicrotask(() =>
          on({
            source: p,
            origin: "https://synthetic.invalid",
            data: { jsonrpc: "2.0", id: m.id, result },
          }),
        );
    },
  };
  const w = {
    parent: p,
    addEventListener(_, cb) {
      on = cb;
    },
    openai: {
      selectFiles: async () => {
        calls.push(["selectFiles"]);
        return picker;
      },
      uploadFile: async (f, opt) => {
        assert.equal(await f.text(), TOY);
        assert.equal(opt.library, false);
        calls.push(["uploadFile"]);
        return { fileId: "private-upload-ref" };
      },
      getFileDownloadUrl: async ({ fileId }) => {
        assert.ok(["private-test-ref", "private-upload-ref"].includes(fileId));
        calls.push(["getFileDownloadUrl"]);
        return { downloadUrl: "https://synthetic.invalid/opaque-do-not-log" };
      },
    },
  };
  vm.runInNewContext(js(lane), {
    window: w,
    document: { getElementById: (id) => items[id] },
    TextEncoder,
    File,
    URL,
    setTimeout,
    clearTimeout,
  });
  return {
    calls,
    items,
    click: async (id, trusted = true) => {
      items[id].events.click({ isTrusted: trusted });
      await tick();
    },
    read: (id) => JSON.parse(items[id].textContent),
    input: async (f) => {
      on({
        source: p,
        origin: "https://synthetic.invalid",
        data: {
          jsonrpc: "2.0",
          method: "ui/notifications/tool-input",
          params: { arguments: { file: f } },
        },
      });
      await tick();
    },
  };
}
const w = host("widget");
await tick();
assert.equal(w.read("bridge").ready, true);
await w.click("select", false);
assert.equal(w.calls.filter((c) => c[0] === "selectFiles").length, 0);
await w.click("select");
await w.click("select");
assert.equal(w.read("selectReceipt").state, "FIXED_TOY_SELECTED");
assert.equal(w.calls.filter((c) => c[0] === "selectFiles").length, 1);
await w.click("downloadUrl");
assert.deepEqual(w.read("downloadUrlReceipt"), {
  state: "TEMPORARY_HTTPS_REFERENCE",
  from: "PICKER",
  fetched: false,
});
assert.ok(!w.items.downloadUrlReceipt.textContent.includes("opaque"));
await w.click("upload");
assert.equal(w.read("uploadReceipt").state, "FIXED_TOY_UPLOADED");
const wu = host("widget");
await tick();
await wu.click("upload");
await wu.click("downloadUrl");
assert.equal(wu.read("downloadUrlReceipt").from, "UPLOAD");
const wn = host("widget", {
  picker: [{ fileName: "not-a-toy.txt", mimeType: "text/plain", fileId: "unrelated" }],
  uploadBytes: "X" + TOY.slice(1),
});
await tick();
await wn.click("select");
await wn.click("upload");
await wn.click("downloadUrl");
assert.equal(wn.read("selectReceipt").state, "NOT_FIXED_TOY");
assert.equal(wn.read("uploadReceipt").state, "NOT_FIXED_TOY");
assert.equal(wn.read("downloadUrlReceipt").state, "NO_VERIFIED_TOY_REFERENCE");
assert.ok(!wn.calls.some((x) => ["getFileDownloadUrl", "uploadFile"].includes(x[0])));
const s = host("standard");
await tick();
await s.click("standard");
await s.click("standard");
assert.equal(s.read("standardReceipt").state, "HOST_ACK_ONLY");
const requested = s.calls.filter((x) => x[0] === "ui/download-file");
assert.equal(requested.length, 1);
assert.equal(requested[0][1].contents[0].resource.text, TOY);
const sd = host("standard", { allowDownload: false });
await tick();
await sd.click("standard");
assert.equal(sd.read("standardReceipt").state, "NOT_ADVERTISED");
assert.ok(!sd.calls.some((x) => x[0] === "ui/download-file"));
const v = host("viewer");
await tick();
await v.input({ name: NAME, resourceUri: "host-resource://mock-handle" });
assert.deepEqual(v.read("viewer"), { state: "FIXED_BYTES_MATCH", bytesMatched: 26 });
assert.equal(v.calls.filter((x) => x[0] === "resources/read").length, 1);
assert.ok(!v.items.viewer.textContent.includes("mock-handle"));
const vn = host("viewer");
await tick();
await vn.input({ name: "different.mcpfiletest", resourceUri: "host-resource://do-not-read" });
assert.ok(!vn.calls.some((x) => x[0] === "resources/read"));
console.log(
  JSON.stringify({
    scope: "LOCAL_TRANSPORT_AND_MOCK_ONLY",
    lanes: 3,
    bytes: SIZE,
    sha256: SHA,
    positive: "select/upload/url both refs/standard ACK/viewer read",
    negative: "wrong branch/file/bytes/resource/Origin or untrusted/duplicate click denied",
    externalNetworkRequests: 0,
    listenerClosed: true,
  }),
);
