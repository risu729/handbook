# Workers Logs

**Keep [Workers Logs](https://developers.cloudflare.com/workers/observability/logs/workers-logs/) on.** To turn them off for a Worker, give the owner the reason and an alternative, and get approval first. The owner decided this on 2026-12-26 at 14:24 UTC. A Worker that only serves static assets has no code to log and needs no setting.

Turn them on in `cloudflare.config.ts` with `observability: { enabled: true }`. Do not leave the setting out: `cf` 1.4.0 then sends `enabled: false` on most updates of an existing Worker.

If only the query strings of request URLs are sensitive, keep the logs on and set `redactQueryString: true`. Cloudflare then removes them from logs and traces.

After approval, set `enabled: false` with a comment that gives the reason, and record the alternative and the approval in that repository.

[Development](./) · [Handbook](../)
