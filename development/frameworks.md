# Choosing frameworks and libraries

Ask the owner before adopting a major framework or a similar project foundation (for example, a frontend framework or a new application runtime). Give the choice you recommend and the reasons for it. Building without a framework or standard library—such as a plain HTML/CSS/JS web page or a hand-rolled HTTP router—is also a choice to ask about.

Prefer modern, well-maintained options over hand-rolling common infrastructure, even in small repositories that may grow later.

## Default libraries

Start from these defaults when they fit the project. Ask the owner with reasons when proposing an alternative, adding a heavier dependency, or building without one.

| Area | Default | Notes |
| --- | --- | --- |
| HTTP routing (Cloudflare Workers) | [Hono](https://hono.dev/) | Use from the start instead of hand-written URL and method dispatch. |
| Schema validation (TypeScript) | [Valibot](https://valibot.dev/) | Share schemas across request parsing, configuration and protocol boundaries. |
| Test runner (TypeScript) | [Vitest](https://vitest.dev/) | Avoid per-file custom build scripts to run tests. |
| SQL on Cloudflare D1 | [Drizzle ORM](https://orm.drizzle.team/) | Fits D1 migrations and typed queries. |
| SQL on Durable Objects | Raw `storage.sql` | Use a `schema_migration` table inside `storage.transactionSync()` (Durable Object SQLite does not support `PRAGMA user_version`). Avoid an ORM here to keep bundle size small and prevent bound values from leaking into error messages. |
| Rust-to-TypeScript types | [`ts-rs`](https://github.com/Aleph-Alpha/ts-rs) | Export types from pure-Rust crates without adding dependencies or bytes to production `.wasm` binaries. |
| Rust common utilities | Standard maintained crates | Do not hand-roll common plumbing such as error types (`thiserror`), Unicode normalization (`unicode-normalization`), encodings or third-party license notices (`cargo-about`). |

## When to skip a library

Do not pull in a heavyweight abstraction where the language already covers the need cleanly. For example, model simple server-side or Durable Object state machines with TypeScript discriminated unions rather than adding a state-machine library such as XState.

## Keeping defaults current

These defaults reflect current choices, not permanent locks. When a newer or better-maintained option clearly improves on a default, propose updating this page along with the reason.

[Starting a repository](starting-a-repository.md) · [Choosing a programming language](programming-languages.md) · [Development](./) · [Handbook](../)
