# Claude Code in a hosted project

The [project notes](https://github.com/risu729/techo/blob/373bb45/ref/claude-tools.md) cover late November and December 2026 JST. These are environment-specific findings. The original project runtime version was unrecorded.

## Git failures that look alike

| Symptom | Check | Response |
| --- | --- | --- |
| History appears unrelated or diverged | `git rev-parse --is-shallow-repository`, working tree changes and unpushed commits | The observed clone contained about 50 commits. Fetch the current target and deepen a shallow clone as needed. Preserve local work before making a new checkout. |
| Remote push or branch deletion returns 403 | Compare the requested branch with the session's assigned branch. | The proxy allowed the designated work branch and a repository-specific main write path. Use the repository's authorized process for anything else. |
| An API command fails but Git works | Check a read-only REST request on the attached repository and a Git read independently. | A CLI command can require GraphQL even when a scoped REST call succeeds. |
| Action lock generation fails | Identify whether the failure is on the workflow repository or on an upstream action. | The action's repository may have a different access boundary. See below. |

For a clean parallel checkout, fetch first, inspect the update and create a new worktree from the verified remote branch. A forced reset would risk losing the work that made the branch appear divergent.

## GitHub Actions lockfiles

On Dec 19 the hosted GitHub proxy denied GraphQL and REST reads for unattached action repositories. Both `gh actions-lock` and the action lockfile step in `hk fix` failed. Changing general network access did not change the GitHub proxy policy. Recheck the official tool in the affected session before using this fallback.

### Comparing without writing

The [alternative writer](../scripts/actions_lock.py) targets gh-actions-lock 0.5.1 and format v0.0.3. Use a trusted checkout, Python 3 with PyYAML, Git and authenticated GitHub CLI access. Run from the handbook root. The comparison can contact upstream services.

```sh
python3 scripts/actions_lock.py /path/to/repository --refresh --check
```

A successful comparison exits zero. A difference produces a unified diff and exit 1. A lookup or parse failure also exits nonzero, so examine the diagnostic. `--stdout` emits a candidate file. Omitting both check and stdout modes writes `.github/workflows/actions.lock`. An existing lock keeps pins by default. `--refresh` resolves every entry again.

### Which evidence feeds the writer?

| Data | Source and processing |
| --- | --- |
| Workflow references | Walk step-level `uses`, parallel steps and supported local composites. Sort the dependency keys for each workflow. Remote reusable workflows and Docker image references are outside the action lock. |
| Tags and commits | `git ls-remote` supplies branches, lightweight tags and peeled annotated tags. For a SHA pin, prefer a full version tag pointing to the commit. |
| Repository identity | GitHub repository search with an exact owner/repository check supplies owner and repository IDs. Search results can be incomplete for private, transferred or renamed repositories. |
| Nested dependencies | Read `action.yml` or `action.yaml` at the pinned upstream commit. Follow composite actions, including same-archive `$/` references. Track visited paths separately so two subdirectories sharing a pin both contribute dependencies. |

When a lookup is unavailable, an authorized GitHub connector can supply the tag commit and both numeric IDs. Cross-check all three against the same canonical repository. For a tag, the override form is `--set OWNER/REPO@REF SHA OWNER_ID REPO_ID`. Repeat for additional entries. A SHA reference still needs tag discovery and the writer still reads manifests. Stop on missing evidence. A new proxy or a generator workflow in every repository would add infrastructure solely for this session limitation.

### Known differences from the official command

- The fallback stops on a missing tag for a SHA pin. For a tagged SHA it keeps the SHA key and stores the selected tag in `ref`. It leaves the workflow unchanged.
- A major-only reference such as `v4` stays as written. A branch resolves to its current head. Inspect warnings and use a stable full version where appropriate.
- A local `./` action's nested remote dependencies can be omitted. Check the official migration path for `$/` references. A missing remote manifest can mean a Docker action or an invalid path. Investigate before accepting the candidate.
- Repository renames, transfers, enterprise hosts and nonstandard lockfile serialization need separate handling. Never reinterpret an unrelated repository search hit as a match.

### What counts as verified?

In write mode a locally installed `gh-actions-lock` runs `--verify-local`. Without the executable the script warns. This offline check tests coverage. A moved tag or incorrect identity still requires the official [online verification](https://github.com/github/gh-actions-lock#readme). Use `gh actions-lock --verify` from the target repository in an authorized environment before relying on changed entries.

The [original implementation](https://github.com/risu729/techo/pull/315) reportedly matched existing locks in eight repositories with `--refresh --check` on Dec 19. Those comparisons were not repeated for this edition. The [offline suite](../scripts/test_actions_lock.py) uses synthetic workflows. Run `python3 -B scripts/test_actions_lock.py` from the handbook root. Retire the fallback once the standard tool works on the same hosted path for both direct and nested actions.

## Provider artifacts

On Dec 10 a separate cloud project could reach a vendor release host while the Terraform registry and GitHub release downloads returned 403. A provider archive and checksum list were available from the permitted host. The test compared the downloaded archive's digest to a trusted registry `zh:` entry, prepared a filesystem mirror and used `terraform providers lock -fs-mirror=<dir> -platform=linux_amd64` to record the platform's `h1:` value.

An archive-only entry had allowed initialization but validation failed in that setup. Confirm both operations in a fresh environment and inspect the lock diff for each supported platform. Follow the owning repository for current provider trust, tool version and delivery.

[Claude Projects](claude-projects.md) · [Tools](./)
