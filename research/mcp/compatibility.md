# MCP client observations

These are individual synthetic trials from 2026-12-17 through 2026-12-19 JST. Hosted build numbers were unavailable. A portal means a Cloudflare MCP Portal between client and fixture. Direct requests went to a fixture without that intermediary. Different sessions may negotiate different versions.

| Date | Client and surface | Direct | Through a portal |
| --- | --- | --- | --- |
| Dec 17 | Muse Web, Chrome | With 2025-11-25 the client advertised neither form nor URL elicitation. The conforming fixture withheld the questions. | Main and side chats called tools. Elicitation returned errors. App fallback text appeared without an observed handshake. |
| Dec 17 | Claude Duet, focused thread | Form approval and URL acceptance reached the originating calls on desktop and Android. | The normal probe lacked the needed capability. Forced trials displayed internal errors. |
| Dec 17–18 | Dot, ordinary chat and child agent | The original tool received form approval in both modes. | Untested here. |
| Dec 18 | MCP Inspector 2.19.0 CLI on WSL | Auto selected 2026-07-28 on a dual-version fixture and 2025-11-25 on a legacy fixture. Prompt pagination and both completion cases passed. | An empty credential store returned HTTP 401 before feature tests. |
| Dec 18 | Cursor Cloud | Two known resource URIs were readable. Native skill listing was unavailable in this run. | No conclusion here about discovery. |
| Dec 19 | ChatGPT Business Work, High, Chrome | Outside this trial. | In one call, a composer attachment supplied a native file reference and the receiver verified all 26 synthetic bytes by digest. |

## Interpreting the differences

In a scheduled Dot trial the card appeared and the tool returned a denial without a user action. A separate scheduled trial recorded an affirmative response. Preserve the distinction between presenting a card and completing a decision. The first trace alone cannot identify a timeout.

An error after calling a method is a failed attempt. Missing credentials block the test earlier. A client that omits a capability leaves its rendering behavior unknown. Missing rows carry no implication about support.

