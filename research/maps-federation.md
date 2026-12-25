# Can a Worker call Google Maps MCP without an API key?

**Yes for one tested tool.** On 2026-12-17–18 JST a deployed Cloudflare Worker used a [Google Cloud federated credential binding](https://developers.cloudflare.com/workers/configuration/federated-credentials/google-cloud/) for a dedicated service account. A fixed call to `resolve_names` succeeded. Listing tools had already succeeded anonymously, so the list was a poor authentication test.

## Controls

All calls used the official [Maps endpoint](https://mapstools.googleapis.com/mcp). The synthetic input was a public station name.

```json
{"queries":[{"text":"Tokyo Station"}],"regionCode":"JP"}
```

| Path | Request | Observation |
| --- | --- | --- |
| Anonymous external client | initialize, 2025-06-18 | 200, StatelessServer and tools capability |
| Same client | tools/list | 200, six names |
| Same client | tools/call | 403, tool error, no resolved place |
| Worker with deliberately nonexistent identity provider | binding fetch | Configuration was accepted but runtime reported `gcp_identity_provider_invalid` |
| Same Worker, ordinary fetch | tools/list | 200, same six names |
| Dedicated deployed identity, no inbound test authorization | probe request | 404 |
| Authorized control using binding | list followed by resolve_names | Both HTTP 200, no RPC or tool error, one result with a place ID and high confidence |

The six listed names were `compute_routes`, `lookup_weather`, `resolve_maps_urls`, `resolve_names`, `search_along_route` and `search_places`. Only the fixed name-resolution tool was exercised. A successful service identity does not establish delegated access to a user's Workspace data, interactive approval support, quota suitability or authorization for other tools.

## Reproduction boundary

[Worker](mcp/fixtures/auth/maps.mjs) · [configuration template](mcp/fixtures/auth/wrangler.example.jsonc) · [private experiment](https://github.com/risu729/techo/blob/373bb45/ref/research/cloudflare-worker-google-maps-wif-test-2026-12-17.md)

The saved template is disabled. The original deployment used the Workers Scripts API. These files are an adaptation and have not been redeployed. Use an authorized disposable environment with approved identity and cost limits.

1. Record existing API enablement. Create the test Worker without a public route and read back the immutable script identity. A name or a changing build ID does not identify that script.
2. Isolate the test pool and provider. Verify the documented issuer, provider-specific audience and subject mapping. Scope the trust condition to that single immutable Worker and deployed execution. Grant only the test subject time-limited use of a dedicated service account. Check Maps, IAM, STS and IAM Credentials requirements separately.
3. Use only the Maps tools scope. Configure a short expiry and a fresh synthetic admission secret. Keep the raw value outside code and logs. The probe fixes its destination and request and does not forward caller-supplied credentials or follow redirects.
4. Test refusal before the positive control. Check HTTP, JSON-RPC and tool status independently, then check the result cardinality and presence of a place ID. Do not log the whole response.
5. Disable the endpoint, remove the disposable Worker and verify absence. Reconcile temporary grants, provider, pool, service account and newly enabled APIs against the baseline. Deleting a provider need not invalidate every token already issued. Review any unexpected plan drift before cleanup.

A production gateway would need its own caller policy, argument schemas, size limits, attribution, quotas, telemetry redaction and rollback. A [federated binding](https://developers.cloudflare.com/changelog/post/2026-12-16-federated-credential-bindings/) keeps provider credentials away from handler code while still granting an API capability. An OIDC token binding exposes a short-lived assertion to the code. Neither establishes which end user approved an operation.

### Exact test configuration

The original trust condition required `assertion.sub == 'worker:<immutable-id>' && assertion.execution == 'deployed'`. The mapping was `google.subject=assertion.sub` and the single subject had a temporary `roles/iam.workloadIdentityUser` grant on the test service account. The scope was `https://www.googleapis.com/auth/maps-platform.mapstools`.

For the controlled POST to `/control`, the original test used 32 random bytes represented by 64 lowercase hexadecimal characters. Hash that **text without a newline**, encode the SHA-256 digest as hex and configure `PROBE_SHA256`. For a disposable project, copy the edited example to `wrangler.jsonc` next to `maps.mjs` or specify the file explicitly with `--config`. Check the account and Worker name before any remote command. If supplying that binding as a Worker secret, remove the placeholder of the same name from the example configuration’s `vars` first. The designated request header carries the original text. Do not reuse it or send it upstream. The example expiry is intentionally in the past.

Cleanup exposed a second failure mode. An exact comparison stopped on refreshed `actor_providers` and `oidc` fields. [A separate diagnostic](https://github.com/risu729/infra/pull/378) showed absent actors, audiences and inline keys represented as empty, with unchanged issuer, empty discovery and matching remaining fields. That observation is specific to the compared provider. It does not authorize ignoring trust-policy drift or assuming deletion succeeded.

The subsequent cleanup demonstrated an independent API dependency. Simultaneous disablement stopped part way through because IAM depended on IAM Credentials. After checking actual state, [PR 383](https://github.com/risu729/infra/pull/383) retained IAM Credentials and disabled IAM first. [PR 384](https://github.com/risu729/infra/pull/384) removed the remaining IAM Credentials API separately. Cascade remained disabled. The final plan was empty and the enabled API inventory returned to the baseline.

[Limiting the cost of Google Maps MCP](../tools/google-maps-mcp.md)
