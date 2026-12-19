# Claude Duet

A fresh scheduled session could read a repository through a connector while Git failed before clone. Waking a task that already had the repository attached was the working design. Sending output to that task alone did not give the scheduled session its credentials.

This page records a four-way comparison on 2026-12-13 JST, an attachment test on Dec 16 and a connected Windows session on Dec 18. The scheduled test ran once, read-only. A temporary channel was archived after testing. Hosted builds were unrecorded. See the [original comparison](https://github.com/risu729/techo/blob/373bb45/ref/duet/environment.md).

## Access by execution mode

“Listed” means the tool appeared but was not exercised. “Unknown” means the test did not establish availability. The connected thread had a repository attached.

| Operation | Main chat | Connected thread | Fresh scheduled session | Test channel |
| --- | --- | --- | --- | --- |
| Bash | Worked | Worked | Worked | Worked |
| Authenticated repository Git | No authentication | Worked for the attached repository | Authentication failed | No authentication |
| GitHub through portal | Read succeeded | Read succeeded | Read succeeded | Read succeeded |
| Additional portal and Google reads | Unknown | Worked | Worked | Worked |
| Web search and retrieval | Unknown | Worked | Worked with cached content | Worked with cached content |
| Cloud browser | Unknown | Read a public event page | Opened a public test page | Available |
| Desktop Chrome | Earlier successful read | Read in two browsers | Tools absent | Listed |
| Offer desktop session | User started it from a card | Tool absent | Unavailable | Listed |
| Schedule and project controls | Available | Limited messaging | Post and wake only | Listed |
| Memory | Unknown in this comparison | Read succeeded | Read succeeded | Own folder writable, main memory readable |
| Response | Post to chat | Reply in thread | Post | Post |

The thread inventory included remote scheduling tools in a separate namespace. That listing did not establish access to the main chat's scheduling controls. Neither an app's tool count nor the label “thread” establishes which repository is attached.

## Connected thread runtime

| Component | Result |
| --- | --- |
| Host | Ubuntu 24.04.5 LTS, Linux 6.18.44, x86-64, four visible CPUs, 15 GiB RAM and no swap |
| Storage | Root reported 252 GB with roughly 60 GB writable. Project files used an rclone mount. |
| Time | Shell and cloud browser used UTC. Convert explicitly when scheduling across time zones. |
| Languages | Python 3.13, Node.js 22, npm 10, pnpm 10, Bun 1.4, Go, Rust and Cargo 1.97, uv 0.11 |
| CLI | Git 2.43, GitHub CLI 2.89, jq 1.7, ripgrep 14.1, curl, wget, tmux and psql 16 |
| Browser and documents | Playwright 1.63, ffmpeg 6.1, LibreOffice 24.2, Poppler and Pandoc 3.1 |
| Missing or incomplete | No SSH client, sqlite3, mise or local Chrome binary. Docker CLI was present but `docker ps` failed without a daemon. |

The container can be replaced after inactivity. Project files, repository commits and app memory were the durable stores identified in the survey. Use a unique per-thread project directory for intermediate notes. A long conversation can be summarized before the operation completes. Checkpoint the output location and the next verifiable action outside the transcript.

## Network and file retrieval

The shell proxy returned HTTP 403 at CONNECT for multiple public hosts, including `example.com`. GitHub access depended on the attached repository. No inbound listener was available externally. The separate search tool returned results including Japanese pages. WebFetch could serve a saved copy. On the same date a channel failed to retrieve connpass, while the connected thread read it with WebFetch, the cloud browser and desktop Chrome.

### A reference was returned, but the bytes were missing

On Dec 16 a connector returned a download URL for a PDF. Four checks isolated the failure.

1. The original result contained a URL without document bytes.
2. The shell failed at the proxy before reaching the host. An MCP resource read also failed to resolve that reference.
3. The cloud browser reached the site and showed a login challenge. Its network reachability said nothing about the shell's login state.
4. The session's environment editor could not change this runtime. The account settings offered **None** or **Limited** for shell access, with explicit domains and a package/storage category. Search, WebFetch and the browser had separate access paths.

Allowing a domain would address only network reachability. The login requirement remained untested from an enabled shell. Use a separately authorized client or an explicitly supported conversion response. Conversion was disabled or pending in the test. Do not claim a successful read until the bytes or converted content are available. For an acceptance test use a known synthetic PDF and compare size, digest and a visible marker.

## Repository and connector checks

The attached thread could use GitHub REST and Git for its repository. Two unattached repositories returned 403. General CLI authentication status reported failure while a scoped REST read succeeded. GraphQL and dependent PR commands failed. Use a read-only query against the intended repository to distinguish a failing account-wide check from missing repository access. Repository attachment belonged to the main session. See [lockfile generation](claude-code.md).

| Interface | Thread count | Scheduled count | Evidence |
| --- | ---: | ---: | --- |
| MCP portal | 159 | about 160 | Several reads succeeded. A read did not necessarily show a confirmation card even where the interface indicated it might. |
| Gmail | 31 | about 35 | Labels read. |
| Calendar | 9 | 9 | Calendar listing read. |
| Drive | 15 | 15 | Recent files read. Some files showed `canEdit: false`. Test the exact target's capability. |
| Docs, Sheets, Slides | 2, 9, 4 | 2, 9, 4 | Listed. No general write verification. |
| Claude Docs | 9 | 7 | Different inventories. |
| Other scheduled tools | — | about 37 artifact, 6 memory, 20 browser, 28 app and 9 remote | Inventory only. |

The portal checks read an upstream health report, capabilities, route availability, service statistics and account status. No tested route could wake Duet externally. A maps tool listing was untested. A read working without a prompt leaves scheduled write approval unresolved. Keep any test of writes separate, explicitly authorized and confined to disposable data.

## Browser, phone and desktop

The project cloud browser shared cookies, login state and clipboard across the project. Close the windows created for a finished task. The availability of a browser tool while the shell had no Chromium binary is expected for separate execution environments.

Claude in Chrome 1.0.112 showed two desktops. On Dec 13 the first ran Linux Chrome 159 and opened a public page signed out. The second ran Windows and landed on a signed-in dashboard. A [Claude Projects](claude-projects.md) observation the previous day numbered the operating systems in reverse order. Inspect the platform and select the current device ID. Do not persist the display number. See [tab and transfer failures](claude-in-chrome.md).

No phone control appeared in the thread. Reading forwarded text messages through a connector did not provide Android access. The scheduled run also lacked desktop Chrome and could not create a new interactive login. Stop at a human-only challenge.

### Remote session control

A main-chat offer required the user to press **Start**. The thread lacked the offer and computer-use tools. The test channel listed them without invoking them. Desktop Chrome access on Linux did not establish a Linux command bridge.

A read-only check in the resulting Windows session on Dec 18 found Windows 11 Pro build 26300 x64, PowerShell 7.7.0-rc.1, command prompt, Git Bash 5.3.15 via MSYS2 and Ubuntu 26.04 under WSL 2. The PowerShell command named `bash` launched WSL. The Bash tool ran Git Bash. Git was 2.55.0.windows.3 and WinGet 1.30. The session began outside a repository.

GitHub CLI 2.98.0, Node and Python existed under mise while absent from the ordinary search path. The first `python.exe` was a Store stub and `py` was absent. Check `Get-Command` and `mise which` before concluding an installation is missing. Record the selected shell when copying paths or commands between tools.

## Skills, projects and transfers

The thread's skill listing had several distinct sources.

- App skills covered connector discovery, task and calendar cards, brief delivery, writing style, mail attachments, Workspace, pages, screenshots, charts, spreadsheets, expenses, ordering, rides, reservations, specialist agents and onboarding.
- Built-ins included Claude Docs, Workspace, computer use, both browsers, research, artifact emulation, spreadsheets, slides, PDFs, word processing, skill authoring, briefings and memory import.
- A plugin supplied development tools including Cloudflare, Wrangler, Workers, Durable Objects, Agents SDK, GitHub stacks, design questions, web performance and app development. Code review, simplification, security review, project initialization and visualization also appeared.
- Fifteen repository skills were missing from this listing. The thread started outside the checkout. Repository symlinks alone had not registered them. Read the repository instructions first and open the selected `.agents/skills/<name>/SKILL.md` from the intended revision.

A thread read another project's timeline and thread list, but its project file listing was unavailable. The thread offered text with `send_message` after resolving the destination. File attachment depended on channel context. A later destination lookup offered a user-mediated card. No delivery trial was made in the Dec 13 read-only comparison.

The main chat exposed project and thread messaging, thread creation, task waking, triggers and channel creation. Use project files only within their sharing boundary. For another project, supply a repository link or an approved shared file and confirm that the recipient can read it. A successful post and a recipient executing work are different outcomes.

## Scheduled work

In the Dec 11 test, the routine forced a new session. Specifying a persistent session failed. Naming a destination task changed where a message appeared without attaching its source repository. The new session inherited main-chat settings and had no attached source. It could neither clone successfully nor add a repository. A Dec 13 read-only run confirmed that limitation.

A working pattern was to keep the trigger small and wake an existing task with the repository attached. The recorded minimum interval was 60 minutes. PR events required a registered watching thread. A webhook route to a separate Claude project did not wake Duet.

A daily limit interrupted scheduled work even though a longer allowance existed. The observed project and Duet could share quota constraints. An empty scheduled invocation still incurred context setup cost. Measure actual starts, successful checks and blocked attempts separately. Do not assume a second surface provides independent failover.

[Scheduling practices](../agents/scheduled-tasks.md) · [Tools](./)
