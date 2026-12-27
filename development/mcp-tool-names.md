# Naming MCP tools

**Separate the words in an MCP tool name with `_`, never with `.`.** Write `example_context_open`, not `example.context.open`. The owner decided this on 2026-12-27 at 11:31 UTC.

The [MCP specification](https://modelcontextprotocol.io/specification/2026-07-28/server/tools#tool-names) allows dots, but some clients do not. Claude Code does not reveal the problem: in a session on 2026-12-27 it listed dotted tools with `_` instead.

## What happened in Antigravity

On 2026-12-27, the Antigravity desktop app was connected to a Cloudflare MCP Portal with 251 tools from 11 servers. It struck through 57 tools and they could not be used. Those 57 all came from one server, and they were the only tools with a dot in their names. One read tool from each of four other servers was tried, and all four worked.

The dot as the cause is inferred from this match. Nobody has confirmed yet that renaming the tools fixes it. Two open reports, neither with a reply from Google, describe the same behavior:

- [Antigravity CLI 1.5.21](https://github.com/google-antigravity/antigravity-cli/issues/2445) drops every tool with a dot in its name. Its log says that the name `mcp_<server>_<tool>` violates `^[a-zA-Z0-9_-]{1,64}$`.
- [Antigravity desktop 2.43.1](https://github.com/google-antigravity/antigravity-cli/issues/2874) strikes through every tool of a server whose configured name contains a space. The CLI log shows the same pattern, and renaming the server fixed it.

The pattern also limits the whole name to 64 characters, including the prefixes that the client and a portal add. A long tool name can therefore fail without a dot.

[Supported MCP version](mcp-version.md) · [MCP research](../research/mcp/) · [Development](./) · [Handbook](../)
