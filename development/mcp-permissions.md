# Limiting what MCP clients can do

**When you build an MCP server, do not design it around switching tools on or off in the MCP Portal.** For example, do not split a tool by permission only so that the portal can hide one part. The owner decided this on 2027-01-02 at 10:32 UTC.

- **My own servers.** Show every tool in the portal, without a list of allowed tools. If a permission needs a limit, set it upstream, in the server or the service behind it. One way is a scope that the server checks.
- **Third-party servers.** The portal may limit which tools it shows. Hiding a tool [does not limit the credential behind it](../research/mcp/github-server.md#limits-of-hiding-tools).
- **Single clients.** At present, no client gets fewer tools or permissions than another.

[Naming MCP tools](mcp-tool-names.md) · [Supported MCP version](mcp-version.md) · [Development](./) · [Handbook](../)
