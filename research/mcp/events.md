# Events from discovery to an automatic turn

A server can advertise an event, deliver it and receive a successful acknowledgement while the host never runs an agent. Record catalog discovery, subscription, delivery, rendering, automatic execution and unsubscription separately. The following synthetic trials ran on December 17–18, 2026 JST.

## Direct and portal controls

Use one inert event type, a second type restricted to webhooks, and a regular read-only tool as a control. A dedicated server with only events is useful for protocol testing but can disappear in a tool-centric selector. Put an ordinary marker tool on a separate control deployment and keep the two results distinct.

| Operation | Direct, 2026-07-28 | Dedicated Cloudflare portal |
| --- | --- | --- |
| Discovery and `events/list` | Events advertised. The first type offered polling and push. | Discovery succeeded but omitted the Events extension. The selected upstream was visible. List returned HTTP 404, `-32601`. |
| Type changes | With `eventsListChanged` requested, received an acknowledgement, `notifications/events/list_changed` and completion. A fresh list showed the new description. Omitting the filter left only acknowledgement and completion. | No proof of a relayed type change. |
| `events/poll` | Empty first result, then one event using the cursor. Replay of the same cursor returned the same ID. Unknown type gave `-32023`, invalid cursor `-32602`. | HTTP 404, `-32601`. |
| `events/stream` | Raw SSE showed active, event and complete. Supplying a poll cursor also produced frames. | HTTP 404, `-32601`. |
| `events/subscribe` and `events/unsubscribe` | Separate signed webhook publisher completed the lifecycle. | Both unavailable even though the same publisher's ordinary tool returned its marker. |

The user OAuth and service paths did not establish a working relay. Direct HTTP showing frames was a weaker signal than the subsequent product tests. The [Events proposal](https://modelcontextprotocol.io/seps/3415-events-extension) and [extension directory](https://modelcontextprotocol.io/extensions/overview) provide the protocol context.

## Inspector 2.19.0

### Polling and catalog state

In WSL, both the standalone CLI and `mcpdo` listed the event type on a modern connection. The initial page was empty and suggested a two-second interval. On a separate legacy connection to the same server the regular tool succeeded while listing events returned `events_unsupported` and exit 1.

In Inspector Web, page one returned an event with more results pending. The client immediately requested the next page. Giving it the previous ID and a new one yielded two distinct visible events in total, one suppressed duplicate, no dropped or invalid payloads, a new final cursor and a 20-second interval. Stop prevented the next poll. No stream or webhook subscription occurred.

A separate two-page catalog changed the published type after a tagged notification. With automatic refresh off the old row remained until **Refresh**, despite a **List updated** indicator. With it on, both pages were fetched again automatically and the new row replaced the old one. This is catalog refresh, independent of the arrival of an occurrence.

### Push, reconnection and replay

1. Start a subscription and match the subscription ID in the active, event, heartbeat and termination notifications. The first remote fixture omitted the metadata ID. A raw HTTP test saw frames, yet the client displayed zero events and tried to reconnect.
2. Switch only the envelope to include the matching ID. Deliver event one, then a heartbeat carrying a later cursor. Break the connection before termination. The CLI reconnected with the heartbeat cursor. The server observed the correct event name header and client capability on both requests.
3. Replay event one and add event two. The first event was not displayed twice. A terminating notification closed the subscription normally with exit 0.
4. Repeat without the ID. The bounded retry test observed three reconnects with a null cursor and no usable active, event or terminal notification. The failure belonged to the fixture.
5. Repeat with the ID and leave the server silent. With a two-second heartbeat interval the client detected silence after six seconds. It resumed from the last heartbeat cursor and suppressed the duplicate. Web also resumed by cursor after a dropped stream.

Count event IDs rather than every entry in an occurrence panel. The latter can include state transitions or diagnostic errors.

### Signed webhooks

The dedicated HTTP control checked a fixed receiver, signed verification challenge and matching echo. Missing publisher credentials or a bad signature returned 401. An unrecognized callback failed with `-32602`. Renewal retained the subscription ID, extended the expiry and did not issue another challenge. Explicit removal, five-second expiry and signed termination each prevented subsequent deliveries. This emitter had no durable replay cursor.

In Inspector Web select the built-in receiver. The test exposed only its webhook POST route through a temporary HTTPS forwarding path. The synthetic publisher and emit control remained local. A valid challenge returned 200. Deliver the same event twice and an invalid signature once. Redelivery was acknowledged with 204. The UI showed one valid event and one signature error for two occurrences. The invalid signature returned 401.

The first unsubscribe failed because the test publisher incorrectly required a vendor-specific delivery mode. Accepting the standard delivery URL alone fixed the fixture. The repeat showed one unsubscribe, **Stopped**, an inactive publisher and HTTP 409 on a later emission. The terminal's ability to list a webhook type did not supply the Web receiver UI.

## Can a delivery start work?

### fast-agent 0.10.86

Run three isolated sessions with the same observation interval and one permitted automatic turn. Start from zero turns and do not send another prompt.

| Route | Independent observation | Product observation |
| --- | --- | --- |
| Poll, `wake: true` | Cursor advanced from null through two revisions. One event in the middle. | One automatic turn, then wake paused. |
| SSE, `wake: true` | Type listed, stream opened, tagged active notification, one event and heartbeat. | One automatic turn, then wake paused. |
| Poll, `wake: false` | Same delivery and cursor progression. | Still zero turns. |

### Hosted product tests

The December 17 test advertised the standard extension and the host-specific `capabilities.events` together. Later tests isolated the advertisements. Keep both date and declaration in the comparison.

| Host and advertisement | Observed outcome |
| --- | --- |
| ChatGPT Business Work, High, combined | Real subscription, signed challenge and delivery, scheduled monitor, automatic result and unsubscribe. |
| Work, standard extension alone | No subscription observed. |
| Work, vendor declaration alone | An early challenge failed. A later independent Business Work session completed the entire path with this declaration alone. |
| Dot main, vendor declaration alone | Normal control, subscription, signed challenge, one delivery, wake with the marker and unsubscribe all worked. |
| Business Instant, same test app | Ordinary tool reached the server. No subscription, even when event details were visible. |
| Cursor Cloud and Muse | A legacy diagnostic tool or an unavailable connector did not establish a native Events subscription. |
| Claude Code Cloud and Duet | No successful standard subscription. A tool-free connector was unavailable in one composer. Schedules and ordinary connector webhooks are separate features. |
| Codex 0.178.0 App Server | A direct personal server worked for an ordinary call. `mcpServer/event/stream/start` returned `-32600` with a hosted-app restriction and no notifications. Hosted registration remains untested here. |

To reproduce the hosted comparison, first verify the product mode in the UI. Check a control marker, count one native subscription, verify the challenge, emit exactly once and supply no manual prompt, poll, timer or run-now action. In the later Work test the event-triggered monitor's last result and the original conversation both contained the new marker. A sentence in the response contradicted this. Independent delivery, visible output and the monitor result agreed. Pausing produced one accepted unsubscribe and an inactive state.

A successful host-specific webhook says nothing about its polling implementation or a portal relay. Retest only the missing path after a client, server or intermediary version changes.

[Fixture guide](fixtures/README.md) · [Raw comparison](https://github.com/risu729/techo/blob/373bb45/ref/research/mcp-events-staging-2026-12-17.md) · [Inspector reproduction](https://github.com/risu729/techo/blob/373bb45/ref/research/mcp-inspector-native-events-2026-12-18.md) · [Later Work trial](https://github.com/risu729/techo/blob/373bb45/ref/research/mcp-native-events-draft-only-work-2026-12-18.md)
