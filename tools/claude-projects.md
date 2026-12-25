# Claude Projects

Use a fresh session for an independent scheduled check and an existing thread for continuity. A project coordinator, its worker threads and a connected computer can have different tools. Verify the one that will actually execute the job.

## What was measured

On 2026-12-18 JST, a [read-only review](https://github.com/risu729/techo/blob/373bb45/ref/claude/environment.md) from Claude Duet inspected the available environments, projects and trigger metadata. No new project session ran for that inventory. The table combines it with prior project records from November and December, including the Dec 19 schedule update. Hosted version numbers were unavailable.

| Context | Evidence | Unknowns |
| --- | --- | --- |
| Coordinator | Earlier sessions used Bash, project memory, repository access, connectors, trigger creation, Chrome and a desktop bridge. | Current tool count, selected cloud environment and installed versions. |
| Project thread | Prior runs wrote to an attached repository, used connected services and selected Chrome on two operating systems. | Whether the thread has a separate cloud browser. Access to other projects needs its own test. |
| Scheduled session | Earlier runs wrote to the attached repository. A fresh session inherited project connectors. One scheduled run opened a page in Chrome. | Which desktop Chrome used, whether a bridge is available, and whether a new schedule can be created from that run. |
| Remote Control | A separate Windows session offered desktop files and commands, including WSL. | Inheritance of cloud connector credentials and project memory. |

The inventory showed multiple cloud environments and one active bridge. Naming a cloud environment in a setup request did not prove it was selected. An observed limit in [Duet](claude-duet.md) does not establish the same limit in Projects. In particular, a Duet schedule lacked Git credentials and the desktop Chrome tools.

## Scheduled sessions

| Mode | Recorded behavior | Design choice |
| --- | --- | --- |
| Existing thread | On Nov 25 a reminder bound to a paused session expired without delivery. A different recurring health check continued successfully in a fixed session. | Use for work whose context belongs to that thread. Keep a durable record of deadlines. |
| New session on each trigger | `create_new_session_on_fire` created a fresh project thread with project connectors. A per-trigger connectors parameter was unavailable in the tested organization. | Supply the review scope, current source of truth, last successful checkpoint and stopping condition. |
| API-only trigger | An empty JSON object started a receiver in the tested integration. A text body returned 403. | Keep the request in a durable queue and use the trigger solely to wake a reader when this design is already authorized. |
| Quota recovery | An additional wake mechanism appeared in trigger metadata. A quota stop had interrupted work previously. | Verify eventual execution. A wake attempt alone cannot advance a checkpoint. |

### A status check can outlive its purpose

A task that once reviewed open PRs was disabled on Dec 19 after responsibility had moved. It remained visible in the inventory. Two other recurring jobs had stopped on Dec 12. An API receiver and an independent periodic check could remain active. To audit coverage, compare enabled state, last actual execution, destination and what each job now reads. The mere presence of a schedule, or of a date in a queue, does not establish that any running job consumes it. Disabling a redundant project monitor did not retire daily dependency checks.

### One daily run with a thread health check

This practice applies only to Claude Projects. Each project with a daily check has exactly one recurring task for it. It runs once every morning, always in the same fixed thread, so that a run can see what the previous run did. One run does the [daily development review](../agents/scheduled-tasks.md) first, then the thread health check, then at most one report. Other recurring checks a project makes each morning belong in the same run. On 2026-12-24 JST the owner chose this over separate tasks and reporting threads. A project that only has a weekly task keeps it as it is. Keep the resume point in a durable place, such as a project memory document or a file in the project's shared folder, and rebuild the state from it, because a long-lived session can lose context. Every run, quiet or not, records there when it ran.

The thread health check watches threads, not repositories. Run it even when the review before it could not be finished.

1. List the project's threads. Read the latest messages of every thread that is working, blocked, stopped or failed. Leave out the thread the run itself uses.
2. Nudge a thread once if its last turn failed or its machine stopped, and record the nudge at the resume point. If the same thread is still stuck at the next run, list it for the owner instead of nudging again. Do not nudge a thread that is blocked on the owner. List it instead.
3. Ask a thread to resolve itself when its work is finished and it waits on nobody: no open PR, no pending decision and no review or answer owed by the owner. Do not message a thread that is already resolved, because a message reopens it.

If anything needs reporting, post one report covering every check in the run. Give each open thread a line with its state and what it waits on. Put everything that only the owner can do in one list, and write each item once even when more than one check found it. When there is nothing to report and nothing waits on the owner, post nothing. Open threads that need nothing, unchanged held items and PRs left to other maintainers are not reasons to post. Report a repository or thread that could not be read, or a check that could not be finished. When nothing needs the owner and no PR from the run is waiting on CI, resolve the run's own thread.

When merging existing tasks, carry their rules on merging, ownership and exclusions over unchanged. Save and read back the combined prompt before disabling the old tasks. Disable them instead of deleting them so that the change can be reversed.

To check that the run works, read the task's enabled state and the time it last actually ran, then find the report from that run or, after a quiet run, the run time it recorded at the resume point, which should match the task's last actual run. A quiet run leaves no report, so a missing report alone does not show that the run failed. A configured schedule or a delivered wake alone does not show that the run reviewed anything.

### Delivery through a relay

The historical API receiver created a new thread per call. A continuation then requested a worker for the durable queue. A receiver that can start without a body can retrieve the pending item by its own authenticated queue access. Test an empty queue first. Then enqueue one synthetic item with a unique ID and compare these stages independently.

1. The sender stores the request and verifies it is readable.
2. The relay accepts the wake request.
3. The receiver starts a session.
4. The worker reads the intended item and records completion exactly once.

One Dec 1 relay returned HTTP 200 while the destination was quota-blocked. No worker ran during the ten-minute observation. On a retry, inspect the item and existing acknowledgements first. A missing tool in a portal catalogue also needs a delivery check before replaying a request.

The recorded fresh-session trigger could not be edited in place. Re-creation involved changing the calling integration's credential. Treat that as an explicit migration with an approved cutover, a readback of the new configuration and removal of duplicate triggers. The text-body failure was tracked in [issue 102874](https://github.com/anthropics/claude-code/issues/102874) and [issue 112401](https://github.com/anthropics/claude-code/issues/112401). Recheck in the target environment before preserving a workaround.

## Memory, files and handoffs

A container replacement can remove the working directory. Project memory synchronized independently. On Nov 24, deleting a local memory file three times did not remove the server copy. On an authorized deletion, the project settings' Memory interface removed the source copy. Confirm what synchronized back in a fresh session. Keep repository rules in their owning files.

A project could receive text from another session. A destination lookup from Duet sometimes returned a user-mediated card. That lookup did not prove attachment support. Send a link to a durable, authorized file and check the recipient can open it. Remote Control did not receive ordinary follow-up messages in the observed setup, so include the task boundary and expected evidence in the initial instructions.

## A low-impact retest

Start a single authorized throwaway project thread with a synthetic repository and no sensitive data.

- Record OS release, visible CPUs, memory, free storage, time zone and executable versions. Do not infer Ubuntu or the toolchain from a Duet thread.
- Compare the selected cloud environment with those available. List tools and skills separately from connector status. Confirm the working directory and whether repository skills load automatically.
- Read a harmless public URL through each offered mechanism. Record reachability, freshness and authorization requirements separately.
- Check an attached Git remote and a scoped API read. If a write is required later, check the intended branch with an authorized dry run first.
- Verify each browser selection using a different synthetic page marker. Record only which marker matched.
- Run a one-time read-only schedule. Confirm the actual destination, tool list and checkpoint. Compare with an interactive run.

[Claude Code and action locks](claude-code.md) · [Browser and connector issues](claude-in-chrome.md) · [Tools](./)
