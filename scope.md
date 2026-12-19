# Where engineering knowledge belongs

Keep shared practices here. Research can start here while a project has no repository. For private projects, publish findings that readers can use without access to the deployment. Leave infrastructure, recovery instructions, decisions about a particular installation and operational evidence with the project.

When a public repository takes ownership of a topic, move its project-specific findings, fixtures, tests and scripts there. For example, when development of a browser MCP server starts in a public repository, move the [browser persistence research](research/browser/) and its reproducer there. Keep any comparison that still serves several projects here and link to the implementation.

Verify the destination and update callers and links before removing migrated copies. Split mixed documents so the source retains any material it still needs.

Include the environment that explains a result, such as OS, build, execution mode and connection type. Omit private motivations, account identifiers, credentials and internal logs. Follow the [link policy](development/links.md).
