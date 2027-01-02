# Starting a repository

## Decide who will maintain it

Agree on a primary maintainer for features, bugs, releases and project-specific dependencies before setting up automation. Decide where future work will be planned and which decisions a new session will need.

- **Independent product or service.** Propose a dedicated Claude Project when the work has its own backlog, design decisions and continuing operations. Get approval before creating it. An equivalent assigned workflow can also carry this responsibility.
- **Component of an existing system.** Use the existing maintainer when changes need to be planned and tested together. For example, infra maintains both the patched GitHub provider and the infrastructure that consumes its builds.
- **Small project or shared development configuration.** Use Repos when its existing review and development routine covers the work. Revisit the assignment if the project acquires an independent backlog.

A research topic can stay in the handbook until development starts. If the new repository is public, [move its specific research, fixtures, scripts and tests](../scope.md) with the implementation. Preserve findings that still apply across projects. Keep private operating details with their owner.

## Create and register the repository

1. Confirm the proposed English name and visibility with the owner before creation. Keep service and company names out of new repository names and other public identifiers such as Worker names and domains.
2. After approval, create the repository in the [GitHub UI](https://github.com/risu729/infra/blob/main/docs/github-adoption.md#create-a-personal-repository). An agent uses the owner's signed-in browser or asks the owner to create it. Do not use the API, `gh` or an MCP connector, even when the session offers one. Approval of a name and visibility does not cover another route. Agents created `portfolio` and `midori` through the API in December 2026, and both needed a [manual change record](../agents/infrastructure-changes.md). Verify its numeric ID and follow the [repository lifecycle procedure](https://github.com/risu729/infra/blob/main/docs/github-adoption.md#repository-lifecycle) to import its current settings and child resources. Verify the import before changing policy.
3. Add the primary maintainer to the [assignment table](../agents/repository-ownership.md#assignments). Distinguish intended responsibility from access and actual schedule coverage.

For a public repository, apply the [licensing policy](licensing.md) when choosing dependencies and adding the first source files. Include the applicable license text and explain any exceptions.

If the project includes an MCP server or client, follow the [supported MCP version](mcp-version.md), the [rule for tool names](mcp-tool-names.md) and the [rule for limiting clients](mcp-permissions.md).

If the project includes a Cloudflare Worker, keep [Workers Logs](worker-logs.md) on.

If anything in the project can be reached from the internet, [put it behind a WAF](security/waf.md).

## Check commit identity before pushing

For commits made locally on the owner's behalf, use the owner's GitHub login and the exact [GitHub-provided noreply address](https://docs.github.com/en/account-and-profile/how-tos/email-preferences/setting-your-commit-email-address). Set `user.name` and `user.email` with `git config --local` in each clone. A hosted environment can reset global defaults. Keep a repository's designated bot identity for bot-authored records.

Check the actual author and committer on each new commit before its first push. Compare the raw Git fields `%an`, `%ae`, `%cn` and `%ce` privately. Environment variables can override configuration and an amend can retain the previous author. Check the message and trailers such as `Co-authored-by` for private addresses too. Correct attribution before publication and preserve other contributors' credit.

After pushing, verify the GitHub account link. GitHub can use a profile display name and its own committer on web merges. [Email privacy protection](https://docs.github.com/en/account-and-profile/how-tos/email-preferences/blocking-command-line-pushes-that-expose-your-personal-email-address) checks only the most recent commit's author address. A force push alone cannot guarantee [removal of an exposed address](https://docs.github.com/en/authentication/keeping-your-account-and-data-secure/removing-sensitive-data-from-a-repository#fully-removing-the-data-from-github).

## Set up development checks

Plan [Git ignores and temporary files](ignores.md) for a clean clone. Follow the [language policy](language.md) and select the applicable [shared configuration](shared-config.md). Start with the [repository and dependency checks](https://github.com/risu729/repo-checks/blob/main/docs/adr/0007-check-repository-conventions.md). [Pin tools with mise and verify their Renovate updates](../tools/mise.md). [Leave out default values](configuration-defaults.md).

Once an enabled Renovate configuration is on the default branch, open the repository in the [Mend portal](https://developer.mend.io/github/risu729) and choose Actions > Run Renovate scan. Mend runs a job as soon as the repository is created. If that job finds no configuration, or one with `"enabled": false`, Mend marks the repository `disabled` and then [schedules it only once a month](https://docs.renovatebot.com/mend-hosted/job-scheduling/#renovate-status). Adding or enabling the configuration later did not start a job in four repositories created in December 2026. Confirm that the job log no longer ends in `disabled-no-config` or `disabled-by-config`.

Follow the [programming language preferences](programming-languages.md) and [default frameworks and libraries](frameworks.md). For every language, choose a formatter and the strictest practical lint rules from the first change. Try the tools on representative code, including generated files and fixtures. Verify that a bad example fails, fixes are repeatable and a clean check leaves the tree unchanged. Fix the cause of a warning before considering a narrow, documented exception.

Use the [repo-checks catalog and override policy](https://github.com/risu729/repo-checks#repo-specific-overrides). Pick an existing shared step when available. Use an uncatalogued hk builtin directly when it fits. If CLI flags cover all required rules, share the flags in repo-checks and skip creating a configuration file. Contribute reusable changes or missing checks there even for the first consumer. Pin the release in the consumer. Keep project-specific preparation, such as reconstructing a patched upstream tree, in that repository.

For public projects using mise, add the [optional tool audit](security/mise.md) with the first project tools.

Run the checks locally and on a PR. Verify the [workflow and required checks](ci/workflows.md) against the jobs GitHub actually reports on the PR head.

## Verify the handoff

1. Record who handles project work and who handles shared tools. Confirm that the assigned workflow can read repository instructions, pull requests, diffs and checks. Preserve repository-specific merge and release restrictions.
2. Apply the [ownership rule](../agents/repository-ownership.md#who-acts-on-a-change) to a shared tool update and a project-specific update. Each should have one responsible reviewer. Transfer outstanding work and remove obsolete assignments.
3. If the owner requested [scheduled review](../agents/scheduled-tasks.md), check the configured repositories, enabled state and time zone. Record any access gaps or skipped targets. Leave setup and verification of a review schedule out of the handoff when the owner has deferred it.

Repository setup can finish once the responsibilities and access checks are clear. There is no need to wait for a scheduled run or monitor it. Report only the checks actually performed.
