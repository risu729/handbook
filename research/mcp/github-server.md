# Choosing tools of the GitHub MCP server

The default tools of [GitHub's MCP server](https://github.com/github/github-mcp-server) include none for Actions or Discussions and cannot create or edit labels. A client that cannot send custom headers has only the URL to choose others. On 2026-12-24, version 1.14.0 ran locally in HTTP mode with a dummy token, and `tools/list` was read for several paths.

| Path | Tools |
| --- | --- |
| `/x/actions` | 4, one of them writes |
| `/x/discussions` | 5, one of them writes |
| `/x/labels` | 3, one of them writes |
| `/x/all` | 91, of which 34 write |
| `/x/all/readonly` | 57, all marked read-only |
| `/x/actions,discussions,labels/readonly` | None |

One path selects one toolset or all of them. Several names in one path give an empty list and no error. The `X-MCP-Toolsets` header combines toolsets. A Cloudflare MCP Portal sends custom headers only to a server with a fixed credential (`auth_type = "bearer"`), so combining toolsets in one server with OAuth takes `/x/all`, with the rest hidden in the portal.

The hosted server offers more than the release. On 2026-12-25 a portal received 161 tools from `https://api.githubcopilot.com/mcp/x/all`, including some that version 1.14.0 does not have. Hide new tools by default, and check the list again from time to time.

## Limits of hiding tools

Hiding a tool does not limit the token. Give the GitHub App only the permissions that the visible tools need, so that most hidden tools fail if they are called anyway. Tools that share a permission still work. Changing labels needs Issues write, which also covers the issue tools. A separate App for a second set of tools keeps the two sign-ins apart.

Two permissions reach further than the tool names suggest:

- With Actions write, a client can start every workflow that has `workflow_dispatch`, deployments included. Neither the App nor a portal can allow single workflows.
- With Actions read, it can read the logs and artifacts of private repositories.

## Repeating the local check

```sh
go install github.com/github/github-mcp-server/cmd/github-mcp-server@v1.14.0
github-mcp-server http --port 8080 --listen-host 127.0.0.1
```

Send `initialize` and `tools/list` to each path with an invented token that starts with `ghu_`. Listing tools makes no call to GitHub. The hosted server answers 401 without a valid token for any path, so a 401 does not show that a path exists.

[Turning off the server's cards](apps.md#turning-off-the-github-servers-cards) · [Portal authentication and catalog refresh](portal.md) · [MCP research](./)
