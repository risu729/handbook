# Cloudflare with OpenTofu

These are findings from managing Cloudflare with provider 5.30.0 and OpenTofu 1.13.12, checked between 2026-12-20 and 2026-12-25 unless a date says otherwise. Read the [changelog](https://github.com/cloudflare/terraform-provider-cloudflare/blob/main/CHANGELOG.md) before relying on one with another version. See also [OpenTofu behavior that is easy to miss](opentofu.md).

## A clean plan can miss a difference

The provider does not read every field back. A plan without changes says nothing about these.

| Field | What to check instead |
| --- | --- |
| `auth_credentials` and `client_secret` of an MCP server | [They are not refreshed](https://github.com/cloudflare/terraform-provider-cloudflare/blob/v5.30.0/internal/services/zero_trust_access_ai_controls_mcp_server/model.go#L23-L24). Make a harmless request through the portal. |
| `is_default` of an Access group | [It is not refreshed](https://github.com/cloudflare/terraform-provider-cloudflare/blob/v5.30.0/internal/services/zero_trust_access_group/model.go#L20). Read the group through the API. |
| `host`, `zone_tag`, `enabled` and `lite` of a Web Analytics site | [They are not refreshed](https://github.com/cloudflare/terraform-provider-cloudflare/blob/v5.30.0/internal/services/web_analytics_site/model.go#L21-L24). Read the ruleset in the site response. See [issue 7548](https://github.com/cloudflare/terraform-provider-cloudflare/issues/7548). |
| Anything under `ignore_changes` | A change in the dashboard never becomes a planned action. Read the object itself. |

The order of a token's policies is hidden too. The provider sorts the live policies back into the order in the state, so read the token through the API to see the real order.

## Importing existing objects

Test an import without touching the account. Use a disposable local backend, invented IDs and a provider `base_url` on the loopback interface. The local server answers the documented GET requests and refuses every write. Then run `tofu validate` for schema conflicts and `tofu plan` with import blocks. This needs no Cloudflare credential.

| Object | Result |
| --- | --- |
| Access service token | The import leaves `client_secret_version` empty and the default is 1. The plan therefore proposes an update with an unknown secret and expiry. A narrow `ignore_changes` did not help. See [issue 7503](https://github.com/cloudflare/terraform-provider-cloudflare/issues/7503). |
| Access application that attaches an infrastructure policy by ID | Validation requires `connection_rules`, which require `include`, which conflicts with the ID. Leaving the policies out can [send an empty list](https://github.com/cloudflare/terraform-provider-cloudflare/blob/v5.30.0/internal/services/zero_trust_access_application/normalizations.go#L308-L312). Converting such a policy to a reusable one was refused by the API on 2026-11-11 with code 12130, because infrastructure applications do not support reusable policies. |
| Access application | Leave `enable_binding_cookie`, `options_preflight_bypass` and `auto_redirect_to_identity` out when the API returns `false`. An explicit `false` plans an update after the import. |
| Zero Trust organization with `service_token_inactivity` turned off | The import leaves `action` and `inactivity_threshold_days` empty, although the block requires them even then. This is the likely cause of a later failed update. Declare all three fields. |
| `cloudflare_list` | The import includes the items, and a changed item replaces the collection. Do not add `cloudflare_list_item` resources for the same list. |
| `cloudflare_r2_bucket_lifecycle` | It has no importer. Importing the bucket does not adopt its lifecycle rules. |

## Upgrading the provider

A new optional field without a default can plan an unwanted update. Version 5.29.0 added `dns64_enabled` to DNS locations. The API returned `false`, the configuration did not set it, and the plan proposed `false` to null. Declaring `false` removed the difference. This was on 2026-11-12, and version 5.30.0 gives the field a default of `false`. Before an upgrade, compare the schemas of the resource types in use and look for new fields that the API already returns.

Check what deletion does as well, because it changes between versions. Since 5.30.0, destroying `cloudflare_zero_trust_tunnel_cloudflared_config` resets the ingress rules and origin settings of a tunnel that stays. Deleting the local-domain fallback of a device profile still leaves the remote settings in place.

## Updating an account token

An update can end in `Provider produced inconsistent result after apply` although it worked ([issue 7547](https://github.com/cloudflare/terraform-provider-cloudflare/issues/7547)). The API answer to the update still held the policies from before it, and [the provider](https://github.com/cloudflare/terraform-provider-cloudflare/blob/v5.30.0/internal/services/account_token/custom.go) matched the new policies against that old answer.

1. Read the token's policies through the API right before the change. The order can differ after every update.
2. List the policies in the configuration in that order, with new policies at the end.
3. Move a policy that only gains a resource to the end. The apply still reports the error, because the provider matches this policy to its old self by effect and permission groups. At the end of the list, it does not also cause a reorder in the next plan.
4. Keep a policy whose permission groups change at its live position. The provider finds no match for it and takes the resources at the same position in the old answer. If step 3 would shift it, move an unchanged policy into the gap. For the live order A, B, C, D, where A gains a resource and B changes its permission groups, use for example D, B, C, A.
5. After the apply, read the token back and require a plan without a change to it. If the apply reported the error, do not repeat it before that check.

Against a mock API that answers with the previous policies, one run was clean in the live order and failed in the reverse order. A live update that followed these steps still reported the error, but the next plan was clean.

## Attaching a hostname to a Worker

`cloudflare_workers_custom_domain` was refused with HTTP 403 on 2026-12-25 for a token with Editor on that one Worker and Workers Routes Write on the zone. The resource calls another API than Cloudflare's CLI, and deployments through the CLI attached Custom Domains with the same two permissions in November 2026. Cloudflare's page [asks for these permissions](https://developers.cloudflare.com/workers/authorization/workers/#routes-and-custom-domains) and also says that Custom Domains [do not support per-Worker roles yet](https://developers.cloudflare.com/workers/authorization/workers/#limitations). `cloudflare_workers_route` with a proxied `cloudflare_dns_record` worked. The record also needs DNS Write on the zone. A token that only plans needs Workers Routes Read to read the route.

## Slow plans

- **Request rate.** Since 5.30.0 the provider sends 4 requests a second by default. For a few hundred resources, `rps = 20` cut the reads from 71 to 20 seconds. The API [allows 1,200 requests in five minutes](https://developers.cloudflare.com/fundamentals/api/reference/limits/) for each user, across all of their tokens, or for each account token. It then refuses calls for up to five minutes, so several plans in a row can reach the limit.
- **Long Gateway lists.** The time to compare a list grows with the square of its length. A plan without changes for several lists with a few thousand items used 237 seconds of CPU time on four cores in a test against a mock API. Leaving the lists out with `-exclude` cut a creation plan for a large configuration from 92 to 6 seconds. Read [what `-exclude` hides](opentofu.md#leaving-resources-out-of-a-plan) first.

## Differences that are not changes

Some fields change on every read. They appear as drift, with no planned action.

- `last_used_on` of an account token
- `last_synced` and `last_successful_sync` of an MCP server
- `days_until_next_rotation` of an Access key
- `connections` and `conns_active_at` of a tunnel. This one can also mean that another connector took over, so look at the live tunnel.

[Tools](./) · [Handbook](../)
