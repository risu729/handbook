# Daily development review

Use the [ownership rules](repository-ownership.md) to divide daily review. Repos checks shared tooling and configuration across consumers, plus other dependencies in the repositories it maintains. Each other maintainer checks the remaining dependencies in its own repositories. Use the repository's own development and delivery rules for what can be changed, merged or deployed. The review can run in any environment that can read the necessary repositories and checks. A comparison with [PR-triggered review](../research/dependency-review.md) is still open.

## What to put in the schedule

| Input | Example for a dependency review |
| --- | --- |
| Purpose | Identify updates requiring code changes, a decision or follow-up on failed checks. |
| Scope | Compare actual use against the [decision rule](repository-ownership.md#who-acts-on-a-change). Keep release and other automation PRs separate. |
| Trigger | A daily invocation in a specified time zone. Check the job's enabled state and last actual start. |
| Evidence | Repository instructions, PR head and base, diff, release notes, checks, threads and earlier decisions. |
| Resume point | Last successfully reviewed head and the outstanding condition for each held PR. |
| Notification | Changed findings, blockers and decisions. Silence on an uneventful successful run where the project permits it. |
| Stop condition | A PR closes, the task loses access, a required decision is missing or a repository-specific hold applies. Distinguish each case. |

Scheduling is separate from [repository setup](../development/starting-a-repository.md#verify-the-handoff). When a schedule is requested, check its actual configuration and use an explicit time zone. If reporting on a run, use its execution record and give the date in that zone. For a recurring job, a fresh session can reconstruct the review from repository state and checkpoints. A long-lived session can lose context or stop receiving reminders.

In a Claude Project, this review and the thread health check share [one daily run and at most one report](../tools/claude-projects.md#one-daily-run-with-a-thread-health-check).

## Reviewing one batch

The [private operating example](https://github.com/risu729/infra/blob/59e6590/docs/development.md#daily-renovate-review) combines a daily review across repositories sharing dependencies. This is one way to avoid reading the same upstream release notes repeatedly. Its merge exceptions and deployment checks belong to the individual repositories.

1. Enumerate open PRs in scope. Inspect the changed pins and the commands that consume them. Route by the behavior that needs verification. A fixed package list will miss new tools and confuse different uses of the same package. Repos includes shared tooling outside its primary repositories. Other projects can reuse that investigation. Record failures to read any repository explicitly. A partial response cannot establish an empty queue.
2. Group by package, distribution source and exact old and new version or digest. Read the upstream release notes once per group. If a changelog omits a relevant behavior, inspect the corresponding upstream diff.
3. Check each consumer independently. Find actual imports, command flags, settings, generated files and release-only code. Compare breaking changes and deprecations with those uses. Version numbering alone cannot establish impact.
4. Inspect required checks, any stability delay, review threads, conflicts and base freshness for the current head. Verify which jobs actually executed. A static check cannot establish that a credentialed preview ran. An unavailable preview stays unresolved.
5. Classify failures. A small compatibility fix can warrant a separate PR if the repository permits one. Keep the bot's branch under its own updater. Use the supported rebase request when appropriate and reassess the new revision. Investigate a persistently green open PR for a stalled merge mechanism.
6. If a merge is already authorized, bind it to the reviewed revision and check the resulting run. A privileged identity may be able to merge a failing change, so verify required checks yourself. A preceding merge may change the base or require another PR to rebase. Recheck affected heads and plans before continuing.

When a repository deploys on merge, use its post-merge verification before taking another change to the same resource. If a run cannot be read or changes unexpectedly, preserve the hold and report the run. A scheduled task cannot waive owner approvals, provider-specific freezes or spending limits.

## Example of a resumed run

Repos reviews two repositories that pin the same formatter release. One uses the CLI on files and the other integrates an editor over stdin. Read the [upstream change](../tools/mise.md) once. Test both consumers. A passing file-only check cannot clear the editor integration.

On the following day the first PR has a new base, and the second has the same head but a newly finished check. Re-evaluate each changed condition. If neither condition changed and no new feedback or policy arrived, reuse the upstream investigation. Keep a held item visible without sending the same notification again.

If two schedules overlap, claim the work before taking a side effect. A job that timed out after submission must read the external state before retrying. Report what completed, what remains blocked and the precise decision needed. Attach [ordinary repository links](../development/links.md) so readers with access can verify the result.

[Choosing an execution environment](execution.md) · [Agents](./)
