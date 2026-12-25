# Limiting the cost of Google Maps MCP

The [Maps Experience agent tools](https://developers.google.com/maps/ai/maps-experience-agent-tools), formerly Maps Grounding Lite, are an MCP server at `https://mapstools.googleapis.com/mcp`. It accepts an API key in `X-Goog-Api-Key` or OAuth. Prices and quotas below were read between 2026-12-06 and 2026-12-08. Check the [usage page](https://developers.google.com/maps/ai/usage-and-billing) and the [price table](https://developers.google.com/maps/billing-and-pricing/pricing) again.

| Requests | Free each month | After that |
| --- | --- | --- |
| Essentials | 10,000 | USD 7 per 1,000 |
| Pro, for a request that uses a Pro option | 5,000 | USD 14 per 1,000 |
| `resolve_names` and `resolve_maps_urls` | Not charged | Not charged |

The MCP client picks the options of a call, and every `search_along_route` request is Pro. Assume that any billable call can be Pro.

## Set a daily quota

Billing does not stop at the free amount, and a budget only sends alerts. Google names [a lower daily quota](https://developers.google.com/maps/billing-and-pricing/manage-costs) as the hard limit. The daily quota of each method was unlimited by default.

The free amount counts for the whole billing account, while a quota counts for one project and one method. The API also has a `ResolveText` method that is not an MCP tool and is missing from the usage page. Limit it too, because it may be billable. With five methods, for example, 25 calls a day each make at most 3,875 calls in a 31-day month. That stays below the smaller free amount if no other project uses these products.

In the Google provider, set `google_cloud_quotas_quota_preference`. Two details matter:

- Lowering an unlimited quota trips a safety check. Set `ignore_safety_checks` to `QUOTA_DECREASE_PERCENTAGE_TOO_HIGH`, and add `QUOTA_DECREASE_BELOW_USAGE` for a decrease on a busy day.
- [Removing the resource leaves the quota in place](https://github.com/hashicorp/terraform-provider-google/blob/v8.12.0/google/services/cloudquotas/resource_cloud_quotas_quota_preference.go#L639-L646). To lift the limit, apply `preferred_value = -1` first.

## Handle the key

Restrict the key to `mapstools.googleapis.com`. To replace it, create the new key next to the old one, switch the client, make a real call through the client and only then delete the old key. A list of tools proves nothing, because [listing works without a key](../research/maps-federation.md#controls). `resolve_names` is a free test call.

[Calling the server without a key](../research/maps-federation.md) · [Tools](./) · [Handbook](../)
