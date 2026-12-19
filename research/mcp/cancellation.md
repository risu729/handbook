# Does Stop reach the server?

Measure what stops. A disappearing UI, a closed stream, a deleted session, an explicit cancellation and a job that has stopped making progress are five different observations.

## Controlled experiment, December 17, 2026 JST

The [stop probe](fixtures/core/stop_probe.py) waits for a `notifications/progress` message at tick zero before interrupting the operation. That gives a positive control for active work.

Use one disposable synthetic operation per run. Advance a counter for 16 ticks. Record receipt of a matching cancellation, stream closure, session deletion and the last tick independently. Keep the status endpoint separate from the connection under test. Wait beyond the normal completion time before classifying the result.

| Transport and signal | Independent readback |
| --- | --- |
| 2026-07-28 Streamable HTTP, leave the direct response open | Finished 16/16. |
| Same, close the response SSE after two ticks | Stopped at 2/16 via stream cancellation. No separate JSON cancellation. |
| Same version through service-authenticated Cloudflare MCP Portal, connection open | HTTP 200, 16/16 upstream. |
| Same portal, close downstream TLS after one upstream tick | Upstream recorded stream cancellation after roughly 100–200 ms. Still 1/16 after the deadline. |
| 2025-11-25 direct HTTP, POST `notifications/cancelled` with matching request ID | HTTP 202, stopped at 2/16, no final response. |
| Same legacy server, close SSE only | Finished 16/16. |
| Local stdio on each version, explicit cancellation | Matching ID stopped at 2/8. The control with a different ID left the work running. |

This is evidence about these implementations. In particular, a server may independently choose to stop work on session deletion. Do not rely on that choice without testing it.

## Does the product expose progress?

The core server sent two progress messages when the request contained a progress token. With a direct HTTP observer they arrived about 20 and 369 ms into the call. The final marker arrived near 1,068 ms. Without a token only the final response arrived. Through the service and user OAuth portals, downstream received only final JSON with or without the token. The stream closure result above does not imply intermediate messages reached the UI.

The December 18 trials below used synthetic operations and official clients.

| Client | What crossed the wire | What the user or caller received |
| --- | --- | --- |
| Inspector 2.19.0 CLI, WSL | Token and SSE updates numbered 0–12 | Final result only. Terminal UI showed a calling state. |
| Inspector Web 2.19.0, desktop Chrome | Both protocol versions supplied a token | The actual tool showed 1/45 (2%) before cancellation. |
| Codex CLI 0.178.0 App Server, WSL, stdio | With and without caller metadata the product supplied a new numeric token. The server sent two matching updates each time. | Zero progress notifications to the App Server caller, final result present. No model turn was exercised. |
| Cursor Cloud on Ubuntu | Direct HTTP controls with and without a token differed. The first product trace did not establish token delivery. A later dedicated stop test recorded no token. | Expanded ordinary tool history showed the final marker only. |
| Dot child | Direct suite, portal suite and portal core all returned final markers. | Suite text and structured status agreed. Core returned text only. No independent proof of a displayed incremental notification. |

A missing `ttlMs` or `cacheScope` on the modern tool list caused Inspector Web to reject the first fixture. Fixing the fixture and retrying made the tool available. An unsuccessful list operation cannot tell us whether cancellation works.

## Stop controls in actual clients

| Action | Server result |
| --- | --- |
| Inspector one-shot CLI, Ctrl-C after updates 0–2 | Work halted at 4/12. |
| Inspector daemon mode, Ctrl-C on the foreground `mcpdo` client | The daemon continued to 12/12. |
| Inspector terminal UI, Esc | 12/12. |
| Inspector Web, 2025-11-25, cancel from Tools | One matching explicit notification, stopped at 2/45. |
| Inspector Web, 2026-07-28, cancel from Tools | No explicit notification. Closing the request stream stopped work at 1/45. |
| Cursor Cloud, 2025-11-25, Stop while running | Stream closed and the session received DELETE. No matching notification. Completed 16/16. |

The first Cursor fixture expected a UUID and rejected the operation before it began. The next one accepted the client's native numeric request ID. A local positive control stopped at two ticks when given the matching ID. A negative control ignored a different ID. In the actual product trial, the independent observer saw active work before Stop and confirmed the final count again afterward. The observed behavior applies to that legacy implementation. Test modern HTTP, an intermediary and [task cancellation](tasks.md) independently.

For new clients, keep the progress token separate from the request ID. Show the intermediate value in the UI, then record the transport signal and the upstream result. If the UI can disconnect while the job continues, expose status and make retries idempotent before using an operation with side effects.

[Fixture guide](fixtures/README.md) · [Controlled transport results](https://github.com/risu729/techo/blob/373bb45/ref/research/mcp-core-stop-live-changes-2026-12-17.md) · [Cursor trial](https://github.com/risu729/techo/blob/373bb45/ref/research/mcp-cursor-cloud-progress-stop-2026-12-18.md)
