# Limiting what MCP clients can do

**Do not switch tools on or off in the MCP Portal to limit what a client can do. If a permission needs a limit, set it upstream, in the MCP server or the service behind it.** The owner decided this on 2027-01-02 at 10:12 UTC.

- **Upstream limits.** Examples are the scopes that the server grants to whoever is signed in, and the permissions of the token or app that it uses.
- **No limits for single clients.** At present, no client gets fewer tools or permissions than another.
- **Designing tools.** Do not split tools, or reject a design, only so that the portal can turn part of it off.

Hiding a tool in the portal [does not limit the credential behind it](../research/mcp/github-server.md#limits-of-hiding-tools).

[Naming MCP tools](mcp-tool-names.md) · [Supported MCP version](mcp-version.md) · [Development](./) · [Handbook](../)
