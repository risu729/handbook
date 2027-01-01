# Putting a WAF in front of public services

**Everything that can be reached from the internet goes behind a web application firewall (WAF).** The owner decided this on 2027-01-01 at 09:49 UTC.

That includes small services such as a status page or a webhook receiver. If something cannot go behind a WAF, ask the owner before exposing it.

With Cloudflare, the WAF checks only [HTTP traffic that passes through its proxy](https://developers.cloudflare.com/dns/proxy-status/).

- **Proxy the DNS record.** A DNS-only record sends visitors straight to the server, without the WAF.
- **Close the direct route to a server.** Anyone who knows its IP address can go around the proxy. Use [Cloudflare Tunnel](https://developers.cloudflare.com/tunnel/), or [restrict who can connect to the server](https://developers.cloudflare.com/fundamentals/security/protect-your-origin-server/).
- **Serve Workers from your own zone.** The rules of a zone do not apply to `workers.dev`. Turn off both the [`workers.dev` URL](https://developers.cloudflare.com/workers/configuration/routing/workers-dev/) and the preview URLs, because turning off the first does not disable the others.
- **Keep the managed rules on.** Zones on the Free plan get the [Free Managed Ruleset by default](https://developers.cloudflare.com/waf/get-started/#before-you-begin). On a paid plan, turn on the Cloudflare Managed Ruleset as the same guide describes. The service still needs its own authentication and input checks.

## Checking a hostname

Whoever adds a public hostname checks it once it is live. Send a normal request, then one with a Log4j attack string, which the Free Managed Ruleset blocks:

```sh
curl -sS -o /dev/null -w '%{http_code}\n' https://app.example.com/
curl -sS -o /dev/null -w '%{http_code}\n' -A '${jndi:ldap://waf-test.invalid/a}' https://app.example.com/
```

The second request must return 403 and the first must not. If both return 403, something else may be refusing them. Look for the blocked request in [Security Events](https://developers.cloudflare.com/waf/analytics/security-events/) instead.

[Single Redirects run before the WAF](https://developers.cloudflare.com/ruleset-engine/reference/phases-list/), so a URL that one of them matches returns the redirect to both requests. Check a URL that is not redirected, if the hostname has one.

Do not judge by the API. On 2027-01-01, zones on the Free plan reported `off` for the old `waf` setting and returned HTTP 404 for the `http_request_firewall_managed` entry point. A hostname in one of them still blocked the test request.

[Security](./) · [Handbook](../../)
