# Choosing an execution environment

Start with the operation that must actually succeed. A scheduled review needs a trigger, access to the correct repository, a durable checkpoint and a way to report exceptions. It may never need a browser. An interactive browser check needs the right profile and a way to handle login, even when a terminal is available.

## Evidence from December 2026

These examples compare specific tests. Follow each product link for dates, versions, untested cases and source records.

| Environment | A path that worked | A boundary the test exposed |
| --- | --- | --- |
| [Claude Projects](../tools/claude-projects.md) | Fresh scheduled thread with project connectors | Reminder tied to a paused session expired. A cloud GitHub proxy limited branch and API operations. |
| [Claude Duet](../tools/claude-duet.md) | Wake an existing repository-connected task | Choosing the destination of a scheduled post did not attach that repository to the new session. |
| [Dot](../tools/dot.md) | A parent and a native child using the same cloud PC exchanged a synthetic file | Write access depended on the child. An API connector worked independently of shell Git. |
| [Grok Bot](../tools/grok-bot.md) | Separate desktops could access a common browser profile and shared files | Different displays offered no assurance of independent sessions. A message could wait for the next activation. |
| [Muse](../tools/muse.md) | An interactive side chat selected a connected desktop Chrome by name | Scheduled runs showed evidence of a cloud browser under the same target names. |

### A repeatable access check

Run a small control from the actual entry point. If unattended behavior matters, repeat it from a one-time schedule. If delegation matters, launch a fresh child and record its own result.

1. **Trigger.** Record whether the job was configured, started and completed. Capture its mode, time zone, build if available and whether a source was attached.
2. **Filesystem.** Plant a harmless unique marker in the intended shared directory. Compare its digest from the other process. Reverse the test in a separate file if writes are allowed. Repeat after an idle restart to test durability.
3. **Repository.** Check a read of the expected commit through Git and through the intended API independently. An account status command may fail under a scoped proxy. A successful read cannot establish push or merge authority.
4. **Browser.** Use a synthetic page with a distinct marker per profile. Verify the visible state before touching a real session. Close only the test tabs.
5. **Connector.** List the schema and run a harmless operation with an expected result. Distinguish authentication, availability, execution and visibility of a returned file. See the [MCP test guide](../research/mcp/testing.md).
6. **Completion.** Compare the result with the original success condition. Persist a checkpoint only after verifying it. Keep sensitive configuration and private logs out of the report.

### Avoiding interference

Assign one writer to each checkout, shared browser profile or physical device. Separate tabs can still share an account. Split independent reading or tests across isolated outputs. Once the workers return, compare their conclusions against the current revision. A change to a dependency, base branch or browser identity can invalidate earlier evidence.

When a human must complete an approval or challenge, preserve the pending screen. A handoff should identify the intended operation, its current state and how to confirm success. Never copy credentials or pending authentication URLs into a durable ticket.

A fallback that consumes the same quota or depends on the same unavailable machine may fail at exactly the same time. Record what the fallback shares before describing it as independent.

[Agents](./)
