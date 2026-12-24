# Installing tools with mise

When adding or updating tools, [review the audit warnings and code scanning alerts](../development/security/mise.md).

Start with the registry shorthand. Pin an exact version when adding a tool. Check the [Renovate update procedure](https://github.com/risu729/renovate-config#verifying-a-mise-tool-pin) for version spelling, lookup, proposed edits and lockfile coverage before considering the installation complete.

## When to choose an explicit backend

1. Compare `mise registry TOOL` with `mise tool TOOL` and inspect the resolved entry in `mise.lock`. Order, platform, backend settings and version compatibility can affect [selection](https://mise.jdx.dev/dev-tools/backend_architecture.html).
2. Find out why the first entry exists. The [acceptance tiers for new registry entries](https://mise.jdx.dev/contributing/registry.html#backend-acceptance-tiers) favor signed packslips when available, then Aqua, GitHub and GitLab release assets. Existing shorthands can have different ordering to support more use cases.
3. When a compatibility constraint keeps a different default first, prefer a supported single-file release if it covers the actual workflow. Verify target architectures, runtime dependencies, integration points and updates. Stay with the default if it supplies a feature the project needs. Avoid changing a shared user-wide installation using evidence from just one consumer.
4. Run representative commands after regenerating the lockfile. Record what would make the override unnecessary. Link to [the enforced policy](https://github.com/risu729/repo-checks/blob/main/checks/mise-policy.sh) and [its rationale](https://github.com/risu729/repo-checks/blob/main/docs/adr/0003-mise-policy.md).

## Yarn

The [Yarn entry](https://github.com/jdx/mise/blob/main/registry/yarn.toml) lists `vfox:jdx/vfox-yarn`, `aqua:yarnpkg/berry` and `npm:@yarnpkg/cli-dist` in that order at the December 2026 review. The [Aqua recipe](https://github.com/aquaproj/aqua-registry/blob/main/pkgs/yarnpkg/berry/registry.yaml) downloads a single `yarn.js` under a Berry release. It still needs Node. Verify the selected Berry release, launcher behavior on each target OS and the project's package-manager selection. A Classic project cannot assume a Berry artifact is a compatible replacement. This was a registry and recipe review, not a cross-platform Yarn trial.

## oxfmt

See the [actual comparison, update tests and rollout](../research/mise-backends.md).

We use Aqua where we only need the standalone formatter's features. Those projects do not use the Prettier-backed formats. For a new consumer, check both file types and how the editor or hook supplies input.

| Need | What to check |
| --- | --- |
| Svelte, MDX, Handlebars or MJML | The [format table](https://oxc.rs/docs/guide/usage/formatter/language-support.html#prettier-backed) lists these as npm-only. The standalone binary skips them. |
| Editor buffers over stdin | In [oxfmt 0.83.0](https://github.com/oxc-project/oxc/blob/oxfmt_v0.83.0/apps/oxfmt/src/cli/command.rs), stdin mode requires the napi feature. Test the exact invocation. |
| Files on disk | Compare output on deliberately misformatted samples for each required extension. A successful exit can hide a skipped file. |

[mise PR 15092](https://github.com/jdx/mise/pull/15092) added Aqua as a second option and kept npm first to preserve format coverage. On 2026-12-20 JST, `mise registry oxfmt` on Windows x64 with mise 2026.12.6 returned `npm:oxfmt` followed by `aqua:oxc-project/oxc/oxfmt`, consistent with the [registry](https://github.com/jdx/mise/blob/main/registry/oxfmt.toml).

[repo-checks explicitly selected Aqua](https://github.com/risu729/repo-checks/blob/078b372210e3f1b086acb886363ef24ea642c386/mise.toml) at review time.

```toml
[tools]
"aqua:oxc-project/oxc/oxfmt" = "0.83.0"
```

Inspect the lockfile diff for every target platform and check the update tool recognizes the pin. See the [Aqua integration](https://github.com/risu729/repo-checks/pull/345).
