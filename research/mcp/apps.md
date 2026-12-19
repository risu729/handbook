# Following a button from a tool result back to its server

The December 17–18, 2026 tests used two generations of a synthetic app. **V1** means a static display test. **V2** adds an interactive control. These labels identify fixtures. The [MCP Apps bridge](https://apps.extensions.modelcontextprotocol.io/api/documents/overview.html) used 2026-01-26 while the MCP endpoint supported both 2025-11-25 and 2026-07-28.

## One round trip, six checkpoints

1. List the opener and its associated UI resource. Call it once with a fixed input. The server returns text fallback and structured data so a non-visual client can still report a useful result.
2. Read the exact returned resource URI. Compare MIME type, content and expected script digest. Reject an unknown URI. Through a portal, use the rewritten URI.
3. Wait for the embedded frame to display its own HTML marker. An initial text fallback can precede a working frame.
4. Check that `ui/initialize` succeeded and the view sent `ui/notifications/initialized`. Verify tool input and host result arrived as separate events. Record whether the host advertises server tools.
5. Confirm the application has made zero button requests. Click the actual control once. Verify the view requests the fixed action through the host and the upstream receives it. Calling the same tool from a model or an HTTP client tests another path.
6. Read the new result inside the frame. Check the sum 19 + 23 = 42 and the presence of a new receipt. The control disables itself. After reloading, distinguish a fresh result from a restored one.

The independent Chrome control used different origins for the loopback host and sandbox proxy and enabled scripts in the inner sandbox. One real click produced one frame request and one server invocation. Repeating with the host deliberately refusing the call produced one frame request and zero upstream invocations. The view showed the rejection. The raw HTTP control alone established only that the tool declaration, UI and script were retrievable.

## Product trials

| Host | Direct | Isolated portal |
| --- | --- | --- |
| ChatGPT Business Instant in desktop Chrome | Frame, bridge, input, result and real button returned 42. | Initially text and structured data. After loading, a real frame and button returned 42. |
| ChatGPT Work High | A direct button worked. On reloading the frame, a fresh click produced a different receipt. | No equivalence inferred from Instant. |
| Codex Web | A visible button completed a round trip in the normal work surface. | Independent cloud jobs were outside this trial. |
| Claude Web Chat | The interactive frame and button worked. | A separate [download trial](files.md) exercised a different app. |
| Claude Code Cloud | The rendered result contradicted a model statement that no UI appeared. The real button returned 42. | No claim here. |
| Claude Duet Main | Interactive test passed. | After an earlier static display test, an isolated OAuth connector with only the interactive upstream also completed a button round trip. |
| Dot | Text fallback on both fixture generations. | Static test gave fallback. |
| Cursor Cloud | An expanded tool result showed fallback text. After loading, Show Apps displayed Changes and Files. No visible frame or button. | Untested here. |
| Muse | Main and side chat tests received fallback. No observed embedded handshake. | Static app returned fallback. |

In the isolated Instant and Duet interactive portal experiments, aggregate measurements recorded two tool calls at the portal and two at its single upstream. This agrees with opening the app and clicking once. These were aggregate counts without per-method attribution. The UI supplied the separate evidence about each action.

### Android

ChatGPT regular chat, Duet Main and Grok Bot each rendered the interactive control and returned 42 with a fresh receipt. A focused Duet task did not show the same interactive UI in the tested view. Dot and Muse showed fallback. Check the actual product surface rather than inferring rendering from a capability bit. The Grok diagnostic call negotiated legacy MCP and reported no Apps capability even though the separate interactive test worked.

## Limits

A fallback alone cannot tell us whether the host fetched the HTML internally. A successful numeric callback does not show that file helpers, a picker or a download work. For those, check [transfer evidence](files.md). A one-time decision from an elicitation card uses [a separate protocol](elicitation.md).

[Control and direct trials](https://github.com/risu729/techo/blob/373bb45/ref/research/mcp-app-v2-bidirectional-2026-12-17.md) · [Instant through the portal](https://github.com/risu729/techo/blob/373bb45/ref/research/mcp-app-v2-chatgpt-portal-roundtrip-2026-12-18.md) · [Duet through the portal](https://github.com/risu729/techo/blob/373bb45/ref/research/mcp-duet-app-v2-isolated-portal-2026-12-18.md)
