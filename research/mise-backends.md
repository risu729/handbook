# Selecting a distribution without losing features

## Why mise still lists npm first for oxfmt

The [request for a separate distribution](https://github.com/oxc-project/oxc/issues/25965) led to a change in release packaging. [Standalone releases](https://github.com/oxc-project/oxc/pull/26876) started at oxfmt 0.70.0 with separate `oxfmt_v` tags. [Aqua updated its recipe](https://github.com/aquaproj/aqua-registry/pull/62548). The earlier [mise proposal](https://github.com/jdx/mise/pull/11659) closed. [PR 15092](https://github.com/jdx/mise/pull/15092) deliberately retained npm as the first choice while adding Aqua second. The npm package includes the Prettier-backed path. Astro became native in [0.83.0](https://github.com/oxc-project/oxc/releases/tag/oxfmt_v0.83.0).

On 2026-12-20 JST, Windows x64 mise 2026.12.6 returned `npm:oxfmt aqua:oxc-project/oxc/oxfmt` for `mise registry oxfmt`. The December 16 WSL run on mise 2026.12.10 returned the same order. The [upstream entry](https://github.com/jdx/mise/blob/main/registry/oxfmt.toml) agreed.

## Controlled comparison

Windows x64, Node 26.15.1, oxfmt 0.83.0 in both forms. The native executable came from the upstream Windows x64 ZIP. This compares the artifacts directly. It does not exercise mise installation for every platform.

In an empty directory, install `oxfmt@0.83.0` locally with npm. Run the package entry point using `node node_modules/oxfmt/bin/oxfmt --write sample.js` and repeat on a fresh copy using the extracted binary. Use one target per invocation and inspect both the bytes and exit status. The initial samples had no trailing newline.

| Input | npm | Standalone |
| --- | --- | --- |
| `.js` · `const x= 42` | Changed, 0 | Changed, 0 |
| `.astro` · `<div>   hi   </div>` | Changed, 0 | Changed, 0 |
| `.mdx` · `#   Title` | Changed, 0 | Unchanged, 2 |
| `.hbs` · `<div>  {{foo}}  </div>` | Changed, 0 | Unchanged, 2 |
| `.mjml` · `<mjml><mj-body></mj-body></mjml>` | Changed, 0 | Unchanged, 2 |
| `.svelte` · `<script>let x= 42</script>` | Unchanged, 2 with defaults | Unchanged, 2 |
| Same Svelte file, Svelte 5.62.0 installed and `{"svelte":true}` in `.oxfmtrc.json` | Changed, 0 | Unchanged, 2 |
| Pipe JS into `--stdin-filepath sample.js` | Formatted the buffer | Rejected the option |

Installing Svelte without enabling the option still gave exit 2. This matches the [language support notes](https://oxc.rs/docs/guide/usage/formatter/language-support.html). The [CLI code](https://github.com/oxc-project/oxc/blob/oxfmt_v0.83.0/apps/oxfmt/src/cli/command.rs#L48-L104) gates stdin on the napi feature. In a mixed JS and MDX invocation the standalone executable reported one processed file. Check the file count even when the command succeeds.

## Applying the result

The December 16–17 audit covered 25 active non-fork repositories. Fifteen consumers qualified. The migration kept the existing version and lock targets and left the user-wide formatter alone because it can run in unrelated projects. Check both editors and file-based hooks.

[hk-config 345](https://github.com/risu729/hk-config/pull/345) added opt-in standalone operation while keeping the step name and npm behavior. [renovate-config 3035](https://github.com/risu729/renovate-config/pull/3035) already handled release prefixes in 3.24.2. Consumers used 3.25.0. Three Renovate 45.32.2 tests passed and the 0.82 to 0.83 lock update covered seven environments. A separate [test startup change](https://github.com/risu729/dotfiles/pull/4938) landed before the last consumer. Follow-up CI work in [github-notification-cleanup](https://github.com/risu729/github-notification-cleanup/pull/515) and [fuyugomori](https://github.com/risu729/fuyugomori/pull/36) was separate.

### Rollout

[hk-config](https://github.com/risu729/hk-config/pull/345) · [infra](https://github.com/risu729/infra/pull/360) · [nebus](https://github.com/risu729/nebus/pull/121) · [dotfiles](https://github.com/risu729/dotfiles/pull/4933) · [tsconfigs](https://github.com/risu729/tsconfigs/pull/1215) · [renovate-config](https://github.com/risu729/renovate-config/pull/3070) · [biwa](https://github.com/risu729/biwa/pull/1800) · [kogane](https://github.com/risu729/kogane/pull/1990) · [kuebiko](https://github.com/risu729/kuebiko/pull/710) · [pateat](https://github.com/risu729/pateat/pull/2069) · [tayori](https://github.com/risu729/tayori/pull/88) · [suguri](https://github.com/risu729/suguri/pull/154) · [railnet](https://github.com/risu729/railnet/pull/106) · [fuyugomori](https://github.com/risu729/fuyugomori/pull/32) · [github-notification-cleanup](https://github.com/risu729/github-notification-cleanup/pull/512) · [fumi](https://github.com/risu729/fumi/pull/510)

## Auditing older workarounds

On 2026-11-07 a separate review sampled 32 recently active repositories including forks. Twenty-one had source or configuration inspection and eleven had search coverage only. The following findings describe the versions examined then. Use the [tracking project](https://github.com/users/risu729/projects/3) for current status.

The review compared [mise source](https://github.com/jdx/mise/tree/2ba846939c61dc86e2e248b0a54e2d7b0ae126f4) with installed mise 2026.11.3 and [hk source](https://github.com/jdx/hk/tree/e26ff9a6ee9bb125af885a203e7f500d7dcdd6dc) with hk 2.11.1. The removal test pinned Renovate 44.217.0. The audit reopened the TaskDecl boundary and full Rust profile checks after finding that narrower fixes had been marked complete. The doctor run also reported unrelated shim diagnostics. It established the behavior of the lazy-tool diagnostic without establishing a clean exit.

| What appeared resolved | What remained a separate question |
| --- | --- |
| Required host components in existing Rust toolchains | Verify the entire complete profile against release and host membership, including Windows GNU components. |
| Task declaration merge behavior | Test that declarations merge before a single runtime resolution. An auxiliary presence map on runtime tasks does not establish that property. |
| Per-tool Python for locked Python packages and intentional lazy installs in doctor | Test selectors, stale locks and an intentionally broken installation separately. |
| Schema support for an ignored rust_cache.verify setting | A schema accepting the spelling does not demonstrate runtime verification. |
| Removing source-host credentials during Sigstore origin rewrites | Check intended replacement-host credentials and request-specific behavior independently. |
| Invalidating a same-size edit with preserved mtime | Unix ctime results do not cover every Windows filesystem. |
| hk 2.11.1 preserved inherited commands in amended steps | Test local steps shadowing, unknown typed Pkl members and Rust inner attributes independently. |
| Native dependency detection | Check pnpm lockfile detection, host selectors for bootstrap, eza in a cold safe-mode run and the exact dependency identity that drives update rules. |

The original audit recorded three cleanup PRs as open. A fresh read on 2026-12-20 JST confirmed merges of [hk-config 249](https://github.com/risu729/hk-config/pull/249) on Nov 9 UTC, [dotfiles 4706](https://github.com/risu729/dotfiles/pull/4706) on Nov 10 and [renovate-config 2901](https://github.com/risu729/renovate-config/pull/2901) on Dec 11. Check release age for tags and same-tag digest changes separately. See [the container timestamp issue](https://github.com/risu729/renovate-config/issues/2898).
