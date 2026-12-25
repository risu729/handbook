# Choosing workflows, jobs and required checks

Keep checks together when they share triggers and dependencies. Split jobs when a failure needs its own name or retry, a different runner, a distinct permission set or a separately consumed artifact. Keep steps together when they use the same workspace and always need to run in sequence.

For example, a formatter and a static check can share setup. A test suite that needs several operating systems benefits from a matrix. A deployment using privileged credentials needs a separate trust boundary. A common trigger alone does not justify giving every check deployment access.

## Choosing the required result

Prefer stable, unique check names that identify the work directly. A final job that runs only on failure can show up as skipped on a healthy change. That forces every API consumer to reconstruct the expected outcome from the graph.

[GitHub distinguishes skipped jobs from skipped workflows](https://docs.github.com/en/pull-requests/how-tos/merge-and-close-pull-requests/troubleshooting-required-status-checks). A job skipped by a condition can satisfy a requirement. A whole workflow excluded by a path filter can leave a required result pending. A prerequisite failure can skip a job that was supposed to protect a change. Require the prerequisite or explicitly evaluate its outcome.

For a conditional matrix, the [job condition](https://docs.github.com/en/actions/reference/workflows-and-actions/workflow-syntax#jobsjob_idif) runs before expansion. If individual names cannot be required reliably, consider a verdict limited to that matrix. It should distinguish a successful selection of zero targets from a failed selector. A missing required child, a cancelled run and a failed child each need an explicit outcome.

## Before changing protection

Capture the names and conclusions reported for a real PR head in each case. Compare them with the ruleset and with what the review agent reads.

| Change | Evidence to collect |
| --- | --- |
| No targets | Selection succeeded, zero targets were intended and the expected required name appeared. |
| One or many targets | Every selected combination ran and reported its result. |
| Selector failed | The failure blocked merging even when every dependent job skipped. |
| Child failed or was cancelled | A partial run could not pass as a complete result. |
| New head or retry | The conclusion belongs to the intended commit and current attempt. |

Record the actual unexpanded name when the matrix is skipped. Verify each repository before changing its rules. These are design checks, with no workflow or protection change implied.

## Rolling out a required check

1. Open the workflow pull request and read the check runs on its head. Take the exact names, including the prefix of a reusable workflow, and the ID of the app that reported them. Keep code scanning in its own ruleset rule.
2. Review the ruleset change and the workflow change together.
3. Apply the ruleset first and read back the effective rules of the branch. Then merge the workflow. The other order leaves a time in which the new check exists but is not required.
4. Update older pull requests that do not report the new name yet.

A job that evaluates others should read each dependency's result. Do not rely on `failure()` alone, for example for a timeout.

Require an up-to-date branch only where a merge applies infrastructure or something similar that depends on the exact base. Elsewhere, without a merge queue, each merge makes every other ready pull request update its branch and run its checks again.
