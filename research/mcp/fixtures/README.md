# Synthetic MCP fixtures

Use these to distinguish an unsupported request, a protocol failure and a UI that never initiated the request. The original experiments ran on 2026-12-17 through 2026-12-19 JST. See the [MCP research index](../) for client observations. The [source archive](https://github.com/risu729/techo/tree/373bb45/ref/research/mcp-evidence) requires access. These copies replace deployment addresses, counters, bindings and sample data where necessary.

## Run the local controls

Run from this directory with Node 26, Python 3.14 and curl. The HTTP drivers use loopback. Use a dedicated development environment with the referenced ports free. Keep Python assertions enabled. The stop driver needs Python requests. The schema check below also needs jsonschema. The other commands in this block need only standard libraries and curl.

```sh
node test-workers.mjs
node skills/test.mjs
node files/test.mjs
node tasks/test.mjs
python3 -B completion/test.py
python3 -B test-loopback.py
python3 -B core/stdio.py
python3 -B drafts/annotations.py
python3 -B approval/probe.py
node workers.mjs upload
node workers.mjs stop
node workers.mjs cards
```

The [loopback runner](test-loopback.py) starts eleven servers in scratch directories and checks discovery on each route, then runs the legacy Form control. The [Worker driver](workers.mjs) binds 127.0.0.1 ports 18861–18865 as needed and generates throwaway test keys. The [binding adapter](memory.mjs) serializes operations in memory. It has no durable storage, rollback, alarm scheduler, provider authentication or external proxy. The [in-process checks](test-workers.mjs) cover schema mismatches, a session handshake, signed event redelivery, a mocked Maps call, Card caching, file tool listings and closed access gates.

In the 2026-12-20 JST rerun on Windows x64 and Ubuntu under WSL, Node 26.15.1 and Python 3.14.4 passed the checks above. The optional schema, Node client and Go controls below also passed. These results apply to the local handlers. No cloud service was deployed or tested. Historical protocol names and shapes are intentional, including draft methods.

## Core and discovery

| Source | How to interpret it |
| --- | --- |
| [Schema Worker](core/schema.mjs) | Call `core_schema_probe` with `valid`, `invalid_result`, `tool_error` or `mixed_types`. The deliberate mismatch emits a string instead of an integer. A tool error returns a normal JSON-RPC result. Mixed output includes linked and embedded resources. |
| [Stateful Worker](core/stop.mjs) and [HTTP client](core/stop_probe.py) | `node workers.mjs stop` changes a synthetic revision, verifies notification filters and measures cancellation. In the rerun the modern request stopped when the stream closed. A legacy disconnect ran to 16 ticks. An explicit legacy cancellation stopped early. |
| [Session Worker](core/session.mjs) | For a 2025-11-25 session use a random UUID in `STOP_TRIAL`, a future epoch in milliseconds in `STOP_EXPIRES` and a `STOP_STATE` binding to `StopTrial`. Separate a stream closing, a session DELETE and a matching cancellation. Only session setup is checked locally. |
| [stdio control](core/stdio.py) | Starts its own child process. A matching notification stopped one run on each protocol version. An unrelated request finished and no final response appeared for the cancelled ID. |
| [Inspector server](core/inspector.py) and [rich output patch](core/rich.diff) | Run `python3 core/inspector.py PORT_FILE` with a fresh path. Connect to `/mcp` on the written port. Compare pagination, revision, progress, stop and resource behavior. In a scratch copy of `core/` run `patch -p0 < rich.diff` before restarting to add image, link, annotation and embedded-resource controls. Patch applicability was verified. |
| [Catalog change](core/catalog.py) | Give it a fresh port file. POST a JSON object with `signal` set to `correct`, `wrong` or `silent` to `/__toy_switch` during a subscription. Compare the next tool list with the notice actually received. Restart for each control. |
| [Progress](core/progress.py) | Port 13504, `/mcp/modern` and `/mcp/legacy`. Compare progress token presence, stream close and explicit cancellation at `/status`. |
| [Completion server](completion/fixture.py) and [test](completion/test.py) | Loopback prompt pagination, invalid cursors, prompt arguments and resource template candidates. The test checks positive and empty results. |

## Tasks, Cards and approval

| Source | Scope |
| --- | --- |
| [Legacy](tasks/legacy.mjs), [modern](tasks/native.mjs), [test](tasks/test.mjs) | In these fixtures the old client polls and fetches a separate result. The modern client sees the result in the final poll. Test input and cancellation with distinct task IDs. |
| [POST stream](tasks/form.mjs) and [wire control](tasks/form-control.mjs) | Port 46457. A fixed BLUE answer resumes the related task. One matching form arrived and the session closed with HTTP 204. |
| [GET stream](tasks/get-form.mjs) and [binding witness](tasks/binding.mjs) | Ports 46467 and 46477. Compare server-initiated questions delivered on GET with the POST stream. Record the presence and match of related-task metadata independently. Neither browser trial was repeated here. |
| [Card discovery](cards/inspector.py) | Port 43853. Compare the well-known catalog entry, Card and ordinary tool result from the explicit endpoint. |
| [Worker](cards/worker.mjs) and [schema assertions](cards/schema.py) | Validate public catalog and Card media types, ETags, CORS, discovery, per-request capabilities, duplicate inputs, TTL and the distinction between a failed task and a completed tool error. |
| [Observer](cards/observer.mjs) and [proxy probe](cards/portal.py) | `node workers.mjs cards` checks the synthetic authenticated path against direct counters. The loopback proxy preserves capabilities. A real portal can transform the catalog, methods or request metadata. A counter delta alone cannot prove a user saw a task. |
| [Approval host](approval/approval_host.py) and [driver](approval/probe.py) | Separate local model and reviewer ports. The driver verified expiry, denial, duplicate and competing decisions, owner binding, changed arguments and policy rejection. In the race one request succeeded and one returned 409. The fake operation ran once. Use the driver for unattended tests. Interactive `--serve` writes temporary access material to an exclusive file. Keep it outside the repository and remove it after interruption. |

For the schema control, place the pinned [Tasks schema](https://raw.githubusercontent.com/modelcontextprotocol/ext-tasks/09781e83a0ff0367b7df591ceb21ad9562d0e229/schema/2026-07-28/schema.json) and [Card schema](https://raw.githubusercontent.com/modelcontextprotocol/ext-server-card/28db12c9b4a379489d46e49bf1bd4a991f05c9b7/schema.json) in a scratch directory as `tasks-schema.json` and `card-schema.json`. From that directory run `node /path/to/fixtures/workers.mjs schema`. The driver checks the payloads against those revisions.

## Events

- [Sender](events/sender.mjs) and [receiver](events/receiver.mjs) use separate state bindings. The local receiver gets the signed body through a service binding. It answers a verification challenge, rejects the first delivery with 503, accepts the retry and records termination. The rerun counted two attempts for one event.
- [Cursor stream](events/sse.py) writes a port file and an observation file in the current directory. Compare `/mcp`, `/missing-meta` and `/complete-with-meta` for cursor resumption and subscription attribution.
- [Wake control](events/wake.py) writes a separate port and observation file. Compare `/pollon/mcp`, `/polloff/mcp` and `/pushon/mcp`. Delivery of a fixed marker and a scheduler starting a new agent turn are distinct observations.
- [Catalog](events/catalog.py) on port 13484 exposes `/mcp/off` and `/mcp/on`. Trigger `/switch/off` or `/switch/on` and compare acknowledgements, page requests and notices.
- [Draft delivery](events/draft.py) uses ports 13372 and 13373. It needs a random `SYNTHETIC_EVENT_KEY` at least 45 characters long. Delivery requires an exact approved `SYNTHETIC_CALLBACK_HOST` and public address checks. The [stock Inspector fixture](events/stock.py) uses publisher 13267, proxy 13268 and Inspector 13269. Its delivery path requires a separately provisioned `SYNTHETIC_RECEIVER_URL` for the test. Discovery alone was tested for both. The external delivery modes, including replay and invalid signature, stay separate from the local controls.

## Files and remote skills

| Source | Distinction to preserve |
| --- | --- |
| [Local file mock](files/fixture.mjs) and [test](files/test.mjs) | Fixed 26-byte input. The picker, upload, temporary URL, download acknowledgement and viewer read have different success conditions. Negative controls include incorrect bytes, duplicate clicks and unrelated resource handles. |
| [Upload handler](files/upload.mjs) and [driver](files/upload_probe.py) | Inline data and staged PUT are separate [draft paths](https://github.com/modelcontextprotocol/experimental-ext-file-uploads/blob/0608027f22c8e579823c89d942a158b57cf4916f/specification/draft/file-uploads.md). The rerun verified exact bytes, no MCP credential on the transfer, unchanged retry metadata, expiry, bad digest, duplicate PUT and replay rejection. Download metadata here is experimental. |
| [Inspector upload](files/inspector_upload.py) | Supply `--port 39872`. Compare `/inline/mcp` with `/oob/mcp` and inspect `/counts`. A displayed file input does not prove a PUT occurred. |
| [File and filesystem servers](files/native.py) | Port 39871, `/files/mcp` and `/fs/mcp`. Compare file metadata with resource operations and a fixed-byte GET. |
| [Filesystem prototype](files/filesystems.py) | Requires the [pinned Python prototype](https://github.com/modelcontextprotocol/experimental-ext-filesystems/tree/386ba00c1dc25e6f94753a237e430b16381ac086/python/sdk) and its dependencies. Uses an in-memory store and ASGI transport. Tests revision conflicts, subscriptions, duplicate writes and an explicit URI allowlist. With mcp 2.3.0, mcp-ext-filesystems 0.1.0 and Python 3.14 on Windows x64, both the raw ASGI and two-session SDK controls passed. The legacy route rejected the experimental stat method. |
| [App server](files/app_server.py) | Takes a Codex CLI 0.178.0 executable path. Starts a temporary home and local server. Compare native capability exposure with a separate direct control. The archived CLI trial was not repeated. |
| [Worker routes](files/lanes.mjs) | Compare the app route `/mcp`, vendor attachment `/fileparams/mcp` and viewer `/viewer/mcp` with the same synthetic bytes. The local checks list tools on all three. |
| [Fixed app](files/widget.mjs) and [download](files/download.mjs) | Separate inline widget rendering and host download requests. Invalid host or expired test configuration blocks the default variants. |
| [Two-stage reference](files/two-stage.mjs) and [atomic read](files/atomic.mjs) | Compare reference binding across turns with reservation and read in a single invocation. Both retain exact-origin and byte checks. The templates ship expired and with no live test host. Local tests verify the closed gate only. |
| [Temporary URL](files/url.mjs), [reference](files/reference.mjs), [classification](files/classify.mjs) and [bounded read](files/read.mjs) | The first pair checks host helpers and temporary references. The second pair separates classifying a signed reference from reading only an explicitly pinned origin. Empty pin lists prevent network reads. |
| [Library](files/library.mjs) | Two user actions save and select a synthetic sample. The local test only lists the tools. An actual save would change the connected library. |
| [Skill handler](skills/worker.mjs) and [test](skills/test.mjs) | The marker comes from memory. Check both resource digests and then repeat via ordinary tool calls with independent counters. No administrative route, persistence or native model launch is part of this version. |

The modules `url`, `reference`, `classify`, `read` and `library` require `FIXTURE_KEY` and a future `EXPIRES_MS`. The separate `widget` uses a fixed invalid hostname. The `download`, `atomic` and `two-stage` templates use an invalid hostname, a zero expiry and a separate upstream bearer check. The `lanes` control does not gate ordinary tool listings. Its diagnostic endpoint requires `FIXTURE_READ_KEY`. Use isolated environments and only the fixed synthetic files. Keep signed URLs, account data and credentials out of reports.

## Authentication and experimental SDKs

- [Node client credentials](auth/client.mjs). In an empty directory copy the module, install `@modelcontextprotocol/client@2.5.0` with scripts disabled and run `node client.mjs`. Both endpoints bind to loopback. The rerun established a positive synthetic control and checked missing metadata, unexpected issuer, invalid client, scope, audience and expiry. The optional TLS variant uses a test certificate and key via `MCP_FIXTURE_CERT` and `MCP_FIXTURE_KEY`. It was not repeated.
- [Maps binding](auth/maps.mjs) and [example configuration](auth/wrangler.example.jsonc). The Worker requests a tool listing before resolving a fixed public landmark. The local test supplies a stub binding and checks the result summary without using an identity provider. The expired template has placeholders. No live federation or API call was tested.
- [Annotations](drafts/annotations.py). The local control compared baseline output with trust and action annotations. The expected content digest remained unchanged. The validator admitted the fixed allow sample and rejected the other sample before tool execution.
- [Inspector driver](drafts/inspector.py). Supply an Inspector 2.19.0 executable path. Compare the strict, forced metadata and legacy routes. An always-returned annotation cannot establish client negotiation. The real Inspector run was not repeated.

Build the [validator](drafts/interceptors/main.go) in the [pinned interceptor SDK](https://github.com/modelcontextprotocol/experimental-ext-interceptors/tree/b488d14e34564dbe4e325632bd73d5f29b25af78/go/sdk) and the [variant server](drafts/variants/main.go) in the [pinned variants SDK](https://github.com/modelcontextprotocol/experimental-ext-variants/tree/cfc05d6f5eb8829f9896d44a6d47360bd15c3b5c/go/sdk). In each scratch SDK copy put the corresponding file in `go/sdk/synthetic-proof/main.go`. From `go/sdk` run `go build -mod=readonly -o synthetic ./synthetic-proof`. Pass the resulting path to the matching [interceptor driver](drafts/interceptors.py) or [variant driver](drafts/variants.py).

On Go 1.27.5 both local stdio controls passed. The validator returned a nested decision instead of the draft's flat field. Variant selection changed the tool list and output. A cursor from a different variant and an unknown variant both returned -32602. Neither result establishes general support in other clients.
