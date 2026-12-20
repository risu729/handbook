# Auditing tools installed with mise

Run an optional `Audit mise tools` job in active public repositories that declare project tools with mise. Exclude forks and archived repositories. Leave private repositories out of the scheduled rollout to avoid spending private Actions minutes. A repository without project tools can adopt the job with its first tool.

## When to scan

- On a pull request, select changes to mise configuration, lockfiles and the audit workflow. Include any extra files the project reads for tool versions. Keep these filters off [required workflows](../ci/workflows.md#choosing-the-required-result).
- Scan the full project on the selected PRs. A lockfile update can change a resolved version without editing the line that declares it. Include all declared config roots in mise monorepos.
- Scan every push to the default branch to maintain a code scanning baseline. Run daily as well. A new advisory can affect a version pinned months ago. Allow a manual run for verification.

## What to review

When adding or updating a tool, check the job warnings and the `mise-audit` category in code scanning even when the job passes. Compare the affected version and use with the PR. Upgrade a vulnerable tool when possible. Explain any remaining exposure or why the advisory does not apply. A tool with no advisory source is unchecked.

Keep findings advisory. An existing advisory that does not affect the project should not block unrelated changes. Fail the job when the scan or upload fails. Only upload a complete SARIF report, since an incomplete report could close existing alerts.

## Implementation and verification

Use the [shared audit action](https://github.com/risu729/hk-config/tree/main/.github/actions/mise-audit) and [example workflow](https://github.com/risu729/hk-config/blob/main/.github/workflows/mise-audit.yml). Keep triggers, the job name, the mise version and the permission to publish results in the caller. A composite action keeps the shared logic covered by the [workflow lockfile](https://github.com/risu729/hk-config/blob/main/docs/adr/0005-lock-github-actions-with-the-workflow-lockfile.md). Use a released tag and regenerate `actions.lock`.

Verify the PR run on the current head. After merging, check the default branch run and the next run triggered by `schedule`. Inspect the upload step for completed analysis processing. A cron entry alone cannot confirm delivery.

[Security](./) · [Installing tools with mise](../../tools/mise.md)
