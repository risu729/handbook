# Who maintains each repository?

Each listed repository has one primary maintainer for features, bugs and project-specific dependencies. A maintainer can be a Claude Project or another assigned workflow. Repos owns shared development tools and shared configuration across repositories.

## Assignments

These are the intended responsibilities as of December 20, 2026. Verify the actual schedule and repository access separately.

| Maintainer | Scope | Repositories |
| --- | --- | --- |
| Repos | Personal development environment | [dotfiles](https://github.com/risu729/dotfiles) |
| Repos | Shared configuration, actions and engineering guidance | [renovate-config](https://github.com/risu729/renovate-config), [tsconfigs](https://github.com/risu729/tsconfigs), [hk-config](https://github.com/risu729/hk-config), [wrangler-deploy-action](https://github.com/risu729/wrangler-deploy-action), [handbook](https://github.com/risu729/handbook) |
| Repos | Small projects, including new features and bug fixes | [github-notification-cleanup](https://github.com/risu729/github-notification-cleanup), [fuyugomori](https://github.com/risu729/fuyugomori), [railnet](https://github.com/risu729/railnet), [kuebiko](https://github.com/risu729/kuebiko), [tayori](https://github.com/risu729/tayori) |
| infra | Infrastructure and related projects | [infra](https://github.com/risu729/infra), [nebus](https://github.com/risu729/nebus), [skills](https://github.com/risu729/skills) |
| Each project's own maintainer | Project-specific work | [pateat](https://github.com/risu729/pateat), [kogane](https://github.com/risu729/kogane), [biwa](https://github.com/risu729/biwa), [fumi](https://github.com/risu729/fumi), [suguri](https://github.com/risu729/suguri) |

For an unlisted repository, establish who owns it before assigning recurring work. A shared preset, a common package or access from an agent session does not establish ownership.

## Who acts on a change?

Assign each update to one reviewer by the role of the dependency. Check the changed files and actual use. The same package can serve different purposes in different repositories.

| Change | Daily reviewer | Scope |
| --- | --- | --- |
| Shared development tools such as linters, formatters, hk and mise itself | Repos | All affected repositories, including those maintained by another project |
| Shared presets, configuration and the shared deployment action | Repos | The shared component and [rollout to its consumers](../development/shared-config.md) |
| Other dependencies, including runtimes, application libraries and project-specific build dependencies | Primary maintainer in the table above | Each maintainer's own repositories |

**Repos may prepare fixes and merge shared tooling and configuration PRs outside its directly maintained repositories.** Follow each consumer's required reviews, CI, automerge, release restrictions and deployment procedures. This permission covers the shared work. It does not transfer the rest of a consumer's queue or change technical access.

The assigned reviewer investigates failures, prepares fixes and merges eligible changes under the repository's rules. Keep Renovate in control of its own branch. Report a specific blocker when a decision or additional access is required. See [daily review](scheduled-tasks.md) for the checks.

### Examples

- **The same formatter update fails in three repositories.** Repos reproduces the common failure once, shares the diagnosis and prepares any necessary fixes. Check each consumer's flags, supported file types and CI on its own head. Different errors may need different fixes.
- **Bun is pinned in mise.toml.** The project's maintainer owns the Bun update. It may affect runtime behavior, types, a lockfile or a container image. Repos owns an update to mise itself. The file containing a pin does not determine its reviewer.
- **A library update breaks a pateat test.** The pateat maintainer investigates and fixes the compatibility issue. If the investigation identifies a shared preset bug, give Repos a reproducer and retain responsibility for the library PR.
- **A new hk-config rule requires changes in pateat and fumi.** Repos coordinates both fixes and can merge each when that repository's conditions are met.

For a mixed PR, split the updates when practical. Otherwise have one reviewer coordinate the PR and request only the missing evidence from the other maintainer. Agree who will rebase or merge before either takes action.

## Changing an assignment

Update the assignments and the affected recurring instructions together. Compare each project’s attached repositories, the scheduled task’s actual scope and the PRs it can read against both the table and the shared tooling rule. Check the old and new scopes for gaps or duplicate coverage, transfer outstanding PRs and verify the next run. Keep private scheduling details and access information in the operating environment.
