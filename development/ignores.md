# Git ignores and temporary files

A fresh clone must work in a cloud session without personal dotfiles. Check what
a normal install, build and test run creates before adding exclusions. Templates
are useful checklists. Copy only entries that apply.

## Choose the scope

- Keep agent scratch files outside the checkout. When a tool requires a local
  path, use a unique directory and add its exact root-relative path to the
  file returned by `git rev-parse --git-path info/exclude`. Do not change the
  project's `.gitignore` for an agent session or reserve a generic `work/`.
- Put personal OS and editor clutter in the user's Git ignore file. Avoid
  language templates there. For example, `coverage.*` also hides `coverage.ts`.
- Commit exclusions for the project's local overrides, credentials, dependencies,
  caches and generated outputs. Keep examples and required lockfiles visible.
  Scope paths to the directory that produces them. Use `/dist/` for a root
  output and `node_modules/` for dependencies at any depth.
- Use the runner's temporary directory for transient CI inputs. Give build
  outputs and caches distinct paths. Keep secrets outside the checkout and
  restrict access. Git ignores do not protect files already in the index.

## Decide whether to keep a rule

Keep an exclusion when you can point to a current command that creates the
file, a supported workflow that uses it, or a specific risk the rule prevents.
A release job may generate a file that is absent from a fresh clone. A local
credential may be supplied by hand.

If removing a rule breaks a test, check which environment the test recreates
and whether the project still supports it. If the test sets up a personal
ignore pattern that has since been retired, remove that setup along with
the exception. Keep the test isolated from the user's Git settings and
verify that the intended files can still be added.

When a workflow changes, review its old paths in the same change. Remove rules
that no longer serve a purpose, including exceptions that no longer match.
If an archive moves, check that Git still accepts new files at the destination.
For a sensitive path, check existing worktrees for leftover copies before
making the path visible. Never print their contents.

## Verify a change

Run `git -c core.excludesFile=/dev/null status --short --untracked-files=all`
in a fresh clone on Linux after installing and building. Use
`git check-ignore -v --no-index -- <path>` to identify the matching pattern.
Check both a generated file and a source file with a similar name. Before
narrowing an existing rule, check for credentials left at old paths.

For tracked files that need different lint or formatting coverage, follow
[repo-checks's file selection guidance](https://github.com/risu729/repo-checks/blob/main/AGENTS.md#file-selection).

[Development](./)
