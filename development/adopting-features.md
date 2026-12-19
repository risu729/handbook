# Adopting new features

When upstream fixes a limitation, proactively prepare an implementation PR and retire obsolete workarounds within the repository's existing permissions. Follow its review, merge and rollout rules. Ask before taking an action that needs additional authority.

Reproduce the original limitation and run the same example on the candidate. Check every affected environment, especially optional features. Include the upstream change, test results, new requirements and rollback path in the PR.

Remove the workaround and its instructions once the replacement covers every use. Retain a regression test for the original failure. If support varies, document which users still need the fallback and how to retest it.

For example, a new [oxfmt backend](../tools/mise.md) can replace an npm installation for a project formatting native file types on disk. An editor that pipes buffers through stdin needs a separate test.
