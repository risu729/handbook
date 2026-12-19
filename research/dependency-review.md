# Could PR events replace daily dependency review?

Status on 2026-12-20 JST: open research question. The [daily review](../agents/scheduled-tasks.md) stays in place. No event migration, cost comparison or controlled replay has occurred. The examples below are public designs and a proposed experiment.

## Separate detection, assessment, repair and merge

Renovate can discover a release and prepare a PR. A reviewer can then check the changed behavior against actual downstream use. A repair may need a different environment and explicit write access. The final merge still depends on the repository's checks and authorization for the specific head.

| Published example | Useful distinction |
| --- | --- |
| [Elastic dependency review](https://elastic.github.io/ai-github-actions/workflows/gh-agent-workflows/dependency-review/) and [automerge workflow](https://github.com/elastic/oblt-aw/blob/main/docs/workflows/obs-aw-automerge.md) | Compare upstream changes with API and configuration use. Keep eligibility, head identity and CI enforcement in a separate merge decision. |
| [Open Conduit dependency upgrades](https://open-conduit.github.io/open-conduit/workflows/dependency-upgrades/) | Isolate work per PR. Use failure evidence for a small downstream fix and retest. Escalate large migrations. Preserve updater ownership of its branch. |
| [Factory CVE remediation](https://docs.factory.com/workstreams/templates/cve-remediation) | For scanner findings, verify that the original finding clears after remediation. A passing PR run alone does not close that loop. |

## Three alternatives

1. **Keep daily reviews.** Favor this when update volume is small, the cost is acceptable, or daily inspection catches information outside PR events.
2. **Review on PR events.** Keep Renovate for discovery and PR creation. Share release research only for the same package, source and exact old/new pins. Evaluate usage, project instructions, tests and permissions for every repository. Retain a lower-frequency reconciliation step if measured gaps warrant it.
3. **Repair selected exceptions.** Add isolated help for repeated CI failures, breaking changes or uncertain impact. Inspect only the relevant upstream code and downstream uses. Preserve scrutiny of new permissions, authentication, distribution-source changes, release-only code and any proposal to weaken tests.

## Proposed read-only replay

Choose a short window with several representative repositories. Include a new commit, a delayed required check, new feedback on an unchanged commit, an update shared by two repositories, a stale PR and a missed event. Record the time and data each reviewer could have seen at that point. Keep actual findings distinct from conjectured misses, such as an announcement without a Renovate PR.

| Observation | How to count |
| --- | --- |
| Starts and no-change runs | Count invocations and the subset with no changed evidence. An inaccessible repository is a blocked check. |
| Repeated upstream research | Group identical transitions by package, distribution and old/new versions or digests. Preserve per-consumer assessment costs. |
| Detection delay | Compare the first time actionable evidence was available with the first review that reported it. |
| Misses and duplicates | Identify unique findings missed by each approach and repeated notifications with no material change. |
| Effort | Record compute usage and human review time separately. Estimate setup and ongoing maintenance. Report missing telemetry. |

For an Aqua-distributed formatter, check the target platform artifact, checksum and output on a representative file. Include an unsupported file type as a negative control. CI might never execute the publication path. Record that uncertainty instead of claiming supply-chain verification.

Consider switching only if necessary findings survive and recurring savings exceed implementation and maintenance costs. Revisit exception repair only if the event approach still leaves frequent, repeatable repair work. Record the conclusion about trigger coverage separately from the decision to authorize any implementation.

[Research](./)
