// Run a local HTTP client probe against a Worker handler without deploying it.
import { namespace } from "./memory.mjs";
import { createServer } from "node:http";
import { Readable } from "node:stream";
import { randomBytes } from "node:crypto";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { spawn } from "node:child_process";
import { once } from "node:events";
import tasks, { SyntheticTasks as Tasks } from "./cards/worker.mjs";
import core, { CoreState } from "./core/stop.mjs";
import files, { SyntheticFileStage } from "./files/upload.mjs";
import observer, { SyntheticTasks, SyntheticProbeCounter } from "./cards/observer.mjs";

const testKey = randomBytes(24).toString("hex"),
  proxyKey = randomBytes(20).toString("hex"),
  observerKey = randomBytes(20).toString("hex");
const servers = [];
function local(port, worker, env, proxy = false) {
  const server = createServer(async (req, res) => {
    if (
      req.headers.host !== "127.0.0.1:" + port ||
      (req.headers.origin && !(port === 18865 && req.headers.origin === "https://example.com")) ||
      !req.url.startsWith("/") ||
      req.url.startsWith("//")
    )
      return res.writeHead(403).end();
    if (
      proxy &&
      (req.headers["cf-access-client-id"] !== "synthetic-test" ||
        req.headers["cf-access-client-secret"] !== proxyKey)
    )
      return res.writeHead(401).end();
    const controller = new AbortController();
    res.once("close", () => {
      if (!res.writableEnded) controller.abort();
    });
    try {
      const request = new Request("http://127.0.0.1:" + port + req.url, {
        method: req.method,
        headers: req.headers,
        body: ["HEAD", "GET"].includes(req.method) ? undefined : req,
        duplex: "half",
        signal: controller.signal,
      });
      const out = await worker.fetch(request, env, {
        waitUntil: (promise) =>
          promise.catch((e) => {
            throw e;
          }),
      });
      res.writeHead(out.status, Object.fromEntries(out.headers));
      res.flushHeaders();
      if (!out.body) return res.end();
      const body = Readable.fromWeb(out.body);
      res.once("close", () => body.destroy());
      body.on("error", () => res.destroy());
      body.pipe(res);
    } catch {
      if (!res.headersSent) res.writeHead(500);
      res.end();
    }
  });
  servers.push(server);
  server.listen(port, "127.0.0.1");
  return once(server, "listening");
}
const run = process.argv[2];
const dir = await mkdtemp(join(tmpdir(), "mcp-synthetic-"));
try {
  const routes = {
    schema: ["cards/schema.py", () => local(18865, tasks, { SYNTHETIC_TASKS: namespace(Tasks) })],
    stop: ["core/stop_probe.py", () => local(18861, core, { CORE_STATE: namespace(CoreState) })],
    upload: [
      "files/upload_probe.py",
      () => local(18862, files, { FILE_STAGE: namespace(SyntheticFileStage), TEST_KEY: testKey }),
    ],
    cards: [
      "cards/portal.py",
      async () => {
        const env = {
          SYNTHETIC_TASKS: namespace(SyntheticTasks),
          TASKS_COUNTER: namespace(SyntheticProbeCounter),
          OBSERVER_KEY: observerKey,
          EXPIRES_MS: Date.now() + 60000,
        };
        await local(18863, observer, env, true);
        await local(18864, observer, env);
      },
    ],
  };
  if (!Object.hasOwn(routes, run)) throw Error("Choose stop, upload, cards or schema");
  const [script, start] = routes[run];
  await start();
  const child = spawn("python3", ["-B", fileURLToPath(new URL(script, import.meta.url))], {
    cwd: run === "schema" ? process.cwd() : dir,
    stdio: "inherit",
    env: {
      PATH: process.env.PATH,
      SYNTHETIC_UPLOAD_KEY: testKey,
      SYNTHETIC_PROXY_KEY: proxyKey,
      SYNTHETIC_OBSERVER_KEY: observerKey,
      EXPIRES_MS: Date.now() + 60000,
    },
  });
  const [code] = await once(child, "exit");
  if (code !== 0) throw Error("Python probe failed");
} finally {
  for (const server of servers) {
    server.close();
    server.closeAllConnections();
  }
  await rm(dir, { recursive: true, force: true });
}
