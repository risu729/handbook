# Choosing a programming language

- **TypeScript over JavaScript.** Use strict TypeScript for new JavaScript-runtime projects, including Cloudflare Workers, packages and Node scripts. Avoid starting new projects or scripts in plain JavaScript.
- **Rust for core logic and systems work.** Prefer Rust to Go. Go is fine whenever it suits the work better, for example when the dependencies it needs are easier to handle. In a TypeScript and WebAssembly project, keep heavy core logic (such as cryptography, normalization, parsing and domain rules) in Rust rather than splitting it across JavaScript and WebAssembly.
- **Use well-maintained dependencies.** External crates in Rust and packages in TypeScript are welcome when they are stable and actively maintained. Judge stability by maintenance and ecosystem adoption rather than version number, and prefer an established library over hand-rolling common infrastructure. See [Choosing frameworks and libraries](frameworks.md) for current defaults.

[Starting a repository](starting-a-repository.md) · [Choosing frameworks and libraries](frameworks.md) · [Development](./) · [Handbook](../)
