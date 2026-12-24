# Finding users of shared configuration

Repos owns the rollout and the daily review of shared tooling across consumers. See [repository ownership](../agents/repository-ownership.md) for the boundary with project-specific dependencies.

Before extending a shared configuration, read the owning repository's usage and contribution guidance, including for configurations maintained by the same owner. Check the source and tests at the pinned version for behavior the consumer relies on. For example, consult [the Renovate extension guide](https://github.com/risu729/renovate-config#extending-the-preset) and [repo-checks's check selection](https://github.com/risu729/repo-checks#groups) when adding dependency updates.

Count a non-archived repository when it pins the shared component in configuration. A mention in documentation is only a lead.

| Component | Evidence |
| --- | --- |
| Renovate preset | Extended preset in `.github/renovate.json` or its JSON variants |
| [repo-checks](https://github.com/risu729/repo-checks) | Import in `hk.pkl` |
| TypeScript configuration | Dependency in `package.json` |
| Shared action | A `uses` reference under `.github/workflows/` |

Cross-check search hits against the active repositories in scope. [GitHub's legacy code search](https://docs.github.com/en/search-github/searching-on-github/searching-code) indexes the default branch. Inspect pending changes separately for new or removed pins. Mark inaccessible repositories as unchecked.

For example, collect candidate files and a separate inventory. Use an account with read access to the intended scope.

```sh
for pin in risu729/renovate-config risu729/repo-checks @risu729/tsconfigs risu729/wrangler-deploy-action
do
  gh api -X GET search/code --paginate -f q="\"$pin\" user:risu729" --jq '.items[] | [.repository.full_name, .path] | @tsv'
done
gh api -X GET search/repositories --paginate -f q='user:risu729 archived:false fork:true' --jq '.items[].full_name'
```

Review the actual value in each file, including reused workflows. Inspect forks and repositories missing from the search separately. A repository that depends on a preset through another preset can require the same upgrade even without a direct match. Track direct and indirect consumers separately.

Put guidance that people and agents read in this handbook, and checks that repositories run in repo-checks. [ADR 0008](https://github.com/risu729/repo-checks/blob/main/docs/adr/0008-scope-and-name.md) records that boundary.

Trace a rollout with [ordinary repository links](links.md). Each repository controls who can change it.
