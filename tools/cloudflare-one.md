# Sites that reject Cloudflare WARP

Some sites refuse traffic from Cloudflare's addresses. These notes cover how to find the hosts involved and how to send them another way. They were collected between 2026-11-30 and 2026-12-25 with the Cloudflare One Client. The exit was tested on Windows. The limits of Split Tunnel are [documented by Cloudflare](https://developers.cloudflare.com/cloudflare-one/team-and-resources/devices/cloudflare-one-client/configure/route-traffic/split-tunnels/#domain-based-split-tunnels).

## Finding the hosts

Gateway cannot list the rejecting sites by itself when it does not decrypt TLS. Most of them answer with a 403 page or a challenge inside TLS, which looks like any other session in the logs. Many `originError` results are no sign either. The hosts with the most of them belonged to services that worked.

Start from a report with the site and the time. These GraphQL datasets show the other hosts that the device used then, such as a CDN or a login host.

| Dataset | Content | Limit seen |
| --- | --- | --- |
| `gatewayL4SessionsAdaptiveGroups` | Host name of each TLS session per device | 31 days |
| `gatewayResolverQueriesAdaptiveGroups` | DNS queries | 31 days |
| `cf1GatewayNetworkSessionRawGroups` | Close reason and bytes per session | 3 hours per query |

Confirm the cause by sending the same device through another exit. Compare over IPv4 only, for example with `curl -4`, if the two exits treat IPv6 differently.

## Sending a host another way

**Split Tunnel exclude.** The traffic leaves WARP, and DNS policies still apply.

- `example.com` matches only that host, not `www.example.com`.
- The client builds the exclusion from DNS answers. A cached answer or a browser's own secure DNS bypasses it.
- On mobile it is built when the tunnel starts, and a wildcard needs a wildcard DNS record.
- Excluding a host on a shared CDN also excludes other sites on the same addresses.

**Hostname route to your own tunnel.** Gateway answers the DNS query with an address, by default from `172.64.128.0/20`, and sends the traffic to the connector, which resolves the name again. Split Tunnel must not exclude that range. A route of the type **Hostname and subdomains** [covers every level below the name](https://developers.cloudflare.com/cloudflare-one/networks/connectors/cloudflare-tunnel/private-net/cloudflared/connect-private-hostname/), and `*.example.com` is saved as `example.com`. A client that resolves the name elsewhere skips the route. A site behind a CDN is then served from an edge near the connector, which can be slower.

## Using a tunnel as an exit

A separate virtual network with the routes `0.0.0.0/0` and `::/0` to a tunnel sends the traffic of a client that selects it through the connector, except Split Tunnel exclusions and more specific or hostname routes. IPv4, IPv6, HTTP/3 and `ping` worked on Windows.

- Switch with `warp-cli vnet <ID>`. The name of the network was refused with `Invalid Virtual Network ID provided`.
- The routes also match private addresses that the Split Tunnel settings leave in WARP. Block private ranges on this virtual network in Gateway, or the client reaches the network behind the connector. Block them at the connector too.
- The connector needs IPv6 of its own for `::/0`. Without that route, IPv6 keeps leaving through Cloudflare.
- There is no automatic fallback. A client on this network has no internet while the connector is down.

[Tools](./) · [Handbook](../)
