# Form and URL elicitation

A visible card answers only the first question. Did a user respond, did an external page complete, and did the original call resume? Use a separate observation for each transition. The following trials used inert synthetic choices and test pages on December 17–18, 2026 JST. No real account operation was required.

## Test both protocol generations

For a direct 2026-07-28 trial, check the per-request capability, method, tool name and body version. Trigger an operation that needs input. Record the requested field or URL and whether the resubmission carries `requestState` and `inputResponses`. Preserve the original arguments and use a fresh JSON-RPC request ID. A regular text question from a model is a different interaction.

For 2025-11-25, inspect the client capabilities in initialization and test the server's request on that version. A modern fixture reporting no modern retry on a legacy connection cannot establish that legacy elicitation fails. Use a compatible second fixture. In the normal control, a missing capability meant the server withheld its question. A diagnostic fixture that sent a question anyway tested handling of an unexpected request. Keep its result separate.

Through a portal, distinguish its own OAuth consent and server chooser from an upstream question. In the synthetic suite, direct form and URL flows completed both exchanges. Without the corresponding capability the server returned HTTP 400 and `-32021`. Through the test portal the diagnostic call did not see the necessary capabilities. A user-facing generic error from a diagnostic request cannot reveal the upstream error code.

## What returned to the original call?

| Client and mode | Direct form | Direct URL | Boundary |
| --- | --- | --- | --- |
| Dot ordinary chat | A dedicated fixture received approval. Two other cards ended in denial after the controls became unusable. | Missing capability on the tested route. | Preserve fixture identity when comparing sessions. |
| Dot child | The child issued one request. A parent DM received the real review card. The waiting child resumed with approval, state and input responses. | Untested here. | Forwarded input can return to the child. |
| Dot scheduled | An early card ended in denial without an identifiable cause. A fresh one-shot run on December 18 produced a DM card in desktop Chrome and the original scheduled tool received approval. | `-32021` in the tested route. | A scheduled run does not prove event-driven wake. |
| Dot Android | Review card visible. | Unverified. | A denial was observed but the responding device could not be identified. |
| ChatGPT Business Instant | In one Android trial even the requested control did not run. | Unverified. | No protocol conclusion when dispatch never starts. |
| Business Work, High | Browser approval returned to the tool. The higher-mode Android trial showed approval with matching state and responses. | A direct trial ended in decline or invalid argument without a card. | No observed site completion on that route. |
| Claude Duet focused, desktop | A card appeared in the task and Main. A submitted choice resumed the operation. Earlier 240-second timeouts are separate attempts. | Fixed URL accepted. A stateful run needed an additional continuation after site completion. | A Main-only trial had no equivalent card. |
| Duet focused, Android | Approval reached the call. | A fixed URL returned client acceptance. | No proof of stateful site completion from that marker. |
| Claude Code Cloud, manual | The originating session needed an answer. A forwarded Main card returned a one-time approval to it. | Completing a fixed page and pressing continue returned acceptance to Cloud. | Neither is a portal trial. |
| Cursor Cloud | Legacy capability absent. An unsolicited diagnostic request produced a client error without a card. | Same legacy result. | Separate from Cursor IDE. |
| Grok Bot Android | Legacy fixture withheld the question. A modern-capable suite still negotiated 2025-11-25. | Same distinction. | Registering a modern endpoint cannot force the negotiated version. |
| Muse Web | Legacy direct OAuth lacked both advertisements on the compliant control. | No normal URL request sent. | Android interaction remains unconfirmed. |

**Portal differences.** In Duet focused, the portal's own toggle operation returned text and a chooser link. Ordinary form and URL calls returned HTTP 400 and `-32021` (missing required client capability). A second upstream reproduced the form error. The diagnostic fixture could skip its own capability check. Both forced calls displayed **Internal Error** with no visible HTTP or RPC code and no card. The code from a separate service-authenticated HTTP test cannot be attributed to Duet. Work/Codex Web and Muse also produced portal errors in the tested configurations. Neither a working ordinary tool nor an app button proves an elicitation round trip.

