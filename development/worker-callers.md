# Limiting which Workers may call a Worker

A [service binding](https://developers.cloudflare.com/workers/runtime-apis/bindings/service-bindings/) and its [`props`](https://developers.cloudflare.com/workers/runtime-apis/context/#props) do not prove who is calling. The calling Worker declares both in its own configuration, and the receiver does not confirm them. [A check](#can-props-identify-the-caller) showed this for `props`, although Cloudflare's documentation says otherwise. A header that the caller sets proves nothing either. "Reachable only through a service binding" says how a call arrives, not who sent it.

**A Worker that should answer only certain Workers checks the caller's [OIDC token](https://developers.cloudflare.com/workers/configuration/federated-credentials/oidc-tokens/).** The owner decided this on 2026-12-25 at 10:13 UTC. Cloudflare signs the token, and its [`sub`](https://developers.cloudflare.com/workers/configuration/federated-credentials/oidc-identity/) names the Worker that asked for it. [Some entrypoints need no check](#when-the-check-can-be-left-out).

1. **Caller:** add an `oidc_tokens` binding whose audience names the receiver and the permission, such as `example-vault/read-v1`. Send a new token with each call and never log it.
2. **Receiver:** verify the signature with the account's published keys, and the issuer, algorithm, exact audience and expiry. Require `execution` to be `deployed`. Compare the whole `sub` with `worker:<ID>` of each allowed Worker, because a preview has the same beginning. Refuse the call if anything fails, also when the keys cannot be read.
3. **Place the check where the work is done.** If a Durable Object holds the data or does the work, check in the object. Another Worker can [bind to its class with `script_name`](https://developers.cloudflare.com/workers/wrangler/configuration/#durable-objects) without passing through your entrypoint.
4. **Hide helper methods.** Over RPC, a caller can call [every method and getter that the class declares](https://developers.cloudflare.com/workers/runtime-apis/rpc/visibility/) in a `WorkerEntrypoint` or `DurableObject`, so a helper that runs after the check can also be called without it. TypeScript's `private` does not prevent this, because it is gone at run time. Give anything a caller must not reach a name that starts with `#`.

[Recludat's check](https://github.com/risu729/recludat/blob/main/workers/caller.mjs) is an example. Use `props` for settings, such as which resource a binding is for, and the token to decide who may call.

Worker IDs are not secret, but a Worker that is deleted and created again [gets a new one](https://developers.cloudflare.com/workers/configuration/federated-credentials/oidc-identity/#find-your-account-id-and-worker-id). Let a release read the IDs of its own repository's Workers from Cloudflare. The ID of another repository's Worker is an [Actions variable declared in `infra`](worker-settings.md).

**Rolling it out:** first let the caller send the token while the receiver ignores it, then let the receiver require it. If one release deploys both Workers, use two releases.

**What this does not cover:** a credential that can deploy an allowed caller, and data in D1 or R2, which other Workers can bind directly.

## When the check can be left out

No check is needed if the Worker authenticates each request itself, for example with an Access token or a signed webhook, or if any Worker in the account may call it.

The owner can also allow an entrypoint meant for certain Workers to go without the check. All of these must hold:

- **Nothing sensitive comes back.** No answer contains a secret or private data.
- **A wrong caller can do little harm.** Assume that any Worker in the account sends whatever it likes, and name the worst result.
- **The owner approved it for this entrypoint.** The repository's ADR records the approval, who can call the entrypoint now and what still limits a wrong call.

Until then, keep the check. An approval covers only the entrypoints it names, not the Worker's other entrypoints or other Workers. Where an approval is recorded, do not add the check back because of this page.

For example, Pateat's `FumiOffer` and `FumiLoginNotice` are meant for fumi and do not check the caller. They take in codes, sign-in links and sign-in notices, and give none of them back. Another Worker in the account could offer a false code or link to a login that is waiting for one, or close a sign-in notice. The owner allowed this on 2027-01-02 at 04:58 UTC, and [Pateat's ADR 0092](https://github.com/risu729/pateat/blob/main/docs/adr/0092-codes-and-links-sent-to-the-person.md#amendment-2027-01-02-fumis-simpler-offers-and-no-caller-token) records what still limits such a call.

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
