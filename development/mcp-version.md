# Supported MCP version

All my projects are intended to support only [MCP 2026-07-28](https://modelcontextprotocol.io/specification/2026-07-28). Build new MCP support on that version alone.

Some projects also support older versions today. They do not have to drop them right away. Before removing an older version from a project:

1. Check whether the clients that use the project support 2026-07-28. Test the connection each client really uses, directly or through a portal. The [client observations](../research/mcp/compatibility.md) are a starting point, but each result covers only the version, route and session tested.
2. With those results, consider whether the older version can be removed. Keep it while a client still needs it.

[Development](./) · [Handbook](../)
