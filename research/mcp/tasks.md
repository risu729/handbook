# Two ways to finish an MCP task

On 2026-12-19 JST, Inspector Web 2.19.0 in Chrome connected directly to two synthetic loopback servers over Streamable HTTP. The user interface exposed different controls depending on the version.

| Stage | [2025-11-25 fixture](fixtures/tasks/legacy.mjs) | [2026-07-28 fixture](fixtures/tasks/native.mjs) |
| --- | --- | --- |
| Start | Enable **Run as task**. The call includes `params.task`. | Execute the tool normally. The server returns a task. |
| Finish | Poll `tasks/get`, then use `tasks/result` for the output. | The final `tasks/get` contains the output. |
| Input | Outside the completion and cancellation trial. | A form moved the task to input required. `tasks/update` carried the answer. Polling returned the same task with its result. |
| Cancel | A second task received `tasks/cancel`. | A second task received `tasks/cancel`. |

For each cancellation the server changed state and the UI displayed cancellation. Neither UI sent an independent follow-up poll in these trials.

Run `node research/mcp/fixtures/tasks/test.mjs` from the handbook root. The [local test](fixtures/tasks/test.mjs) uses ephemeral ports and checks both result paths, input resumption and cancellation. It tests the servers without driving Inspector. See [Inspector's test servers](https://github.com/modelcontextprotocol/inspector/blob/main/docs/test-servers.md) and the [legacy specification](https://modelcontextprotocol.io/specification/2025-11-25/basic/utilities/tasks).

## Direct controls before a UI test

Tests on December 17–18 JST used the 2026-07-28 extension. The modern request included the task capability in per-request metadata. For tool creation, `Mcp-Name` identified the tool. On subsequent requests it identified the task. The fixture rejected a mismatch with `-32020`.

| Test | Result |
| --- | --- |
| Optional task, capability absent | The same tool could return an immediate synchronous marker. |
| Task required, capability absent | `-32021`. Omitting the capability on a subsequent request also failed. |
| Normal run | Poll at the returned interval. The completed `tasks/get` response included the result. A repeated read returned the same value. Legacy `tasks/result` and `tasks/list` returned `-32601`. |
| Input required | Without form support the request failed with `-32021`. With it, the task presented a fixed input. An unrelated key had no effect. An invalid value returned `-32602`. Answering BLUE and resending GREEN for the same key preserved BLUE. |
| Cancellation and expiry | The test worker honored a cancellation. After a short test TTL expired, get, update and cancel all returned `-32602`. Check actual task state before assuming work stopped. |

### Inspector and product clients

Inspector 2.19.0's direct CLI run observed two working polls and one completed poll. In a separate `mcpdo` session a terminal elicitation was answered with `elicitation/respond`. This led to one `tasks/update` and a final poll carrying the chosen color. Cancelling a separate task and reading it back confirmed cancellation. These are CLI results, independent of the later Web tests.

- **Cursor Cloud** reached the dedicated tool but returned only the synchronous control. The product exposed no task listing action in that trial.
- **Claude Code Cloud** returned a synchronous marker in normal mode and a missing-capability message in task-only mode. No native task ID appeared. A background operation in the host does not establish MCP polling.
- **Codex App Server 0.178.0** first failed connection to a modern-only endpoint with `-32022`. A compatible loopback server then completed a synchronous call and rejected a required task with `-32021`. No task RPCs reached that server.
- **Portal** trials with service authentication and user OAuth both worked for an ordinary tool. In the observer test, three calls reached the server without task capability, including one where it was explicitly supplied downstream. A forced task failed with `-32021`. Diagnostic attempts to get, update and cancel failed with HTTP 404 and `-32601` before reaching the upstream. Recheck capability forwarding before interpreting a host-side workaround as extension support.

## Legacy form responses were a separate failure

Inspector Web 2.19.0, Chrome, December 19. The basic legacy task passed with five working polls, one completed poll and one separate result fetch. Cancellation used a separate task. The more demanding test needed an answer before completion.

1. The first fixture supplied the question through a pending result stream. Inspector showed **Input required**. One working and 77 input-required polls, two lists and zero result calls reached the server. Refresh did not open a form. The question never reached that user interface.
2. A new fixture delivered `elicitation/create` on an open GET SSE stream for the same session, with a related task ID. Inspector showed a form. Choosing BLUE and submitting returned one successful response to the correct JSON-RPC request. The task correlation check still failed.
3. A repeat distinguished a wrong ID from a missing field. The response had no `result._meta`, no related-task key and no corresponding key at the envelope level. A strict server requiring the task binding rejected the result. The sidebar showed completion but the original tool reported failure. The trace did not locate which client layer omitted the field.

The modern Web trial used a different mechanism. A normal call created a task, three working polls preceded completion, and a form run progressed through `tasks/update` on the same ID. Do not infer modern failure from the legacy response or claim a legacy capability from modern success.

## Can the client find a server from an origin?

Start with only an HTTPS origin. The synthetic origin's root intentionally returned 404. Follow `/.well-known/ai-catalog.json` to `/mcp/server-card`, then use the endpoint described by that document. The direct test checked the generated schema from the pinned draft after the declared schema URL returned 404. Both documents supported OPTIONS with 204 and conditional retrieval with 304. The older `/.well-known/mcp/server-card` path returned 404. Runtime task capability came from `server/discover`.

| Path | Result |
| --- | --- |
| Direct HTTP client following the catalog | Reached the card. |
| Inspector CLI and Web, Codex App Server | No automatic catalog-to-card sequence observed from the origin. Inspector Web's manual URL setup returned 404. Its registry import is a different entry point. |
| Claude Code Cloud and Cursor Cloud custom connector setup | Origin-only registration failed even though the exact MCP endpoint supported a control tool. |
| Isolated portal | No publication of the two server documents. The protected resource metadata could still return 200. |

Retest when a product adds an explicit card discovery entry point. Record the two GETs, the chosen endpoint and a successful tool call. A registry import, OAuth metadata lookup and client configuration list each answer a different question.

[Direct controls](https://github.com/risu729/techo/blob/373bb45/ref/research/mcp-tasks-server-cards-2026-12-17.md) · [Portal observation](https://github.com/risu729/techo/blob/373bb45/ref/research/mcp-tasks-server-cards-portal-2026-12-17.md) · [Legacy correlation follow-up](https://github.com/risu729/techo/blob/373bb45/ref/research/mcp-inspector-web-legacy-get-binding-2026-12-19.md)
