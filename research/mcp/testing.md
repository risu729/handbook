# Testing MCP features locally

Run these from the repository root. Tested 2026-12-20 JST with Node.js 26.15.1 on Windows x64 and Python 3.14.4 on Ubuntu under WSL. These four local tests use standard libraries and synthetic data. They require no accounts or deployed Workers.

```sh
python3 -B research/mcp/fixtures/completion/test.py
node research/mcp/fixtures/tasks/test.mjs
node research/mcp/fixtures/files/test.mjs
node research/mcp/fixtures/skills/test.mjs
```

| Test | Positive control | Negative control |
| --- | --- | --- |
| [Completion](fixtures/completion/fixture.py) | A loopback server serves two prompt pages, `c` → `ci` and `b` → `blue`. | Unknown cursor fails. An unmatched prefix returns no candidates. |
| [Tasks](tasks.md) | Read results on both versions and resume a pending form. | Cancel another task and poll to confirm cancellation. |
| [Files](fixtures/files/fixture.mjs) | A loopback server and mock hosts exercise a picker, upload, download acknowledgement and a 26-byte viewer read. | Wrong bytes, unrelated handles and duplicate clicks must not trigger the intended operation. |
| [Skills](fixtures/skills/worker.mjs) | An in-memory Worker returns a manifest and two digest-checked resources. An independent tool call reads each file. | Unknown skills and unrelated filenames fail. Resource reads leave tool counters untouched. |

For a product trial, start with an ordinary tool call and record the negotiated version. Repeat directly and through the intermediary with equivalent data. Use the identifiers returned by each route. Record what the client displays, what reaches the server and what returns to the original call.

A download acknowledgement proves a host accepted a request. Compare the saved bytes separately. A temporary URL proves only that a reference exists. Keep URLs and raw traffic out of the report.

These small fixtures implement selected interactions. They do not certify protocol conformance. See [observed results](compatibility.md).

## Build a comparison that can locate a failure

The December 2026 suite used a fixed synthetic service on two routes. The direct route established what the server could do. The second added a dedicated portal with only the selected synthetic servers. Code Mode was disabled on the portal. The upstream's calculator accepted only an addition of two integers in the range 0–99. An arbitrary return expression was rejected. A successful sum of 19 and 23 tested a normal tool invocation. It did not test general code execution.

Record a distinct row for each combination of product, mode, route, negotiated version and action. A browser app and a scheduled task can share an account while exposing different operations.

| Field | What to record |
| --- | --- |
| Environment | Date and timezone, OS, client build when available, model mode, direct or relayed endpoint type, authentication method. Omit identity. |
| Baseline | A known tool on this connection and a harmless marker. If it fails, diagnose registration or access before testing optional features. |
| Hop | Client-to-portal and portal-to-server version and capability observations, each labelled with its measurement point. |
| Request | Method, header and body agreement, presence of the relevant capability, count of actual requests. Exclude state, credentials and signed links. |
| Product | Actual selector, card, button, response or schedule history. Distinguish display, submission and resumption. |
| Server | Delivery count before and after, accepted choices, terminal status, byte count or boolean digest match. |
| Repeat | Hold the input constant, vary one condition, include a negative control and identify the next condition that would justify another trial. |

### Protocol controls

- In the 2026-07-28 control, compare `MCP-Protocol-Version` and `Mcp-Method` with request metadata and method. Supply the relevant `Mcp-Name` such as the exact returned URI, tool name or task ID. Test a mismatch only on a disposable fixture.
- Make the tested client capabilities explicit. Include form and URL separately. Vary the extension being tested. Compare the upstream observation against the request before attributing a failure to a host.
- Accept JSON and an event stream on the relevant requests. Collect intermediate updates and the final result independently. The absence of progress from final JSON is ambiguous.
- For legacy controls verify initialization and session handling. A successful handshake on one version does not guarantee that later operations use it.
- Exercise known-good, missing-field, invalid-field, application-error and server-result mismatch cases. Record HTTP and JSON-RPC separately. An HTTP 200 alone is insufficient.
- In the Inspector trials, missing `resultType` or missing list cache fields caused fixture rejection. Correct malformed fixtures and repeat the baseline before recording a client limitation.

### Interpret the result

**Passed** means the target interaction reached its stated end condition. **Failed** means a valid attempt reached the tested step and produced the wrong result. **Blocked** means a prerequisite such as registration, consent or a usable dispatcher prevented the attempt. **Untested** means there was no trial. **Outside scope** identifies a deliberately excluded path. A partial result should name the last successful step.

For example, an HTTP observer reading an app resource is a transport pass. It leaves product rendering untested. An agent returning the expected marker through a fallback passes the practical task. It leaves native dispatch unproven. A quota or expired authorization blocks a run and says nothing about the feature.

### Evidence and cleanup

Capture a synthetic result region when visual state matters. Exclude sidebars, account names and authorization URLs. If the result was seen live but no screenshot was retained, record that limitation. After a rerun retain the date and provenance of the new result separately. A later positive result may close a question without invalidating an earlier failed trial.

Use narrowly scoped temporary test assets. Record the original selections and restore only what the trial changed. Verify that subscriptions stop, late deliveries are refused and temporary listeners exit. Avoid recording raw request bodies. A test that requires a new permission or external registration should be evaluated separately from these local checks.

[Fixture inventory](fixtures/README.md) · [Original test plan](https://github.com/risu729/techo/blob/373bb45/ref/research/mcp-portal-compatibility-test-plan.md) · [Protocol controls](core.md)
