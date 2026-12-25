# Limiting which Workers may call a Worker

A [service binding](https://developers.cloudflare.com/workers/runtime-apis/bindings/service-bindings/) does not prove who is calling. The calling Worker declares it in its own configuration, and the receiver does not confirm it. A header that the caller sets proves nothing either. "Reachable only through a service binding" says how a call arrives, not who sent it.

**A Worker that should answer only certain Workers checks the caller's [OIDC token](https://developers.cloudflare.com/workers/configuration/federated-credentials/oidc-tokens/).** The owner decided this on 2026-12-25 at 10:13 UTC. Cloudflare signs the token, and its [`sub`](https://developers.cloudflare.com/workers/configuration/federated-credentials/oidc-identity/) names the Worker that asked for it.

1. **Caller:** add an `oidc_tokens` binding whose audience names the receiver and the permission, such as `example-vault/read-v1`. Send a new token with each call and never log it.
2. **Receiver:** verify the signature with the account's published keys, and the issuer, algorithm, exact audience and expiry. Require `execution` to be `deployed`. Compare the whole `sub` with `worker:<ID>` of each allowed Worker, because a preview has the same beginning. Refuse the call if anything fails, also when the keys cannot be read.
3. **Place the check where the work is done.** If a Durable Object holds the data or does the work, check in the object. Another Worker can [bind to its class with `script_name`](https://developers.cloudflare.com/workers/wrangler/configuration/#durable-objects) without passing through your entrypoint.
4. **Hide helper methods.** Over RPC, a caller can call [every method and getter that the class declares](https://developers.cloudflare.com/workers/runtime-apis/rpc/visibility/) in a `WorkerEntrypoint` or `DurableObject`, so a helper that runs after the check can also be called without it. TypeScript's `private` does not prevent this, because it is gone at run time. Give anything a caller must not reach a name that starts with `#`.

[Recludat's check](https://github.com/risu729/recludat/blob/main/workers/caller.mjs) is an example. Use `props` for settings, such as which resource a binding is for, and the token to decide who may call.

Worker IDs are not secret, but a Worker that is deleted and created again [gets a new one](https://developers.cloudflare.com/workers/configuration/federated-credentials/oidc-identity/#find-your-account-id-and-worker-id). Let a release read the IDs of its own repository's Workers from Cloudflare. The ID of another repository's Worker is an [Actions variable declared in `infra`](worker-settings.md).

**No check is needed** if the Worker authenticates each request itself, for example with an Access token or a signed webhook, or if any Worker in the account may call it.

**Rolling it out:** first let the caller send the token while the receiver ignores it, then let the receiver require it. If one release deploys both Workers, use two releases.

**What this does not cover:** a credential that can deploy an allowed caller, and data in D1 or R2, which other Workers can bind directly.

[Secrets and settings of a Worker](worker-settings.md) · [Development](./) · [Handbook](../)
