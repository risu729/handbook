# Model Context Protocol

What happens between a server advertising a feature and a user completing an operation? This collection compares direct connections, Cloudflare MCP Portal and real client surfaces in December 2026. Each result belongs to the version, route and session tested. For the version my projects should support, see [Supported MCP version](../../development/mcp-version.md).

## Start with a question

| Question | Study |
| --- | --- |
| Which parts belong to the protocol, an extension or a product? | [Feature catalog and prototype checks](features.md) |
| Does the same operation work in a chat, child or scheduled session? | [Client comparison](compatibility.md) |
| Why is a valid resource missing from a list? | [Core pagination, caching, subscriptions and rich results](core.md) |
| Who authenticated, and why does a new tool stay hidden? | [Portal authentication and catalog refresh](portal.md) |
| Does Stop halt upstream work? | [Progress and cancellation](cancellation.md) |
| Did the original call resume after consent? | [Form and URL elicitation](elicitation.md) |
| Which Google Drive calls fail without form support? | [Google Drive MCP approval forms](google-workspace.md) |
| How can a client get other GitHub tools than the default ones? | [Choosing tools of the GitHub MCP server](github-server.md) |
| Why does a client disable tools with valid names? | [Naming MCP tools](../../development/mcp-tool-names.md) |
| Can an embedded app make a return call? | [Apps and interactive controls](apps.md) |
| Did a file arrive, or only a reference? | [Files, downloads and filesystem operations](files.md) |
| Does a background task return its result in the poll? | [Tasks by version and Server Cards](tasks.md) |
| How did the agent obtain its instructions? | [Skills over MCP](skills.md) |
| Can a delivery start a new agent turn? | [Events, replay and wake](events.md) |

## Repeat a trial

Start with the [measurement method and local regression tests](testing.md). See the [fixture inventory](fixtures/README.md) for implementations and environment requirements. Local checks exercise only the included controls. They cannot update a historical product observation.

[Handbook](../../)