The file result applies to that attachment in the same invocation. It establishes neither cross-turn reuse nor general access to a file library. See the [test design](testing.md), [Skills results](skills.md) and [private comparison notes](https://github.com/risu729/techo/blob/373bb45/ref/research/mcp-feature-product-crosswalk-2026-12-18.md).

## Reading by product rather than feature

The comparison covers desktop Chrome, Android, cloud agents and local clients. Versions refer to observed sessions on December 17–19, 2026 JST. If a client negotiated 2025-11-25, treat the result as a legacy trial even when the server also spoke 2026-07-28. Hosted names identify test modes, not statements about present-day availability.

### Claude surfaces

| Surface | Observed control and positive result | Limit or recovery |
| --- | --- | --- |
| Claude Web Chat | Both a direct server and an isolated portal offered a prompt selector. The portal displayed the prefixed name. In each, filling in `ci` enabled **Add prompt** and inserted the expected marker. No model turn was needed. | An earlier failed attempt did not establish incompatibility. Use a known valid argument. No suggestion UI appeared while typing, so prompt completion remains unverified. |
| Claude Web Chat, resources and output | A native skill selector and an actual resource read worked on both routes. The structured control exposed the text fallback. | The missing structured object in that view cannot distinguish server output from display filtering. A reported read retry lacked an independent request count. |
| Claude Code Cloud, manual, Sonnet 5.5 Medium, no repository | Resource list scoped to the target returned text and binary entries in a flat array. The direct color URI returned the expected value. The product also launched the namespaced remote skill. | The URI was supplied. No template selector, completion, explicit cursor or subscription action was found. An upstream two-page list does not identify who consumed the cursor. |
| Claude Code Cloud composer | Verified both target connectors enabled. Checked Add → Plugins and an unsent slash prefix. | No prompt selector appeared. This is an entry-point result. No failed `prompts/get` was recorded. |
| Claude Code Cloud child | A separate agent activity returned 42. A portal-only child launched the remote skill and read its reference through the built-in resource reader. | A separate unscoped list attempt included unrelated metadata. Pass the exact server argument and avoid collecting other results. |
| Claude Code side chat | A quoted parent result was visible. | The new chat had no fresh tool, native resource or skill operation. |
| Duet Main | App frames worked directly and through a portal. A short-lived helper returned 42 and read a known namespaced reference. | The helper's activity did not show native remote skill launch or a persistent independent session. |
| Duet focused | Direct form and stateful URL trials resumed. A portal resource list exposed core text and two skill files. Supplying the known prefixed binary URI returned a four-byte blob. | Reply → Add context opened files or the plugin catalog. The enabled connector details and slash prefix offered no prompt selector. |
| Duet Scheduled | A fresh one-shot run used account connectors. The core returned 42 and the progress tool returned its final marker. A separate list-then-read retrieved the reference. | Verify the schedule history and the actual tool result. A successful run can lack a native skill launcher. See the [controlled reruns](skills.md). |

When the portal connection showed an error, a fresh authorization flow recovered the dedicated connection. The trial did not isolate the original HTTP 500 cause. Verify server selection again after recovery. A callback completing, a service showing connected and an actual upstream credential working are three separate checkpoints.

### OpenAI surfaces

| Surface | Evidence | Limit |
| --- | --- | --- |
| Business Instant Web | Ordinary tools completed the [skill exercise](skills.md). A dedicated portal relayed an [app callback](apps.md). Native [file arguments](files.md) delivered a verified sample. | In a separate conversation even the baseline portal tool was unavailable. Check the selected app before evaluating a missing resource or skill. |
| Business Work High | Direct form, interactive app, signed webhook wake, a composer read and a widget read worked in separate trials. | An initial direct URL rejection had no interactive card. Different sessions and file origins cannot be merged into a single transaction. |
| Codex Web | An embedded app returned its result. | The local App Server, cloud task and ordinary web conversation have separate dispatchers. |
| Dot root | Structured control succeeded. Server deactivation immediately blocked an existing callable entry. Direct forms and a later vendor-compatible event trigger worked. | No dedicated resource or template entry on the isolated connection. A newly registered tool may still require a fresh surface. |
| Dot child and timer | A child resumed through a card in the parent conversation. A scheduled request later resumed through a new desktop DM card. | Timing, delivery destination and which session resumes are independently testable. Do not attribute an Android response to the desktop trial. |

**Codex CLI 0.178.0, WSL.** A model-backed run stopped before any synthetic tool call. The separate `codex app-server --stdio` trials used the actual client API without a model turn.

- `mcpServerStatus/list` exposed the ordinary tool, static resource and template. Static and expanded reads returned independently checked values. The unknown URI produced the fixture's `-32601`.
- A follow-up exercised two pages each of tools, resources and templates. Three different upstream cursors appeared and the product returned names from both pages.
- Change the catalog without reconnecting. In the two-second observation window no automatic reread or App Server catalog notification appeared. An explicit resource list and read returned the new data. The tools listing was stale, yet calling the exact new name succeeded.
- Resource subscription through the attempted App Server method returned unknown variant (`-32600`) and produced zero upstream subscriptions. A server advertising prompts did not provide a corresponding prompt or completion operation in the tested API.
- See [progress and stopping](cancellation.md), [events](events.md) and [tasks](tasks.md) for distinct cases where the interface, server revision or client capability prevented an end-to-end result.

### Cursor, Grok and Muse

| Client | Successful observation | Boundary |
| --- | --- | --- |
| Cursor Cloud, Grok Build, Ubuntu | Direct core tool and known resource reads worked. A separate OAuth portal read of the exact namespaced color URI also worked. | No evidence of automatic template discovery. A successful tool call returned fallback text without a visible app. The legacy stop trial ran to completion on the server. |
| Grok Bot Android | Registration showed seven suite tools. The ordinary tool returned text and structured 42. A native one-shot routine also reached the synthetic tool. An interactive app worked. | Despite the server offering modern behavior, the direct diagnostic used 2025-11-25. Native prompt, general resource and completion commands were unavailable. An events-only server displayed zero tools. |
| Muse Web, main and side | Both used real tools through an isolated portal. The bounded arithmetic tool also returned 42 in a child and direct OAuth connection. | A scheduled call hit 401. A side-chat timeout on another route did not predict the portal result. Visible connector commands in a later session covered tool listing and invocation only. |
| Android | See [mobile approvals](elicitation.md) and [rendering](apps.md). | An app showing a forwarded card, a user answering it and a resumed call in another product must be recorded separately. |

### Where to test next

Use the host's specific entry point. Test a scheduled session with a fresh trigger and a separate task history, a child with its own execution evidence and an app button inside the rendered frame. A client that cannot start an operation remains untested for the upstream response. Revisit those rows when a new selector, connector scope, negotiated revision or supported transport becomes available.

[Core controls](core.md) · [Portal refresh](portal.md) · [Original client inventory](https://github.com/risu729/techo/blob/373bb45/ref/research/mcp-client-runtime-inventory.md) · [Later Claude trials](https://github.com/risu729/techo/blob/373bb45/ref/research/mcp-claude-duet-postquota-2026-12-18.md)
