import { setTimeout as wait } from "node:timers/promises";
const url = "http://127.0.0.1:46457/mcp",
  version = "2025-11-25",
  rel = "io.modelcontextprotocol/related-task";
let session;
async function send(x) {
  return await fetch(url, {
    method: "POST",
    headers: {
      "content-type": "application/json",
      accept: "application/json, text/event-stream",
      "mcp-protocol-version": version,
      ...(session ? { "mcp-session-id": session } : {}),
    },
    body: JSON.stringify({ jsonrpc: "2.0", ...x }),
    signal: AbortSignal.timeout(10000),
  });
}
let resp = await send({
  id: 1,
  method: "initialize",
  params: {
    protocolVersion: version,
    clientInfo: { name: "bounded-independent-synthetic", version: "0" },
    capabilities: { tasks: { list: {}, cancel: {} }, elicitation: { form: {} } },
  },
});
session = resp.headers.get("mcp-session-id");
if (resp.status !== 200 || !session) throw Error("no scoped session");
await send({ method: "notifications/initialized" });
resp = await send({
  id: 2,
  method: "tools/call",
  params: {
    name: "synthetic_legacy_task_form",
    arguments: { mode: "input" },
    task: { ttl: 90000 },
  },
});
const t = (await resp.json()).result.task.taskId;
await wait(750);
resp = await send({ id: 3, method: "tasks/get", params: { taskId: t } });
const before = (await resp.json()).result.status;
if (before !== "input_required") throw Error("not waiting");
resp = await send({ id: 4, method: "tasks/result", params: { taskId: t } });
const r = resp.body.getReader(),
  dec = new TextDecoder();
let buf = "",
  form = 0,
  marker = false;
while (true) {
  const rr = await r.read();
  if (rr.done) break;
  buf += dec.decode(rr.value, { stream: true });
  let i;
  while ((i = buf.indexOf("\n\n")) >= 0) {
    const frame = buf.slice(0, i);
    buf = buf.slice(i + 2);
    const line = frame.split("\n").find((x) => x.startsWith("data: "));
    if (!line) continue;
    const e = JSON.parse(line.slice(6));
    if (e.method === "elicitation/create") {
      if (++form !== 1 || e.params._meta[rel].taskId !== t) throw Error("wrong Form");
      const a = await send({
        id: e.id,
        result: { action: "accept", content: { choice: "BLUE" }, _meta: { [rel]: { taskId: t } } },
      });
      if (a.status !== 202) throw Error("reply not accepted");
    } else if (e.id === 4)
      marker =
        e.result?.content?.[0]?.text === "SYNTHETIC_LEGACY_FORM_BLUE" &&
        e.result?._meta?.[rel]?.taskId === t;
  }
}
const d = await fetch(url, {
  method: "DELETE",
  headers: { "mcp-session-id": session, "mcp-protocol-version": version },
});
if (form !== 1 || !marker || d.status !== 204) throw Error("control proof failed");
console.log(
  JSON.stringify({
    statusBefore: before,
    oneRelatedForm: form === 1,
    sameTaskFixedMarker: marker,
    sessionClosed: d.status,
  }),
);
