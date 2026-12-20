# Managed browser login and release boundaries

December 21, 2026 JST. This review compares the Pateat and Recludat source
trees with the proposed [Lustret runtime](lustret.md). No live vault or
signed managed release was used.

## What exists

| Repository | Verified behavior in the pinned source | Missing for a managed browser |
| --- | --- | --- |
| [Pateat](https://github.com/risu729/pateat/blob/5e4411fe3c292f4f15e23b2a496dd28daac04b8a/docs/adr/0093-recludat-managed-vault.md) | A [single-connection adapter](https://github.com/risu729/pateat/blob/5e4411fe3c292f4f15e23b2a496dd28daac04b8a/apps/extension/src/vault/recludat.ts#L123-L202) accepts an injected client. The ordinary extension still uses its local connection. | A managed build, host integration, trusted context and settings, aggregation across enabled connections and the real transport. |
| [Recludat](https://github.com/risu729/recludat/blob/3437ed91e35f8d35548443c55e89f31d9cfb500c/workers/vault/index.mjs#L60-L103) | The managed exchange uses a test-supplied control binding. The [production config](https://github.com/risu729/recludat/blob/3437ed91e35f8d35548443c55e89f31d9cfb500c/workers/vault/cloudflare.config.ts) does not supply that binding. The separate [management read](https://github.com/risu729/recludat/blob/3437ed91e35f8d35548443c55e89f31d9cfb500c/workers/vault/account.mjs#L77-L117) can refresh a connected account. | Connect the Pateat entrypoint to the protected account, refresh and revocation checks. Keep its caller and operations distinct from the management interface. |
| Lustret | The [runtime](runtime.md), [profile](persistence.md) and [file](files.md) studies used synthetic data. | Verify the signed extensions, constrain the guest, establish a new run and allow only the expected extension to use the private transport. |

Pateat owns account selection and filling. Recludat owns the connection
and performs operations on secret material. Lustret should expose browser
operations to callers. It needs neither the management MCP tools nor an
owner enrollment flow.

## Startup and subsequent reads

One design to evaluate is a single-use grant **on every controlled Chrome
launch**, including a restored profile. Associate it with the owner, run,
approved extension identity and build, connection and a short expiry.
The profile itself conveys no grant. Keep normal browsing and restored
network activity paused until readiness is verified.

A possible delivery mechanism is
[Chrome Native Messaging](https://developer.chrome.com/docs/extensions/develop/concepts/native-messaging).
It uses process stdin and stdout. It does not require a stdio MCP endpoint.
A managed-only host would need a fixed extension ID, a protected system
installation, [user host overrides disabled](https://chromeenterprise.google/policies/native-messaging-user-level-hosts/)
and a way to exclude other local callers. A Container intercept or an
extension origin alone cannot authenticate the process. Check whether the
required isolation is achievable before adding this permission.

Redeem the grant once at a fixed, private destination. Disallow redirects,
cookies and caching. Bound each request by purpose and connection. Keep
short-lived run credentials in privileged memory or restricted
[session storage](https://developer.chrome.com/docs/extensions/reference/api/storage).
Test concurrent redemption, lost replies, extension service worker restarts,
reloads, revoked builds and snapshot recovery. A failed bootstrap must
invalidate the old grant. Never include a grant in arguments, logs, the
image or the saved profile. This design assumes a trusted guest and publisher.

A startup grant says nothing about current vault contents. Exercise an edit
from a second client while the browser stays open. The next selection must
observe the edit. Recheck the connection, generation, policy, attempt,
destination, tab, frame and top-level document before releasing a result.
Test [remaining browser integration cases](https://github.com/risu729/pateat/blob/5e4411fe3c292f4f15e23b2a496dd28daac04b8a/docs/architecture.md#L581-L584),
including changed submission origins and related-origin passkeys. Test edits
between discovery and use, loss of sync, pause, lock, logout,
key changes and revocation. Reject stale choices even after an observed
A → B → A transition. A fresh account read for each lookup and another
before use are candidates. Set the cost and freshness targets from tests
before introducing a cache. Do not make automatic refresh depend on a
browser restart.

Fetch settings and recipes independently of vault data. A named browser
profile does not choose the settings identity. Keep exclusions, defaults,
quarantine, manual locks, pauses and policy changes effective during a run.
Avoid copying interactive device credentials or Access cookies. If any
required connection or policy is missing, stop automatic fill. Never
silently select another account.

## How much data does selection need?

Authorization for the connected vault and the amount transferred on one
lookup are independent decisions. The [current client](https://github.com/risu729/recludat/blob/3437ed91e35f8d35548443c55e89f31d9cfb500c/client/connection.mjs#L40-L74)
collects every metadata page for a connection. Pateat checks a catalog
during selection and checks again before use. Secret results are requested
individually. The [provider](https://github.com/risu729/recludat/blob/3437ed91e35f8d35548443c55e89f31d9cfb500c/workers/provider.mjs#L68-L69)
selects up to 64 items. The [exchange](https://github.com/risu729/recludat/blob/3437ed91e35f8d35548443c55e89f31d9cfb500c/workers/vault/operations.mjs#L35-L107)
limits the sum of encoded item metadata to 1 MiB per page and replies to
2 MiB in UTF-8. Its [parser](https://github.com/risu729/recludat/blob/3437ed91e35f8d35548443c55e89f31d9cfb500c/workers/wire.mjs#L27-L30)
checks 8,192 UTF-16 code units for the request and 131,072 for the separate
assertion input. The [Rust client](https://github.com/risu729/recludat/blob/3437ed91e35f8d35548443c55e89f31d9cfb500c/crates/credential-client/src/lib.rs#L235-L241)
also checks an 8,192-byte request limit when correlating a reply. Enforce
transport byte limits independently. Advance by actual page length. Require a single key and data generation, no omissions or duplicates
and a complete response for every relevant connection. In a mixed vault,
the [current provider](https://github.com/risu729/recludat/blob/3437ed91e35f8d35548443c55e89f31d9cfb500c/workers/provider.mjs#L38-L56)
can report unsupported records to management while refusing an incomplete
Pateat catalog.

In one [hosted synthetic trial](https://github.com/risu729/recludat/blob/3437ed91e35f8d35548443c55e89f31d9cfb500c/docs/research/cloudflare.md#L46-L60),
1,024 items took 16 pages and 549 ms, followed by 29 ms for the last field.
This excludes the complete managed extension flow. At 10,000 items, two
full scans with 64 items per page plus one lookup require 315 internal exchanges.
That calculation does not prescribe 315 provider syncs.
Smaller pages, more connections and re-selection can increase that number.

The full catalog remains the accepted contract in ADR 0093. A change would
need a decision in both projects. Use the current path as a correctness
reference when comparing a bounded set of
candidates or an index of one verified generation. Prove that a discarded
record cannot affect the result before accepting a smaller response. Test
equivalent domains, URI modes, duplicates across connections, exclusions,
manual choices, linked fields, additional form fields, stale documents,
an RP ID without a matching login URI, conditional WebAuthn and an expiring
TOTP. Compare candidate sets, order, selected account and refusal cases.
A partial search must never establish uniqueness. Measure the bytes,
round trips, end-to-end latency and memory for each design. The transfer
strategy remains open.

Keep selection handles and labels inside the extension. Return only the
needed value, current eligible code or bound assertion through the private
path. Verify RP ID, challenge, credential selection, origin, counter and
policy. Existing managed behavior allows a selected passkey without a
second prompt. Respect stricter user settings. UP and UV flags cannot certify approval
for an unrelated action. Compromise of the privileged extension or relay can
affect the entire connected vault even when individual transfers are small.
Never send vault keys, provider tokens, seeds or signing keys to the guest.
Page scripts and observers may still see values entered into a page.

## Automatic delivery without a cross-repository writer

The current [extension release workflow](https://github.com/risu729/pateat/blob/5e4411fe3c292f4f15e23b2a496dd28daac04b8a/.github/workflows/release.yml)
uses a release PR and publishes a ZIP and checksums. The
[release procedure](https://github.com/risu729/pateat/blob/5e4411fe3c292f4f15e23b2a496dd28daac04b8a/docs/delivery.md#L301-L337)
distinguishes release authorization from routine PR merging. A ZIP alone
cannot establish the managed extension's signed ID or its update path.

The target is automatic adoption after verification for both extension and
browser updates. This is a proposed division of responsibilities.

1. Pateat builds a versioned managed artifact from checked sources.
   Bind the digest to the tested commit. Sign in an isolated release
   environment without executing arbitrary PR code there. Publish the
   signed CRX, version, stable ID, compatibility requirements, digest,
   provenance, notices and corresponding source before the release becomes
   immutable. Choose whether managed releases share the regular release
   trigger or have an independent version series.
2. Lustret reads published artifacts with no write access to Pateat.
   Verify the publisher, signature, expected ID, digest and allowed
   permissions. Build pinned Chrome Stable images separately. Check the
   browser, browse extension and relay, Pateat, wire protocol, settings
   format and profile compatibility as a combination. Do not propagate an
   untested release through an unrestricted update URL.
3. Exercise [Linux signed distribution](https://developer.chrome.com/docs/extensions/how-to/distribute/host-on-linux)
   and policy installation on new and restored guests. Verify pairing,
   startup, automatic login, live changes, negative isolation cases,
   rollback, extension update timing and failure handling. Atomically
   select a passing set for new runs. Keep running guests pinned or drain
   them if a security floor changes. Check restored extensions before
   enabling general traffic.
4. Keep a previous compatible, non-revoked set for recovery. A CRX rollback
   may require republishing the last known good source with a higher
   version. Never roll back a revocation floor or restore incompatible
   state. Stop when no verified set remains.

The release trigger, discovery mechanism, signing setup, compatibility
window, cadence and recovery thresholds still need decisions. Consult the
[distribution study](https://github.com/risu729/recludat/blob/8b42c4415949c956a44bedced03027ed4284a72c/docs/research/recludat-distribution.md)
for historical alternatives. Recheck licenses of the exact combination
under the [public repository policy](../../development/licensing.md).

[Browser research](./)
