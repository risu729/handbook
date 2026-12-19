# Finding users of shared configuration

Count a non-archived repository when it pins the shared component in configuration. A mention in documentation is only a lead.

| Component | Evidence |
| --- | --- |
| Renovate preset | Extended preset in `.github/renovate.json` or its JSON variants |
| [hk-config](https://github.com/risu729/hk-config) | Import in `hk.pkl` |
| TypeScript configuration | Dependency in `package.json` |
| Shared action | A `uses` reference under `.github/workflows/` |

Cross-check search hits against the active repositories in scope. [GitHub's legacy code search](https://docs.github.com/en/search-github/searching-on-github/searching-code) indexes the default branch. Inspect pending changes separately for new or removed pins. Mark inaccessible repositories as unchecked.

Trace a rollout with [ordinary repository links](links.md). Each repository controls who can change it.
