# Core features through a portal and in Inspector

A server with two catalog pages and two resources exposed four different behaviors. A portal could combine both tools on one page, lose the prompt cursor, allow reading an unlisted resource by its rewritten URI and reject a completion request for a template that it could read. Check every operation that the application needs.

## Test conditions

- 2026-12-17 JST. Streamable HTTP, synthetic fixtures, direct and through a dedicated Cloudflare MCP Portal with Code Mode off. The primary version was 2026-07-28. Separate service authentication and user OAuth trials used the same core behavior. The service trial did not exercise the user consent screen.
- 2026-12-18 JST. [MCP Inspector 2.19.0](https://github.com/modelcontextprotocol/inspector/releases/tag/2.19.0), CLI and terminal UI on WSL, Web in desktop Chrome. Direct loopback servers and a fixed remote synthetic server. A portal trial with an empty credential store and stored-auth-only stopped at HTTP 401 before the feature tests.
- In Inspector, automatic negotiation chose 2026-07-28 on a dual-version server. Forced legacy selected 2025-11-25. Automatic mode switched to legacy on a legacy-only server and sent the initialized notification. Pinning modern refused that server. Both working versions returned an integer 42 from an ordinary tool.

Start each comparison with the ordinary tool. On the modern path check the agreed version, method and applicable name against the body. On legacy check `initialize`, the selected version and the notification. The portal's legacy handshake advertised list changes for tools, prompts and resources and the Skills extension. It omitted resource subscription and completions. Never project a downstream protocol version onto the upstream connection.

In the [2026 discovery control](https://github.com/risu729/techo/blob/373bb45/ref/research/mcp-core-staging-2026-12-17.md), direct `server/discover` returned `listChanged: true` for tools, prompts and resources, `resources.subscribe: true` and `completions: {}`. The portal set only the tools flag to true, set the other two to false, omitted resource subscription and completions and advertised Skills. The two portal handshakes therefore differed. The `subscriptions/listen` request selects notification filters for the advertised capabilities. It has no independent top-level capability in this comparison.

## Catalog pagination and cache behavior

These numbers come from the user OAuth run. Cache scopes describe reuse of a response. They say nothing about who may read it.

| Method | Direct response | Portal response |
| --- | --- | --- |
| `tools/list` | Structured tool on page one, progress tool on page two | Both together, no cursor. A previously known direct cursor and a deliberately invalid cursor returned the same two tools. |
| `prompts/list` | Brief, then checklist | Brief only, no cursor. Supplying the known upstream cursor listed the checklist. Its prefixed `prompts/get` still failed with JSON-RPC `-32602`. An invalid cursor yielded no items from that upstream. |
| `resources/list` | Text, then a four-byte blob | Text only, no cursor. The known upstream cursor listed the blob. Reading its namespaced URI worked. An invalid cursor yielded no items from that upstream. |
| Cache on these lists | Public, 42,000 then 43,000 ms | Private, 0 ms |
| `resources/templates/list` | Color URI template | Rewritten template, private, 0 ms |
| `resources/read` | Text public 37,000 ms, blob private 0 ms, expanded blue template public 18,000 ms | All three values and individual cache instructions survived the rewrite. |

Supplying a cursor obtained out of band is a diagnostic. A normal client stops when the portal omits `nextCursor`. Test from an empty cache, keep cursors opaque, follow only returned cursors and record independent reads separately. Prefer an explicit discovery fallback if a required item can only be reached with a preconfigured identifier.

## Schema and content controls

1. Require a marker string and integer value. Return a text fallback alongside `structuredContent`. The portal preserved the output declaration and integer 42. A requested application failure returned `isError: true`. An invalid argument produced RPC error `-32602`. All three had HTTP 200.
2. Leave the declaration unchanged and deliberately return the string `"42"`. The direct HTTP client saw a successful envelope with invalid content. The user OAuth portal returned `-32602` and withheld that result. This test covers one type mismatch.
3. In Inspector CLI, check the name, direct title, separate annotation title, description, schema pair, read-only, destructive, idempotent and open-world hints, plus the icon MIME type. The listed JSON retained all of them. Title priority, icon rendering and authorization decisions require UI trials.
4. Return text, image, resource link and embedded resource in that order with structured value 42. Both Inspector versions preserved the order. The 70-byte 1×1 RGBA PNG matched the icon. The control checked the chunk CRCs, decompressed pixels and digest. Follow the link with an independent read to test dereferencing. An embedded resource already contains data.

## Prompts and completion

The direct prompt accepted `audience=ci`. A missing or unknown argument produced HTTP 400 and `-32602` directly, HTTP 200 and the same RPC error through the service portal. Validate both layers before deciding an operation succeeded.

A separate rich prompt required a variant. Direct Inspector on both versions preserved four distinct messages in user, assistant, user, assistant order. An invalid variant failed upstream with `-32602` and CLI exit 5. In a separate server response the third role was `developer`. The client rejected `messages[2].role` with exit 1. That distinction localizes the failure to response validation.

| Test | Direct | Portal |
| --- | --- | --- |
| Prompt reference `audience=c` | `ci` | HTTP 404, `-32601` |
| Resource template reference `color=b` | `blue` | HTTP 404, `-32601` |
| Unmatched prefix for each | Empty candidates | Same error as matching prefix |

The portal completion results repeated with both authentication methods. Inspector CLI displayed real candidate responses. Inspector Web exercised both versions by typing the prefix, selecting the option and fetching the prompt or resource. Legacy fetched two prompt pages automatically. With one-page-at-a-time enabled on modern, the UI showed one item plus more, then two after loading the second page. The button disabled and the second prompt returned its marker. Observe request counts alongside UI state since automatic and manual fetches can overlap.

## Catalog changes and subscriptions

The [2026 subscription probe](fixtures/core/stop_probe.py) used `subscriptions/listen` with URI filters in `notifications.resourceSubscriptions`. The legacy method is `resources/subscribe`. Count the operation on the wire even if a CLI uses the older command name for both versions.

Look for `notifications/tools/list_changed`, `notifications/prompts/list_changed`, `notifications/resources/list_changed` and `notifications/resources/updated`. Only the last of these identifies an updated resource by URI.

On December 17, first open three direct subscriptions and wait for acknowledgement. Include all three list filters and a known resource on one, an unknown URI alone on another and the known URI alone on the third. Use a separate call to change actual content and list membership.

| Subscription | Independent observation |
| --- | --- |
| All filters | Tool, prompt and resource list changes plus the single URI update. IDs matched acknowledgement and termination. New lists and the reread showed the new revision. |
| Unknown URI | Excluded at acknowledgement, no updates. |
| Known URI only | Exactly one resource update. |
| Service portal | Acknowledged only tool list changes. No further signal in about five seconds. A resource reread showed revision 1 → 2 and the prompt returned revision 2. |

A change to the upstream catalog is distinct from changing the portal's own registration. A short quiet window cannot establish indefinite staleness. A separate direct Inspector subscription received the URI event and the reread advanced from revision 0 to 1.

### Does a notification cause a refresh?

Inspector terminal, modern connection, separate profiles, private list TTL 60 seconds. Start with a common and an old tool. Replace the old one, then count requests for 1.7 seconds before reconnecting.

| Setting | Correct subscription tag | Mismatched tag on the same isolated stream | Silent control |
| --- | --- | --- | --- |
| Default | 0 | 0 | 0 |
| `autoRefreshOnListChanged=true` | 2 | 2 | 0 |

Reconnect retrieved the new list in all cases. The old name already failed an independent call. The tag variation tests refresh behavior on one connection and cannot establish anything about authorization across accounts.

In Inspector Web over local stdio, changing the resource list from Blue to Amber caused a second list request after 321 ms with automatic refresh enabled. With the default setting, **List updated** appeared but Blue remained until manual refresh 9.112 seconds later. Record the notification, the second request and the changed display as separate observations.

## Reproduce and extend

Run the [local completion test](testing.md), then use the [fixtures](fixtures/README.md) for direct product checks. Compare the [progress and cancellation controls](cancellation.md) before interpreting a missing intermediate update. For a product connection, test its own prompt selector and resource browser as described in the [client comparison](compatibility.md).

Sources include the [2026 specification](https://modelcontextprotocol.io/specification/2026-07-28), [Inspector test servers](https://github.com/modelcontextprotocol/inspector/blob/main/docs/test-servers.md) and the private [user OAuth comparison](https://github.com/risu729/techo/blob/373bb45/ref/research/mcp-core-owner-oauth-2026-12-17.md).
