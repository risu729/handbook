# Changing infrastructure managed as code

Change anything managed as code through the repository that declares it. Do not write to it through an MCP connector or locally signed-in credentials, such as a CLI session or an API token. This includes creating a resource that belongs in that code. Reading through either route is fine.

**When permissions block the change in code,** stop and work out how this kind of change should be made from now on. Propose that to the owner, for example a narrower grant, a new workflow or a different owner for the resource. A connector or a local login that happens to have enough access is not a substitute for the missing procedure.

**A manual change is an exception.** Make one only with the owner's explicit approval of that manual change. Then follow the managing repository's procedure for recording it and bringing the code back in line, such as [infra's reconciliation rules](https://github.com/risu729/infra/blob/main/AGENTS.md#terraform-and-remote-changes).

For example, creating a Worker needs account-wide access that an application's deployment credential lacks. Several Workers were first created with one-off API calls, which left no procedure for the next one. The better answer was a [reviewed workflow that creates an empty Worker](https://github.com/risu729/infra/blob/main/docs/adr/0010-private-worker-creation.md) once the owner approves each request.

[Agents](./) · [Handbook](../)
