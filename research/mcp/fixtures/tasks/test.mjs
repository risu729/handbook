import assert from "node:assert/strict";
import { once } from "node:events";
import { setTimeout as wait } from "node:timers/promises";
import legacy from "./legacy.mjs";
import native from "./native.mjs";

async function check(server, modern) {
  const version = modern ? "2026-07-28" : "2025-11-25";
  const name = modern ? "synthetic_web_task" : "synthetic_legacy_task";
  server.listen(0, "127.0.0.1");
  await once(server, "listening");
  let session;
  async function call(method, params = {}) {
    const headers = {
      "Content-Type": "application/json",
      "Mcp-Protocol-Version": version,
      "Mcp-Method": method,
    };
    if (session) headers["Mcp-Session-Id"] = session;
    if (params.name || params.taskId) headers["Mcp-Name"] = params.name || params.taskId;
    if (modern)
      params._meta = {
        "io.modelcontextprotocol/clientCapabilities": {
          extensions: { "io.modelcontextprotocol/tasks": {} },
          elicitation: { form: {} },
        },
      };
    const r = await fetch("http://127.0.0.1:" + server.address().port + "/mcp", {
      method: "POST",
      headers,
      body: JSON.stringify({ id: 1, jsonrpc: "2.0", method, params }),
    });
    session = r.headers.get("mcp-session-id") || session;
    const body = await r.json();
    assert.ok(body.result, JSON.stringify(body.error));
    return body.result;
  }
  try {
    if (modern) await call("server/discover");
    else await call("initialize", { protocolVersion: version, capabilities: { tasks: {} } });
    async function start(mode) {
      const r = await call("tools/call", {
        name,
        arguments: { mode },
        ...(modern ? {} : { task: { ttl: 90000 } }),
      });
      const task = modern ? r : r.task;
      assert.equal(task.status, "working");
      return { taskId: task.taskId };
    }
    const done = await start("done");
    const cancel = await start("cancel");
    await call("tasks/cancel", cancel);
    assert.equal((await call("tasks/get", cancel)).status, "cancelled");
    if (modern) {
      const input = await start("input");
      await wait(700);
      assert.equal((await call("tasks/get", input)).status, "input_required");
      await call("tasks/update", {
        ...input,
        inputResponses: { fixed: { action: "accept", content: { choice: "BLUE" } } },
      });
      await wait(700);
      assert.equal(
        (await call("tasks/get", input)).result.content[0].text,
        "SYNTHETIC_WEB_TASK_BLUE",
      );
    }
    await wait(modern ? 650 : 3200);
    const final = await call("tasks/get", done);
    assert.equal(final.status, "completed");
    if (!modern) assert.equal(final.result, undefined);
    const result = modern ? final.result : await call("tasks/result", done);
    assert.match(result.content[0].text, /WEB_(TASK_)?DONE$/);
  } finally {
    server.close();
  }
}
await Promise.all([check(legacy, false), check(native, true)]);
