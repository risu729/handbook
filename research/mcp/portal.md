# Portal authentication and catalog refresh

A client connects to the portal. The portal separately connects to each upstream. A third question determines whether a user sees the resulting tools in a particular chat. These layers failed independently in the December tests.

## Registration, identity and redirects

On December 17, 2026 JST, a dedicated [Cloudflare MCP Portal](https://developers.cloudflare.com/cloudflare-one/access-controls/ai-controls/mcp-portals/) connected to seven synthetic upstreams. Each offered a read-only check that verified the incoming authentication method and returned a fixed, non-sensitive marker. Service authentication and browser OAuth were tested separately.

For the client-to-portal hop, a 401 directed the test client to protected resource metadata and from there to the authorization server. That server advertised dynamic client registration (DCR). The test did not see a positive Client ID Metadata Document (CIMD) advertisement on this hop. The user OAuth path exercised registration, S256 PKCE, state checking, a resource indicator and a fixed loopback redirect.

On the upstream hop, an isolated issuer accepted only the intended client metadata documents. It compared the document's client ID and redirect list with the actual authorization request. Three settings were varied independently.

| Dimension | Variants | Question |
| --- | --- | --- |
| Client identification | CIMD, DCR, manually registered client | How does the issuer identify the portal? |
| Credential owner | Administrator or individual user | Whose authorization is available for the upstream request? |
| Callback | Shared or specific to the portal | Where does the browser return? |

A shared callback can coexist with per-user consent. A successful DCR exchange on the first hop says nothing about the choice on the second.

### First configuration

| Upstream condition | User OAuth after consent | Service authentication |
| --- | --- | --- |
| No upstream authorization header | Passed | Passed |
| Fixed synthetic bearer | Passed | Passed |
| Two synthetic headers, no authorization header | Passed | Passed |
| Both CIMD and DCR, administrator authorization, shared callback | CIMD selected. A refreshed credential worked. | Passed |
| CIMD only, individual user, portal callback | Passed | Absent from list |
| DCR only, individual user, portal callback | Passed | Absent from list |
| Pre-registered client, individual user, shared callback, `client_secret_post` | Passed after first consent | Absent. Calling by name returned `-32602`. |

The interactive user went from four to seven working checks after consent. The service client could call only the four that required no personal authorization. The same access conditions on the upstreams did not supply a missing user grant.

### Swap the credential owner

Move the dual-mode issuer to per-user authorization with a shared callback. Move the CIMD-only and DCR-only issuers to administrator credentials. Interactive access again worked for all seven. Service access now worked for five, excluding the dual-mode and manually registered clients. The difference tracked credential ownership.

A further test used DCR with a shared callback and fresh individual consent. It succeeded. After switching another issuer back to individual credentials, the UI still said connected and seven entries appeared, yet one call failed. The next connection screen requested authorization. Reauthorizing that upstream restored all seven. The cause was unresolved. When testing a callback change, obtain a fresh test grant instead of assuming the old grant exercises the new redirect.

The controlled issuer rejected unregistered redirects, wrong PKCE, wrong resource, code reuse and reuse of a rotated refresh token. Declining consent returned `access_denied`. After revocation a direct request returned 401. An upstream issuer test cannot establish immediate invalidation of an already-issued downstream access token. Separate refresh, revocation and access-token expiry in a repeat.

## Machine credentials on a direct connection

On December 18, Node 26.15.0 and the TypeScript client v2.5.0 exercised `ClientCredentialsProvider` with `StreamableHTTPClientTransport` on two loopback TLS endpoints. The temporary CA was trusted only by the test process. No human consent UI ran.

| Condition | Observed result |
| --- | --- |
| No credential | MCP 401 with a protected resource metadata pointer |
| Matching issuer, resource and explicit read scope | `client_secret_basic`, `client_credentials`, short-lived bearer and successful tool call |
| Mismatched expected issuer | Rejected before any token request |
| Incorrect synthetic secret | `invalid_client` on the original request and one SDK retry |
| Incorrect scope or resource | HTTP 400, `invalid_scope` or `invalid_target` respectively |
| Wrong audience or expired bearer | HTTP 401 |
| No authorization endpoint in issuer metadata | SDK rejected metadata before requesting a token |

As a diagnostic, adding an unused local authorization URL to the otherwise identical metadata allowed the flow to finish. The test counted zero hits on that URL. Compare [RFC 8414 §2](https://www.rfc-editor.org/rfc/rfc8414#section-2) and [SDK issue 3033](https://github.com/modelcontextprotocol/typescript-sdk/issues/3033). Recheck the installed SDK before drawing a conclusion about a newer release.

The portal's observed issuer metadata did not advertise this grant. Cloudflare Service Auth uses a different mechanism. The trial also excluded enterprise-managed authorization because there was no suitably isolated tenant and trust relationship. No content-policy or DLP conclusion follows from these authentication tests.

## Changing the selected servers

On December 18, the test used an isolated portal and two synthetic servers. A returned structured 42. B returned a separate control marker. Each had already passed an independent direct call. Track the server-selection state, the catalog visible to the client and the server that actually receives a call.

| ChatGPT Business Instant Web in Chrome | Selection | Runtime behavior |
| --- | --- | --- |
| Initial OAuth choice | A only | A returned 42. |
| Same conversation after disabling A and enabling B | B only | B missing. Old A still selectable, rejected at the portal. No upstream A invocation. |
| New conversation, same app and grant | B only | Same stale catalog and rejection. |
| Refresh tools on that app, then another conversation | B only | B appeared and returned its marker. A disappeared. No reauthentication. |

Aggregate request deltas confirmed two successful portal calls, one per upstream, and two failed portal calls that reached neither upstream. The upstream version reported by B did not identify the downstream protocol.

**Dot root.** On an existing connection, disabling only the synthetic core changed a previously callable entry to `-32001` unknown tool. Re-enabling it restored the same call without reconnecting. This proves runtime availability changed. It does not demonstrate discovery of a new entry.

**Muse.** A selection made in one session did not persist into the next. In a separate regular Chrome tab the client reported that the selection operation was outside its allowlist and the positive control was unavailable. No wire capture established a portal rejection.

**Duet Scheduled.** A connector marked as needing reconnection had only the core selected. Reconnecting and verifying the additional suite selection made both its regular inspection tool and resource files visible. A strict native skill search was still unsuccessful. The test restored and independently rechecked the original selection.

## Operating a portal

Observed in November and December 2026.

**A lost upstream sign-in.** The portal lost its sign-in to one upstream several times without a known cause. Neither a sign-in per user nor one shared administrator credential prevents this. `portal_list_servers` still showed the server as enabled. The tools were missing or answered "requires re-authentication". The same message also appeared for a single call that the grant probably did not cover, while other calls kept working. Try a simple read and check the server status before signing in again. A new sign-in replaces the grant, and with a shared credential it does so for every client.

**Dynamic client registration.** A portal prefers CIMD [when the upstream offers it](https://developers.cloudflare.com/changelog/post/2026-12-15-mcp-portals-cimd/). On December 24, Cloudflare Access as the authorization server advertised a registration endpoint and no CIMD. Keep DCR enabled for servers behind Access until that changes.

**Changing the URL of a server.** Provider 5.30.0 replaces the server, which would drop its OAuth setup. Register a second server and switch over instead.

**A new hostname.** A new portal answered with error 1014 for about a minute and then normally.

**New tools.** Several clients kept an old tool list. In three cases, the tools appeared after reconnecting or in a new session. ChatGPT needed **Refresh tools**. In the one case where it was tried, turning the server off and on in the old session did not help.

**Many tools.** On November 28 an automation started by a webhook reported exactly 150 tools where another client listed more, and a tool that it needed was missing. This looks like a limit of 150 in that client, but no document confirms it. On December 8 an interactive session of the same product listed more than 150. Count the tools before adding a server, and test the entry point that will use them.

**Tools for apps only.** A tool with `_meta.ui.visibility` set to `["app"]` counts in the portal's list, but clients do not offer it to the model. On December 8 this explained why a client listed one tool fewer than the portal.

## Historical comparison

Track the user identity, Access sign-in session, authorization of each client connection and reuse of an upstream OAuth grant separately. An existing Access session can simplify sign-in while a new client still needs consent. A management API setting cannot demonstrate that a token refreshed or that two clients reused the same upstream grant. Check both connections and observe the upstream operation independently.

On November 11 an earlier portal test with manual, per-user OAuth reused an upstream authorization across existing Claude and ChatGPT connections. It surfaced ordinary tools and read the skill body as a resource. Both versions of the extension-level Skills and Events requests returned method not found without reaching the upstream. The December [Skills tests](skills.md) subsequently retrieved manifests and verified both files through an isolated portal. These dates, registrations and paths differ. Re-run a known manifest before treating the older result as current.

A separate connector inventory compared first-party integrations with public MCP endpoints. Matching endpoint URLs did not guarantee matching visible tools. Even the reported Calendar tool counts differed across two clients. Inventory from a model's answer was treated as a lead. Compare actual schemas, permissions and one harmless operation per required capability before replacing an integration.

[Authentication experiment](https://github.com/risu729/techo/blob/373bb45/ref/research/mcp-portal-synthetic-auth-2026-12-17.md) · [Selection experiment](https://github.com/risu729/techo/blob/373bb45/ref/research/mcp-portal-owner-catalog-grant-2026-12-18.md) · [Notification controls](core.md)
