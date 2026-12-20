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

## Verify a change

Run `git -c core.excludesFile=/dev/null status --short --untracked-files=all`
in a fresh clone on Linux after installing and building. Use
`git check-ignore -v --no-index -- <path>` to identify the matching pattern.
Check both a generated file and a source file with a similar name. Before
narrowing an existing rule, check for credentials left at old paths.

For tracked files that need different lint or formatting coverage, follow
[hk-config's file selection guidance](https://github.com/risu729/hk-config/blob/main/AGENTS.md#file-selection).

[Development](./)
