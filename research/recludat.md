# Recludat — a remote vault for a disposable browser

Design recorded 2026-12-16 and amended 2026-12-17 JST. Recludat is the chosen name for a future repository. This page preserves the decisions and synthetic results until it has a public home. [Pateat's change](https://github.com/risu729/pateat/issues/2142) belongs to the extension. No live enrollment, service deployment or end-to-end password manager compatibility is claimed.

## Responsibilities selected for v1

| Component | Receives and owns | Boundary |
| --- | --- | --- |
| Authenticated enrollment page | Opens the existing account key in the owner's browser | The master password stays in the browser. Stop if this cannot be implemented. Server-side password processing was an earlier alternative. |
| Sync Worker | Provider tokens and encrypted records | No user symmetric key or arbitrary decryption operation |
| Private Vault Worker | Protected key material needed for unattended read and use | Separate deployment, same-account [Service Bindings](https://developers.cloudflare.com/workers/runtime-apis/bindings/service-bindings/), named entrypoints per caller. No public, preview or workers.dev endpoint. |
| Remote extension | Scoped candidates, requested field values, current TOTP or a site-specific assertion | No provider token, account key, TOTP seed, private signing key or complete vault |
| Public browser MCP | Task operations | No vault-wide read or key custody |

The protected enrollment material must survive restart. Browser-only handling of the master password does not mean all future use occurs locally. A host able to read the key and all ciphertext remains highly trusted. WASM cannot conceal secrets from its host. A read-only product surface does not narrow an upstream token's scope.

Keep both client libraries in Rust, built for WASM, with ordinary TypeScript or JavaScript Workers loading the modules. Place request construction, decoding and validation in Rust where practical. Pass host I/O through narrow adapters. Keep provider SDK types inside the provider package. Earlier experiments with a small TypeScript client measured size, not an adoption decision.

## Evidence from synthetic inputs

### Local provider implementation

Windows x64, local workerd 2026-12-14 with compatibility date 2026-12-10, V8 16.0.141.12, esbuild 0.28.2. Used [Pateat at 210f6d0](https://github.com/risu729/pateat/tree/210f6d02b0bb616fa022246a13908800dcd382c4/packages/bitwarden) and [Bitwarden SDK at f946b43](https://github.com/bitwarden/sdk-internal/tree/f946b437c9c99f1f598d5a22d0596a704538ffc4). The npm internal SDK was 0.2.0-main.1293.

Load the matching JavaScript glue and precompiled module. Use a prepared synthetic vault, establish a local session, export test unlock material, dispose, serialize and reopen. Compare the expected fields using [the existing implementation](https://github.com/risu729/pateat/blob/210f6d02b0bb616fa022246a13908800dcd382c4/packages/bitwarden/src/local-crypto.ts). Synthetic v1, v2 and organization records matched. An independent fresh process also opened the v2 fixture. Sequential linear memory readings were 3, 35 and 35 MiB. Fresh v2 alone was 3 MiB. These are neither peak nor total heap measurements.

The initial harness had 401,964 bytes of JS and 8,712,803 bytes of WASM. A separate edit experiment had 402,261 bytes of JS. Its full internal view could change a synthetic name and round-trip three variants. A reduced display view can omit item keys, attachment keys and passkeys. It cannot serve as an update payload.

With a mocked provider, the tested transport rejected redirect-error mode until the `fetch_redirect_error` compatibility flag was enabled. Refresh, revision and sync parsing then passed against mock responses. Recheck the target runtime. No real provider HTTP was exercised.

### Rust bindings and the browser

Rust 1.99.0, wasm32-unknown-unknown, wasm-bindgen 0.2.130 web target, Chrome for Testing 159.0.8154.59 in a fresh MV3 profile and the same local workerd. The [extension loader](https://developer.chrome.com/docs/extensions/reference/manifest/content-security-policy) used the packaged module with the WASM CSP allowance. The [Worker loader](https://developers.cloudflare.com/workers/runtime-apis/webassembly/) statically imported the module into `initSync`. Both ran the same binary. A Chrome sandbox diagnostic appeared. No browser isolation guarantee follows from receiving a response.

| Variant | WASM bytes | Generated JS bytes | Exported classes |
| --- | ---: | ---: | ---: |
| Candidate-count client, mock API | 71,580 | 14,062 (6,135 minified) | — |
| Provider with vault WASM feature | 6,859,886 | 142,929 | 17 |
| Provider without that feature | 3,113,115 | 84,328 | 6 |

The tiny TypeScript comparison was 237 bytes minified. The Rust client serialized one request and validated the reply. Both hosts passed a localhost POST and rejected a wrong request ID, unknown version and malformed JSON. This test excluded authentication and actual filling.

The provider builds shared the same Rust source and starting lockfile, size optimization and stripped name and producer sections. Core internal and WASM support stayed enabled. Turning every feature off failed on threading and JS dependencies. With or without the vault binding feature both hosts passed strict handling of synthetic v1, v2, organization and saved-key v2 records, name edits and rejection of a wrong fixture password. The smaller WASM was about 55% smaller for this subset. Feature parity, current SDK licensing and upgrade compatibility require separate review. See [Pateat ADR 0005](https://github.com/risu729/pateat/blob/main/docs/adr/0005-bitwarden-local-crypto.md).

## Acceptance before real enrollment

1. Compare candidate selection and field values on identical synthetic records in both clients. Verify passkey assertions against origin, relying party and challenge, including negative controls. Avoid comparing signature bytes.
2. Connect simulated Sync and Vault deployments. Verify the public router and Sync cannot request arbitrary decryption. Inspect logs, error paths, traces, browser snapshots and restart state for accidental exposure.
3. Test initial enrollment and restart without resubmitting the password. Reject a stale generation after revocation, rotation, partial sync or rollback. Do not silently serve old data when synchronization fails.
4. Test multiple candidates, custom fields, matching rules, frames, TOTP and passkeys. Record the gaps in attachment handling, history, cancellation and conflict handling separately.

Writes, a separate ciphertext broker, independent per-item authorization service, automation-only vault, external trusted decryptor and CRX distribution remain outside v1. Any future write design must preserve unknown fields, check current revision and permissions and reconcile an unknown result before retrying. Keep fixture tests separate from authorization to connect a real account.

### Additional compatibility gates

Validate browser-side Argon2id and supported legacy account formats on synthetic inputs. Exercise key rotation and organization records against the local Pateat reference. Reject unsupported formats explicitly. Publish a complete generation atomically and simulate an interrupted write just before publication. A rollback must still respect the revocation watermark.

Leave room for a future write handler with its own entrypoint, schema and authorization. The command handler must not receive the user key, wrapping secret, grant signing key, provider token or bulk cache binding. The v1 comparison omitted server writes.
