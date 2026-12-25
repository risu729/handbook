# Secrets and settings of a Worker

| Value | Source of truth | How it reaches the Worker |
| --- | --- | --- |
| Secret, such as an API key or a signing key | Secret in the repository's GitHub `production` environment | Every deploy overwrites the Worker's secret |
| Setting that is not secret but should not be public, such as an Access audience | GitHub Actions variable, declared in the private `infra` repository. It may appear in job logs | Every deploy passes it from `vars` |
| Setting that may be public | `cloudflare.config.ts` | Every deploy |

For settings that are not secret, the owner chose variables over secrets on 2026-12-24 at 18:10 UTC, knowing that GitHub does not mask them and that anyone can read the job logs of a public repository. This holds for public repositories too. Two groups stay environment secrets:

- **Personal values,** such as an email address, and a configuration whose content has not been checked for them.
- **The settings of [recludat](https://github.com/risu729/recludat) and [lustret](https://github.com/risu729/lustret),** which `infra` already declares as environment secrets. They work, so there is no need to move them.

The owner chose GitHub as the source of secrets on 2026-12-25. Repositories that still keep a value only in Cloudflare move it the next time the value is replaced, because Cloudflare never shows a stored secret again.

Two kinds of secret stay out of GitHub:

- **Logins of banks and cards.** [Kogane](https://github.com/risu729/kogane) keeps them per source and never places them in GitHub.
- **Keys that a provisioning job generates once** and gives only to the Workers, such as [Recludat's protection keys](https://github.com/risu729/recludat/blob/main/docs/design.md#responsibilities).

## Deploying secrets

Pass them to [wrangler-deploy-action](https://github.com/risu729/wrangler-deploy-action#readme) as `secrets-json`. Leave out a name that GitHub does not have. The Worker then keeps its value, and no empty value replaces a working one. [tayori's deploy job](https://github.com/risu729/tayori/blob/main/.github/workflows/ci.yml) builds the JSON this way.

- **Change:** set the secret in GitHub, on the settings page or with `gh secret set <name> --env production`, then run the deploy workflow.
- **Remove:** delete it in GitHub, then on the Worker through the Cloudflare API. Leaving a name out of the upload never deletes it. If `cloudflare.config.ts` declares the name with `bindings.secret()`, remove the declaration and deploy before you delete the Worker's value: `cf` sends a declared name without a value as an `inherit` binding, and the API refuses that for a secret the Worker does not hold.

Do not edit a Worker in the Cloudflare dashboard, not even one secret. The dashboard becomes the source of the last deployment, and `cf` then compares the remote settings and can refuse the next deploy in CI. [tayori's record](https://github.com/risu729/tayori/blob/main/docs/design.md#worker-secrets) shows one such failure. Writing or deleting a secret through the API did not cause this on the 11 Workers whose next deploy was checked in December 2026.

[Development](./) · [Handbook](../)