### One origin, multiple mobile responders

Use fresh Cloud requests for each cell. On Android, both the native Claude Code surface and Duet Sessions exposed the source and the required field. In Duet 1.261215.17 Submit was disabled before a choice. **Not now** dismissed the display. Verify the original Cloud result on desktop without interacting there.

| Responder | Interaction | Cloud readback |
| --- | --- | --- |
| Claude Code | Choose allow once and submit | Approved |
| Claude Code | Open the fixed page, complete it, return and choose Done | Client accepted |
| Duet Sessions | Open the forwarded card, select allow once and submit | Approved |
| Duet Sessions | Confirm the host warning, complete in a Chrome Custom Tab and return | Client accepted. No extra Done press. |

The last test could not distinguish acceptance at opening from acceptance on return. The fixed server did not maintain durable completion state. Use a stateful control for that claim.

## Stateful URL test

The control kept the browser nonce separate from the opaque continuation. Track one boolean for client acceptance and one counter for actual site completion. A normal trial expired after ten minutes. The expiry control used five seconds. No page load alone completed the action.

| Sequence | Result |
| --- | --- |
| Start, open, close and open again | Input still required, false and 0. |
| Accept in MCP first | Same URL and continuation returned, true and 0. |
| Complete on the page and resubmit | True and 1, final result from the original operation. |
| Complete on the site first | False and 1 until client acceptance. Then complete. |
| Two simultaneous completion submissions | One completion, one already complete. Counter remained 1. |
| Wrong continuation, mismatched URL and nonce, or foreign origin | Continuation rejected, HTTP 404 or 403 respectively. No completion. |
| Decline or cancel | Distinct terminal results. Subsequent page action returned 410, count 0. |
| Expired trial | Old page and form submission returned 404. Continuation was unknown or expired. |
| Missing URL capability or legacy request to the modern operation | HTTP 400 with `-32021` or `-32022` respectively. |

One browser run returned 403 even though the raw HTTP control passed. The revised page used a same-origin referrer policy and bounded the actual body to 64 bytes. It retained the exact origin check and checked same-origin fetch metadata when present. Chrome then completed the flow. Multiple changes prevent assigning causality to a single header.

A second compatibility problem arose at connector registration. Allowing the older initialization exchange enabled registration while the stateful operation remained modern. In desktop Duet, after the site displayed completion the task still needed input through an observation of about nine seconds. An additional response resumed the same tool with exactly one site completion. Do not promise automatic resumption.

## Local approval-host experiment

A Python loopback experiment used a fixed color and an in-memory counter to model a host that could handle a native upstream form when a downstream client could only start and inspect work. This was a simulation. It did not connect to Google Workspace, use Google OAuth or send any external messages.

1. Forwarding the unmodified call without form capability failed with `-32021` and zero effects.
2. The separate host retained the original tool, arguments, actor, expiry and upstream state. The downstream caller received only pending status, an opaque handle and a review link. Polling had no effect. A link alone returned 401 and an unauthenticated decision returned 403.
3. A separately authenticated Chrome review showed the tool and exact value. A one-time approval completed the operation. A different actor could not poll the result.
4. Test expired decisions (410), changed arguments (`-32602`), replay (409), double submission, foreign origin and invalid CSRF (403), and persistent permission (400). A denial had zero effects and could not be changed to approval by replaying. A simulated administrative block offered no review flow.

The lab did not establish a production trust boundary. An agent that can operate the review UI or access the host's state would invalidate the independence of the decision. A real administrative restriction remains authoritative. An unresolved result should remain unknown.

[Client matrix](compatibility.md) · [Google Drive approval forms](google-workspace.md) · [Stateful trial](https://github.com/risu729/techo/blob/373bb45/ref/research/mcp-url-stateful-2026-12-17.md) · [Mobile trials](https://github.com/risu729/techo/blob/373bb45/ref/research/mcp-android-surfaces-2026-12-17.md) · [Approval simulation](https://github.com/risu729/techo/blob/373bb45/ref/research/workspace-mrtr-approval-host-2026-12-17.md)
