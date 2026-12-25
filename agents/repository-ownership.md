# Who maintains each repository?

Each listed repository has one primary maintainer for features, bugs and project-specific dependencies. A maintainer can be a Claude Project or another assigned workflow. Repos owns shared development tools and shared configuration across repositories.

## Assignments

These are the intended responsibilities as of December 25, 2026. Verify the actual schedule and repository access separately.

| Maintainer | Scope | Repositories |
| --- | --- | --- |
| Repos | Personal development environment | [dotfiles](https://github.com/risu729/dotfiles) |
| Repos | Shared configuration, actions and engineering guidance | [renovate-config](https://github.com/risu729/renovate-config), [tsconfigs](https://github.com/risu729/tsconfigs), [repo-checks](https://github.com/risu729/repo-checks), [wrangler-deploy-action](https://github.com/risu729/wrangler-deploy-action), [handbook](https://github.com/risu729/handbook) |
| Repos | Small projects, including new features and bug fixes | [github-notification-cleanup](https://github.com/risu729/github-notification-cleanup), [fuyugomori](https://github.com/risu729/fuyugomori), [railnet](https://github.com/risu729/railnet), [kuebiko](https://github.com/risu729/kuebiko), [tayori](https://github.com/risu729/tayori), [portfolio](https://github.com/risu729/portfolio), [midori](https://github.com/risu729/midori) |
| infra | Infrastructure and related projects | [infra](https://github.com/risu729/infra), [nebus](https://github.com/risu729/nebus), [skills](https://github.com/risu729/skills), [terraform-provider-github](https://github.com/risu729/terraform-provider-github) |
| pateat | Project-specific work for pateat and its interdependent services, the remote vault and the browser service | [pateat](https://github.com/risu729/pateat), [recludat](https://github.com/risu729/recludat), [lustret](https://github.com/risu729/lustret) |
| Each project's own maintainer | Project-specific work | [kogane](https://github.com/risu729/kogane), [biwa](https://github.com/risu729/biwa), [fumi](https://github.com/risu729/fumi), [suguri](https://github.com/risu729/suguri) |

The pateat maintainer also owns project-specific work in recludat and lustret, including their reviews. pateat and these two services depend on each other, so their changes need testing together. Repos still covers shared tooling and configuration in all three repositories.

In lustret, Repos handles shared checks such as hk. Changes to the browser image, including Chrome and the browse relay, belong to the pateat maintainer because they need testing together.

For a new or unlisted repository, [choose a maintainer and verify coverage](../development/starting-a-repository.md). A shared preset, a common package or access from an agent session does not establish ownership.

## Who acts on a change?

Start with what the dependency does in the consuming repository. Read the diff and trace where the changed version is used. Ask **what must be understood to diagnose a failure and choose a safe fix?**

**Repos owns the shared development workflow.** Assign an update to Repos when its purpose is to provide or enforce a common way of working across repositories and the central question is how that shared behavior changed. A useful test is whether the same diagnosis and migration instructions would apply to another consumer following the same convention. This includes the [rollout of shared configuration](../development/shared-config.md). Differences in flags or file types still require verification in each consumer.

**The primary maintainer owns everything else.** Keep an update with the project when safety depends on how its code runs, how dependencies resolve, what it builds or what it ships. This applies even to a widely used dependency pinned to the same version everywhere. A development-only dependency can also require project-specific judgment.

Use this rule before a failure occurs. Package names, pin locations, how many repositories use the dependency and identical error messages are insufficient to assign responsibility. When use is unclear, the primary maintainer traces the first affected command and hands off a shared issue with a reproducer. Keep one reviewer responsible for the PR until the handoff is accepted.

**Repos may prepare fixes and merge shared tooling and configuration PRs outside its directly maintained repositories.** Follow each consumer's required reviews, CI, automerge, release restrictions and deployment procedures. This permission covers the shared work. It does not transfer the rest of a consumer's queue or change technical access.

The assigned reviewer investigates failures, prepares fixes and merges eligible changes under the repository's rules. Keep Renovate in control of its own branch. Report a specific blocker when a decision or additional access is required. See [daily review](scheduled-tasks.md) for the checks.

### Applying the rule

- **The same formatter update fails in three repositories.** Repos reproduces the common failure once, shares the diagnosis and prepares any necessary fixes. Check each consumer's flags, supported file types and CI on its own head. Different errors may need different fixes.
- **Two changes touch the same tool configuration.** Updating mise itself changes how the shared toolchain is installed and selected, so Repos takes it. Changing the Node.js or Bun version that runs a project's code, tests or build belongs to that project. Even if several repositories use the same runtime, each can exercise different APIs, resolve a different dependency tree or produce a different artifact.
- **The same package serves two roles.** Repos handles a formatter used to enforce a shared style. If an application embeds that formatter to rewrite user documents, its maintainer owns compatibility of the output. The package name alone cannot distinguish these cases.
- **A library update breaks a pateat test.** The pateat maintainer investigates and fixes the compatibility issue. If the investigation identifies a shared preset bug, give Repos a reproducer and retain responsibility for the library PR.
- **A new repo-checks rule requires changes in pateat and fumi.** Repos coordinates both fixes and can merge each when that repository's conditions are met.

For a mixed PR, split the updates when practical. Otherwise have one reviewer coordinate the PR and request only the missing evidence from the other maintainer. Agree who will rebase or merge before either takes action.

## Changing an assignment

Update the assignments and the affected recurring instructions together. Compare each project’s attached repositories, the scheduled task’s actual scope and the PRs it can read against both the table and the shared tooling rule. Check the old and new scopes for gaps or duplicate coverage, transfer outstanding PRs and verify the next run. Keep private scheduling details and access information in the operating environment.
