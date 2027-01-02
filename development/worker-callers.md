# Limiting which Workers may call a Worker

**By default, a Worker does not check which Worker is calling. Only a Worker that returns secrets, such as [Recludat](https://github.com/risu729/recludat), checks it.** Every Worker in the account belongs to the owner, so the check is worth its cost only where a wrong call would give a secret away. The owner decided this on 2027-01-02 at 05:31 UTC. It replaces the decision of 2026-12-25 to check in every Worker meant for certain callers only.

For example, Pateat's `FumiOffer` and `FumiLoginNotice` take in codes, sign-in links and sign-in notices and return no secret, so they do not check that fumi is calling.

A Worker that returns secrets needs no check of the calling Worker if it authenticates each request itself, for example with an Access token.

## Checking the caller

A [service binding](https://developers.cloudflare.com/workers/runtime-apis/bindings/service-bindings/) and its [`props`](https://developers.cloudflare.com/workers/runtime-apis/context/#props) do not prove who is calling. The calling Worker declares both in its own configuration, and the receiver does not confirm them. [A check](#can-props-identify-the-caller) showed this for `props`, although Cloudflare's documentation says otherwise. A header that the caller sets proves nothing either. "Reachable only through a service binding" says how a call arrives, not who sent it.

Check the caller's [OIDC token](https://developers.cloudflare.com/workers/configuration/federated-credentials/oidc-tokens/). Cloudflare signs it, and its [`sub`](https://developers.cloudflare.com/workers/configuration/federated-credentials/oidc-identity/) names the Worker that asked for it.

1. **Caller:** add an `oidc_tokens` binding whose audience names the receiver and the permission, such as `example-vault/read-v1`. Send a new token with each call and never log it.
2. **Receiver:** verify the signature with the account's published keys, and the issuer, algorithm, exact audience and expiry. Require `execution` to be `deployed`. Compare the whole `sub` with `worker:<ID>` of each allowed Worker, because a preview has the same beginning. Refuse the call if anything fails, also when the keys cannot be read.
3. **Place the check where the work is done.** If a Durable Object holds the data or does the work, check in the object. Another Worker can [bind to its class with `script_name`](https://developers.cloudflare.com/workers/wrangler/configuration/#durable-objects) without passing through your entrypoint.
4. **Hide helper methods.** Over RPC, a caller can call [every method and getter that the class declares](https://developers.cloudflare.com/workers/runtime-apis/rpc/visibility/) in a `WorkerEntrypoint` or `DurableObject`, so a helper that runs after the check can also be called without it. TypeScript's `private` does not prevent this, because it is gone at run time. Give anything a caller must not reach a name that starts with `#`.

[Recludat's check](https://github.com/risu729/recludat/blob/main/workers/caller.mjs) is an example. Use `props` for settings, such as which resource a binding is for, and the token to decide who may call.

Worker IDs are not secret, but a Worker that is deleted and created again [gets a new one](https://developers.cloudflare.com/workers/configuration/federated-credentials/oidc-identity/#find-your-account-id-and-worker-id). Let a release read the IDs of its own repository's Workers from Cloudflare. The ID of another repository's Worker is an [Actions variable declared in `infra`](worker-settings.md).

**Rolling it out:** first let the caller send the token while the receiver ignores it, then let the receiver require it. If one release deploys both Workers, use two releases.

**What this does not cover:** a credential that can deploy an allowed caller, and data in D1 or R2, which other Workers can bind directly.

## Can `props` identify the caller?

Cloudflare's page on [`props`](https://developers.cloudflare.com/workers/runtime-apis/context/#props) says that only someone who may edit and deploy the receiving Worker can set them, so their content is authentic. Its page on [permissions](https://developers.cloudflare.com/workers/authorization/workers/#bindings) says that deploying a Worker with bindings to resources such as KV, R2 or D1 needs Editor access to that Worker only. It does not mention service bindings.

On December 25, 2026, a check used two test Workers in one account, A and B. An API token had the Editor role on A only.

| Step with this token | Result |
| --- | --- |
| Read or deploy B | Refused with HTTP 403 |
| Deploy A with a binding to a named entrypoint of B, without `props` | Accepted |
| Upload a version of A with the same binding and `props` | Accepted |
| Deploy A with the same binding and `props` | Accepted |
| Call B from A | B received exactly these `props`. B itself had not changed |

Editor access to one Worker was therefore enough to call another Worker with freely chosen `props`. The check ran once, through the API and within one account. It did not cover other binding types. The contradiction is reported in [cloudflare-docs issue 36764](https://github.com/cloudflare/cloudflare-docs/issues/36764). Cloudflare may change the behavior or the documentation, so repeat the check before drawing a different conclusion.

[Secrets and settings of a Worker](worker-settings.md) · [Development](./) · [Handbook](../)
