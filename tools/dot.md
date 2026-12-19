# ChatGPT Dot

A task can use a connected service, run in a cloud PC or reach a separate desktop. Each path can have a different browser, filesystem and Git identity. In the Dec 2026 trials the GitHub connector wrote successfully while a Git operation from a cloud PC could not even reach authentication.

These are observations from two configurations, A and B, on Dec 15–19 JST. Hosted build numbers were unavailable. For current product guidance see [computers and apps](https://learn.chatgpt.com/docs/dots/computers-and-apps) and [tasks and memory](https://learn.chatgpt.com/docs/dots/tasks-and-memory).

## Picking an execution environment

| Path | What worked | What to recheck |
| --- | --- | --- |
| Chat and cloud apps | An Android and a Windows client could request work from the same Dot. Search, connected services, scheduling and notifications were available. | A configured cloud service can work while the desktop is offline. Check the specific chat's permissions. |
| Cloud PC | Linux shell, files, document conversion, browser interaction and public forms. A downloaded PDF was checked after a submission. | A browser confirmation and an independently verified artifact are separate evidence. Desktop files and cookies did not follow automatically. |
| Connected Windows PC | Offline on Dec 15. On Dec 16 parent and child independently reached a shell. The parent read existing calendar state in Chrome. The child checked GitHub CLI authentication and HTTPS repository reads. | Verify online status, browser selection, file visibility, login and operation-specific permissions each time. A browser read says nothing about a calendar API grant. |
| New chat or scheduled task | Separate work could be monitored in its own chat. A one-time task was created, inspected and observed to start. | An unattended session reaching the same signed-in desktop browser was unverified. |

The Dec 15 cloud PC ran Debian 13 x86-64 in JST with Git 2.56.1, Python 3.12.16, Node.js 24.24.0, curl 8.14.1 and Poppler. GitHub CLI was installed without a login. A visible processor count cannot establish a dedicated allocation.

## Connector checks

On Dec 15 the portal inventory contained seven upstream services. The results below separate tested actions from an advertised operation. A portal grant did not sign the cloud PC into `gh` or expose a desktop's local MCP settings.

- A mail connector supported search, body comparison, draft revision and submission. A service accepting the request leaves delivery and reply status open. Check the response separately. A mail rule change tested one narrow write path.
- The GitHub connector read and wrote private repository content and worked with PRs and issues. Check permissions separately for each owner, repository and action.
- A collection service exposed its schedule and prior results. This demonstrated read access only. A routing service being listed gave no proof that Dot could receive a wake event.
- Maps, Workspace apps and browser sessions represent different grants. A place search tells you nothing about access to a Drive document. A mail connector alone cannot establish a native Gmail trigger.
- Document, spreadsheet, slide, image and file creation did not establish access to existing files in a third-party service. Use a test file in the intended location.

## Sharing a cloud PC with a child

On Dec 16 the parent selected the cloud PC before launching a native child. The child kept the same selection. Both trials used a temporary directory and harmless random data.

| Check | Configuration A | Configuration B |
| --- | --- | --- |
| Parent writes a marker, child reads and compares SHA-256 | Match | Match |
| Child writes a reply in the directory, parent reads it | Untested with a read-only child | Match |
| Hashes of boot and machine IDs, mount and UTS namespace identity | All matched | All matched |

To repeat, give the child the file path without the expected answer. Compare the digest at the parent. If the child can write, reverse the direction with fresh data. Record only whether the identifiers matched. Clean up the test files. Avoid sharing the directory with unrelated tasks.

The observations support a shared shell environment within each pair. They do not identify the inference host or establish shared logins, sharing between configurations or storage in independently started cloud tasks. Repeat the experiment on the exact target. See [subagents](https://learn.chatgpt.com/docs/agent-configuration/subagents), [cloud environments](https://learn.chatgpt.com/docs/environments/cloud-environments) and the [private experiment](https://github.com/risu729/techo/pull/285).

### Scheduling parallel work

The Dec 16 session exposed up to seven concurrent slots. This is a sample. Split independent work by output file or worktree. Reconcile results at the parent and compare them with actual files before reporting. Serialize operations against one browser tab, hardware device or shared checkout even when different agents use different interfaces.

For an authorized Android test from a Windows host, check for an existing authorized ADB connection and the expected device. If `adb` is missing from PATH, check `%LOCALAPPDATA%\Android\Sdk\platform-tools\adb.exe`. A native phone command, a paired desktop and an ADB session are independent. The Dec 16 VM sharing experiment did not test phone control.

### Model and effort selection

Two native Dot configurations were tested on Dec 19. Each trial launched a fresh child with an explicit model and effort, without inherited history or tools. Its sole task was to return a unique fixed string. Each model was tested from the highest offered effort down. The test neither changed defaults nor opened a separate CLI or cloud task.

| Model | Efforts | A | B |
| --- | --- | --- | --- |
| `gpt-6.2-astra` | ultra, max, xhigh, high, medium, low | 6 exact matches | 6 exact matches |
| `gpt-6.2-sol` | Same six | 6 exact matches | 6 exact matches |
| `gpt-6.3-astra` | persistent, then the same six | 7 failures | 7 accepted requests followed by 7 execution failures |

Persistent was absent from the 6.2 choices. In both configurations the 6.3 failures reported an unsupported model for the account type. In B the 6.3 comparison ran separately after the 6.2 tests. No alternate model filled in for a failed child.

Use a different expected answer for each combination, for example `TEST_A_HIGH`. Keep candidate visibility, request acceptance, child completion and answer correctness in separate columns. This test measures dispatch and return only. It cannot measure performance, actual inference effort or availability in another account. [Trial record](https://github.com/risu729/techo/blob/373bb45/ref/dot/native-subagent-model-efforts-2026-12-19.md).

## Git transport failures

On Dec 16 in configuration B, direct SSH to GitHub on port 22 stopped at name resolution. GitHub's [SSH over port 443](https://docs.github.com/en/authentication/troubleshooting-ssh/using-ssh-over-the-https-port) host also failed direct resolution. The configured proxy timed out on CONNECT and refused the SOCKS connection. The SSH server never evaluated a key.

The authorized API connector could still write, as recorded in [the transport report](https://github.com/risu729/techo/pull/287). Git authentication on that machine remained unverified. First retest reachability in an approved environment. Verify the host key, try a read-only Git operation and check an authorized branch with a dry run. An API write cannot substitute for a Git write test. Configuration A's SSH path was untested.

## Scheduling and delivery

The [Dec 15 survey](https://github.com/risu729/techo/blob/373bb45/ref/research/dot-schedule.md) distinguished three ways to start a task.

| Trigger | Example | What to verify |
| --- | --- | --- |
| One-time or recurring | Check for a response on three dates at a specified local time. | Set a time zone and a stopping rule. Record actual start and notification delivery separately. |
| Conditional polling | Read a service each day. Notify only on a change requiring attention. | A successful negative check differs from a failed read. Suppress duplicates and stop once another reviewer resolves the item. |
| Supported app event | The UI described Gmail filters for sender, subject and thread, plus certain Slack posts and GitHub PR events. | Confirm the exact connection, event and subscription. Registering an upstream on a portal alone does not install an event trigger. |

Check that the schedule exists independently of any date written in a document. The observed controls allowed changing instructions and timing, pausing and resuming, and immediate execution for eligible tasks. A scheduled review and a message sent to another agent are different mechanisms. Establish how the recipient wakes and how completion is acknowledged.

For example, check a synthetic dependency PR every three days for up to four runs. Stop at merge, closure or the fourth run. If an event or another agent already reported the same head and check result, record the completed check without repeating the notification. No monitoring instruction by itself authorizes an external change. See the [scheduled form trials](../research/mcp/compatibility.md).

[Environment notes](https://github.com/risu729/techo/blob/373bb45/ref/dot/environment.md) · [Comparison](https://github.com/risu729/techo/blob/373bb45/ref/dot/capability-comparison-2026-12-16.md) · [Tools](./)
