# Who maintains each repository?

Each listed repository has one primary maintainer for features, bugs and routine dependency review. A maintainer can be a Claude Project or another assigned workflow. Repos also coordinates changes to shared configuration across repositories.

## Assignments

These are the intended responsibilities as of December 20, 2026. The table does not attest that a particular scheduled task is running or grant access to a repository.

| Maintainer | Scope | Repositories |
| --- | --- | --- |
| Repos | Personal development environment | [dotfiles](https://github.com/risu729/dotfiles) |
| Repos | Shared configuration, actions and engineering guidance | [renovate-config](https://github.com/risu729/renovate-config), [tsconfigs](https://github.com/risu729/tsconfigs), [hk-config](https://github.com/risu729/hk-config), [wrangler-deploy-action](https://github.com/risu729/wrangler-deploy-action), [handbook](https://github.com/risu729/handbook) |
| Repos | Small projects, including new features and bug fixes | [github-notification-cleanup](https://github.com/risu729/github-notification-cleanup), [fuyugomori](https://github.com/risu729/fuyugomori), [railnet](https://github.com/risu729/railnet), [kuebiko](https://github.com/risu729/kuebiko), [tayori](https://github.com/risu729/tayori) |
| infra | Infrastructure and related projects | [infra](https://github.com/risu729/infra), [nebus](https://github.com/risu729/nebus), [skills](https://github.com/risu729/skills) |
| Each project's own maintainer | One independent review per project | [pateat](https://github.com/risu729/pateat), [kogane](https://github.com/risu729/kogane), [biwa](https://github.com/risu729/biwa), [fumi](https://github.com/risu729/fumi), [suguri](https://github.com/risu729/suguri) |

For an unlisted repository, establish who owns it before assigning recurring work. A shared preset, a common package or access from an agent session does not establish ownership.

## Who acts on a change?

**The primary maintainer runs the [daily review](scheduled-tasks.md).** Check local dependencies and any open Renovate PRs that need attention. Respect configured automerge and repository-specific restrictions. Investigate failures, prepare a separate fix when appropriate and merge eligible PRs within existing authority. Escalate concrete blockers, including owner-only decisions. The fact that Renovate opened a PR is insufficient reason to leave it for a human.

**Repos coordinates a [shared configuration rollout](../development/shared-config.md).** Identify affected consumers, explain the change, prepare the necessary consumer PRs and follow those PRs through review and authorized merge. A consuming project still owns its ongoing dependency queue. If an existing PR already covers the rollout, coordinate on that PR before opening another or requesting a rebase.

| Situation | Who takes the next step? |
| --- | --- |
| A library update breaks a test in pateat. | The pateat maintainer investigates the failing case, prepares a compatibility fix if needed and verifies the updated PR head. |
| A new hk-config rule requires edits in pateat and fumi. | Repos coordinates both migrations. Each consumer's tests, approvals and deployment rules still apply. |
| A local dependency update reveals a bug in the shared Renovate preset. | The local maintainer supplies a reproducer and tracks the blocked PR. Repos fixes the preset and coordinates affected consumers. The local maintainer verifies the result. |
| Several projects update the same runtime. | Share research for identical version transitions. Each maintainer checks its own use, lockfiles and CI. |

## Changing an assignment

Update this table and the affected recurring instructions together. Check the old and new scopes for gaps or duplicate coverage, transfer outstanding PRs and verify the next run. Keep private scheduling details and access information in the operating environment.
