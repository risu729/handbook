# Reading personal LINE conversations without a browser

December 18, 2026 JST. Source review and design for a future repository. No personal account was connected, no message was inspected and no receipt behavior was tested live. Recheck platform rules and current client versions before enrollment.

The [design below](#replaced-design-never-implemented) is replaced. The owner chose Matrix bridges on December 26, 2026, starting with Slack. The current studies of [LINE](https://github.com/risu729/nebus/blob/main/docs/matrix-line.md) and of the [bridges](https://github.com/risu729/nebus/blob/main/docs/matrix-bridges.md) are in nebus.

## What counts as reading?

A receiver can acknowledge transport delivery, ingest an event about another participant reading, or send a new read receipt. Only the last operation changes the sender's read indication on our behalf. Check each code path, including sending a message after reading. A local index can search what it already holds even if the upstream server cannot return older end-to-end encrypted history.

| Candidate | Capability and trade-off at review |
| --- | --- |
| [LineBridge](https://github.com/ryantsai/LineBridge) | Initial candidate for room-specific read grants. Its message read, archive polling and search paths and explicit refresh were described as receipt-free. The default setup also granted send. Review grants and retention individually. |
| [Yomi](https://github.com/RikaiDev/yomi) | Unread digest and separate [mark-read operation](https://github.com/RikaiDev/yomi/blob/687f8d91f487e830241f391a7239fd277c8d918d/src/mcp/handlers/conversations.ts#L391). The [send implementation](https://github.com/RikaiDev/yomi/blob/687f8d91f487e830241f391a7239fd277c8d918d/src/mcp/handlers/send.ts#L65-L80) also invoked read handling. Broad indexing and local daemon. |
| [vyline](https://github.com/nezumi0627/vyline) | Bun service, stdio and authenticated Streamable HTTP. Account-level read scope. Receipt behavior unverified. |
| [chatmux](https://github.com/echoedinvoker/chatmux) | Streamable HTTP with Bun and a Node child process. iPad slot, local JSONL and SQLite archive, send tools. An unimplemented incoming receipt event proves little about outgoing receipts. |
| [line-bridge-mcp](https://github.com/nikkei225gp/line-bridge-mcp) and [line-mcp-server](https://github.com/stickerdaniel/line-mcp-server) | Separate projects. The first provides local stdio for personal chats and OpenChat. The second uses a Node daemon and local search with additional send capability. |
| [LINEJS](https://github.com/evex-dev/linejs) | Library used by several candidates. The bundled [CLI](https://github.com/evex-dev/linejs/blob/cli-v0.1.6/packages/cli/README.md) exposes broader operations than the intended reader. Shared dependencies limit independence of comparisons. |
| [lineMCP](https://github.com/namiyama814/lineMCP) | Worker and Durable Object reference using GitHub OAuth. Holds login credentials in Worker secrets and supports sending. |
| [agent-line](https://github.com/agent-messenger/agent-messenger), [desktop automation](https://github.com/dtwang/line-desktop-mcp), [OkLine](https://github.com/NiceDayZc/OkLine) | CLI, desktop GUI automation and Chrome-based protocol respectively. An existing GUI login can avoid an extra device but opening the conversation may mark it read. |

## Device coexistence

The [official secondary-device guide](https://guide.line.me/ja/signup/android-secondary.html) distinguishes device categories. The target setup keeps an Android primary and an existing Windows PC login. A second desktop client could compete with that PC. An Android secondary or iPad slot needs its own check. An [upstream coexistence report](https://github.com/RikaiDev/yomi/releases/tag/v0.7.20) is not a guarantee for another client or account. Avoid simultaneous candidate enrollments during comparison.

The [LineBridge account schema](https://github.com/ryantsai/LineBridge/blob/e883c16e0f2fc0c87383a1c7ca03b54a07ccb71a/server/hub.mjs#L17) defaulted to `IOSIPAD` and accepted `ANDROIDSECONDARY` and `DESKTOPWIN`. The last choice would compete with the official Windows client for the PC slot. Verify the actual primary device before assuming the Android secondary slot is available.

At that revision the [MCP definitions](https://github.com/ryantsai/LineBridge/blob/e883c16e0f2fc0c87383a1c7ca03b54a07ccb71a/server/mcp.mjs#L19-L24) describe `line_read_messages`, `line_poll_events` and `line_search_messages` as leaving receipts alone. The [CLI](https://github.com/ryantsai/LineBridge/blob/e883c16e0f2fc0c87383a1c7ca03b54a07ccb71a/CLI.md#L250-L256) makes a similar claim for `refresh`. Test local archive queries and a network refresh separately. Neither path establishes availability of older messages or attachments.

## Where the receiver can run

An unchanged Node daemon needs a runtime and storage with the semantics it uses. Workers documents `node:sqlite` and `node:child_process` as [non-functional stubs](https://developers.cloudflare.com/workers/runtime-apis/nodejs/#non-functional-stub-modules). A successful import can therefore hide a runtime failure. The [writable temporary filesystem](https://developers.cloudflare.com/workers/runtime-apis/nodejs/fs/) lasts for one request. A [Container disk](https://developers.cloudflare.com/containers/faq/#is-disk-persistent-what-happens-to-my-disk-when-my-container-sleeps) is ephemeral by default. A snapshot restores one point in time and omits later acknowledgements. Verify recovery of the session, archive and pending outbox before moving the receiver. An object store mounted through FUSE would need separate proof of SQLite locking and durability.

## Replaced design, never implemented

The initial room-grant proposal gave way to one persistent LINEJS receiver with account-level access and a separate archive. Keep one live session owner on a persistent host. The [listener](https://github.com/evex-dev/linejs/blob/cli-v0.1.6/packages/linejs/base/polling/mod.ts#L197-L219) uses a long-lived HTTP/2 connection. Test reconnect and missed events separately. Do not assume replay of every event during downtime.

1. Persist normalized events to an encrypted local outbox before forwarding over authenticated HTTPS. Keep session material on the receiver. Reuse the event ID on retry and discard the queued copy only after durable acknowledgement.
2. Let a Worker serve archive reads without the receiver. Keep ingest authorization separate. Private object storage can hold encrypted bodies. A database can hold chat and date indexes. A full-text index reveals content-derived information even when the original body is encrypted. Decide its acceptable scope before indexing.
3. Make the index rebuildable from stored events. Track edits separately from delivery duplicates. A failed write across two storage services cannot be treated as an atomic transaction. Avoid a live SQLite database on an object-backed mount.
4. After persistence, send only event ID, kind and time through a signed notification outbox. Suppress backfill notifications. See [the notification pattern](https://github.com/risu729/fumi/blob/main/docs/adr/0003-signed-notification-webhooks.md).
5. Start with read and search. Receipt and send operations would require separate authorization. Use stable operation IDs and reconcile an uncertain send before retrying. A private request path suits interactive work and a [pull consumer](https://developers.cloudflare.com/queues/configuration/pull-consumers/) suits deferred work.

## LINEJS source review on December 25, 2026

This covers [v3.6.14](https://github.com/evex-dev/linejs/tree/v3.6.14), the latest release that day. It is a source review. No account was connected and no request was sent to LINE.

| Behavior | Consequence for a receiver |
| --- | --- |
| Talk calls with a modern token [default](https://github.com/evex-dev/linejs/blob/v3.6.14/packages/linejs/base/core/mod.ts#L186-L189) to the [encrypted gateway](https://github.com/evex-dev/linejs/blob/v3.6.14/packages/linejs/base/request/legy.ts#L17). A [LINEJS user](https://github.com/evex-dev/linejs/issues/280), [line-rs](https://github.com/softnetics/line-rs/commit/addf69c) and [a line-mcp-server fork](https://github.com/mmmkmkmkm/line-mcp-server/commit/b5b29e8) report that it has answered 404 since about November 18. | Set `legy: { encrypted: false }` before login. |
| A QR login that receives no key chain [tries to register a new Letter Sealing key](https://github.com/evex-dev/linejs/blob/v3.6.14/packages/linejs/base/login/mod.ts#L298-L304). line-rs [removed the same step](https://github.com/softnetics/line-rs/pull/12) because other devices cannot decrypt messages sealed to that key. Its author says the registration usually fails. | Block the registration. Treat a missing key chain as a failed login. |
| Decrypting a group message can [register a new group key](https://github.com/evex-dev/linejs/blob/v3.6.14/packages/linejs/base/e2ee/mod.ts#L296-L313) when the server has none. | Passive receipt can write to the account. Allow only named calls instead of blocking known writes. |
| An error in a sync response is [caught without sending the next request](https://github.com/evex-dev/linejs/blob/v3.6.14/packages/linejs/base/push/connManager.ts#L433-L435). | New messages can stop while the connection stays open. Watch progress and reconnect. |
| The sync position [advances when an event is queued in memory](https://github.com/evex-dev/linejs/blob/v3.6.14/packages/linejs/base/push/connManager.ts#L358-L362), before the caller stores it. | Save the position together with the stored event and resume from it. A full sync can still skip events, so record the gap. |
| The [request log event](https://github.com/evex-dev/linejs/blob/v3.6.14/packages/linejs/base/request/mod.ts#L137-L144) includes the headers, which carry the access token. | Never forward raw library logs. |

## Tests before adoption

Use consenting participants or test accounts in one direct conversation and one group. Keep other clients from opening the test conversation. Check sender receipt and primary-device unread state after passive delivery, stored search and explicit refresh separately. Test concurrent PC login, old encrypted messages, missing attachments, interrupted ingestion, a repeated event, an edit and a notification retry. Include Japanese substrings and emoji in synthetic search cases. Measure which old messages can be recovered and clearly label the archive start date. No promise of complete pre-enrollment history follows from successful live delivery.

### Failure cases to retain in the implementation

The [LINEJS request sequence](https://github.com/evex-dev/linejs/blob/cli-v0.1.6/packages/linejs/base/core/mod.ts#L218-L243) belongs to the instance. Two instances sharing a login could allocate colliding requests. Stop the prior owner and restore from its checkpoint before resuming. An in-memory webhook subscription without replay on restart cannot stand in for a durable inbox. Test missing intervals and confirm phone notifications still behave as expected.

The archive should support per-chat retrieval and date and text search after registration. A text export is a possible one-time import with different metadata and coverage. A Messaging API bot sees conversations in its own scope. It cannot substitute for a personal account archive. Unofficial clients may stop working after service changes. Review upstream changes against the [LineBridge revision studied](https://github.com/ryantsai/LineBridge/tree/e883c16e0f2fc0c87383a1c7ca03b54a07ccb71a).

Once a receiver decrypts a message, storing it, indexing it and returning it to an AI service create separate disclosure boundaries. Limit responses to the requested conversation and time range. Test indexing with synthetic material first and keep message text out of routine notifications.
