# Muse

An interactive side chat reached a signed-in desktop browser. A scheduled run with the same browser name opened an unsigned cloud session. For unattended work, test the actual trigger with a harmless marker before depending on desktop state.

These observations cover Meta Muse on 2026-12-13 JST, including a Linux VM, an Android app and Chrome on Windows and Linux. The model picker check was on Dec 12. Hosted builds were unrecorded. The [environment notes](https://github.com/risu729/techo/blob/373bb45/ref/muse/vm-environment.md) combine direct tests with features listed in the VM's bundled documentation. Feature inventories below describe what was offered. They do not imply every operation ran or remains available.

## Which context survives?

| Entry point | Context and execution observed | Consequence |
| --- | --- | --- |
| Main chat | Access to the VM, connectors, phone tools, scheduling and delegation | Check the active browser separately from the shell. |
| Side chat | Separate conversation history. Memory and past conversation search were available. The same VM, repository access, connector, phone, scheduling and child-agent operations were available in this test. | Supply the objective and current checkpoint. A browser inventory showing only cloud browsers missed two desktop targets that worked by name. |
| Scheduled run | No main-chat transcript in the initial context. Long-term memory was injected and searchable. The run checked the repository identity, pulled updates with explicit SSH configuration, listed 159 portal tools, found phone commands and listed scheduled jobs and children. | Browser routing differed. No approval card appeared for those checks. That says nothing about other operations. |
| Delegation | Parallel child agents with a depth limit. Browser and artifact work had dedicated paths. | Give children separate outputs. Recheck access and inspect the returned result. |

The memory file and conversation search can help locate previous work. Store a pointer to the authoritative document and the last completed action. Re-read the document before resuming. The observed model was Muse Spark. No manual switch was visible. The product described Wonder separately. No test compared model quality or plan limits.

## VM and toolchain

| Layer | Observed on Dec 13 |
| --- | --- |
| System | Ubuntu 24.04.5 LTS, kernel 7.0.0-56-generic, x86-64, four shared logical CPUs, 7.8 GiB RAM, Asia/Tokyo |
| Filesystems | 150 GB home volume, 7.5 GB root overlay |
| Runtimes | Node.js 24.22.1, Bun 1.4.4, Python 3.12.3. No Go, rustc, Cargo or uv in the initial inventory. |
| Command line | Git 2.43.0, ripgrep 14.1.0, jq 1.7, curl 8.5.0, OpenSSH 9.6p1, ffmpeg, tmux, flock, LibreOffice 24.2.7.2 |
| Selected tools | System GitHub CLI 2.102.0 and a separate 2.107.0 installation through mise 2026.12.6. Bash activation selected the latter interactively. |

Treat home as the persistence boundary described for this environment. A redeployment can discard the overlay and running processes. No controlled replacement test measured recovery here. A user-level systemd query failed to connect to the bus. A background process or tmux session alone gives no recovery guarantee.

For a job that must survive interruption, checkpoint an idempotent unit of work under the persistent directory. On the next invocation verify its marker, check for an already completed external effect, then resume. Compare `command -v gh` and `gh --version` in both shells. A noninteractive run can miss interactive mise activation.

## Transport, Git and credentials

- The VM reported an HTTP proxy with its trust configuration supplied by the environment. Direct protocols had separate permissions. An authorized SSH connection worked with **Settings → Permissions → Direct network protocols** configured to ask or allow. No public inbound port was available. The listed Tailscale connector provided outbound TCP.
- The login database and the shell disagreed about the home directory. SSH could therefore miss the intended configuration. The repository-local SSH command also disappeared after platform processing. A scheduled fetch failed until the caller supplied the configuration explicitly. Use absolute paths inside that configuration. With a preconfigured test remote, a read-only check is `GIT_SSH_COMMAND="ssh -F $HOME/.ssh/config" git ls-remote origin HEAD`. Verify that `$HOME` actually names the intended directory first.
- The SSH connection to GitHub used a hybrid NTRU Prime/X25519 key exchange with Ed25519 authentication and host keys. The negotiated exchange, user authentication and server identity are separate observations.
- Git over SSH worked while the local GitHub CLI lacked a session. API operations used an independently authorized GitHub connector. Check CLI status and the target repository separately before asking a job to open a PR.
- The bundled vault description used surrogate values and outbound substitution at a registered host. A script seeing a placeholder does not establish that the destination received credentials. Use a benign authenticated status check. Keep vault data and browser profiles out of fixtures.

## Browser selection and failure diagnosis

| Test | Result |
| --- | --- |
| Main and side chat, explicit cloud targets | `cloud 1` and `cloud 2` used different network exits. The generic cloud choice matched the second. Older `Environment 1` and `Environment 2` names were ignored. The shell used a separate rotating proxy exit. |
| Desktop extension from Android | Despite narrower guidance in the bundled docs, a request sent from Android selected Windows and Linux Chrome separately. An interactive call still worked after closing the Muse tab. The extension used the target browser's profile and installed extensions. |
| Scheduled desktop selection, two runs | An ordinary public page opened. A private repository showed a sign-in prompt and a 404. A protected site returned to login. No obvious substitution or offline warning appeared. |
| Scheduled route control | Windows, Linux and cloud labels yielded the same exit, Windows Chrome 158 user agent and English language preferences. The two numbered cloud labels also shared an exit. The measurements are consistent with cloud fallback. No device identity was independently reported. |

Reproduce with a disposable page that displays a different nonsecret marker in each profile. Record marker presence, whether a public control loads, and whether authentication is requested. Repeat from main, side and scheduled contexts. Equal IP addresses alone cannot identify a browser. If the marker is absent, stop before performing any account action. Use a cloud connector already authorized for that operation or return to an interactive session.

The cloud Chromium browser offered persistent profiles, vault-assisted login, verification-code handoff, challenge handling, user takeover and permission-dependent file transfers. The Chrome Web Store loaded. The extensions management page remained blocked even during takeover. The desktop extension also refused non-HTTP navigation, so neither route could reload an unpacked extension. Use a separate, authorized desktop maintenance session for that operation.

The extension blocked navigation to Muse itself. Use a side chat, scheduled run or child agent for follow-up. The Android in-app browser is another context and needs its own marker.

## Triggers and built-in features

- Cron starts an agent at a time or interval. Hooks poll for changes. No standard inbound webhook appeared in the tested setup. [MuseKnock](https://github.com/Code-Hex/MuseKnock) is a separate virtual-gadget design for delivering webhooks to a side chat. It was reviewed only. Verify delivery, permissions and licensing before considering it.
- Proactive suggestions could follow quiet periods or daily windows. Frequency, topics and permitted actions were configurable. Goals tracked commitments. Feed and Ideas presented generated articles and suggestion cards.
- The inventory included Spaces for pages and apps, a Library for documents, PDFs, slides and spreadsheets, and in-chat cards, choices and maps. Media features included image, video and audio editing, speech, podcasts and avatar animation.
- Voice conversation, voice notes and transcription were listed. A phone dial action places a call for the user to speak. Autonomous calling was unverified. External messaging integrations could use a separate conversation agent with a report back to main.
- Search offered page extraction, social search, specialized news, sports, weather, market and time queries, and a separate research agent. Built-in workflows included product comparisons, travel, bookings, tickets, rides and food orders. Wallet checkout used an approval card. A tool listing grants no authority to send, buy or delete.

## Connectors

The [connector survey](https://github.com/risu729/techo/blob/373bb45/ref/muse/connectors.md) inspected 19 entries individually. A separate catalogue listed 345 entries. The catalogue alone could establish neither connection state nor execution rights. Read each tool schema in the intended session. A custom MCP portal and the standalone Cloudflare connector are different integrations.

| Connector family | Operations exposed in the survey |
| --- | --- |
| Instagram and Instagram Messages | Profile, feed, stories, saved posts, insights, comments, following and scheduled publication. A separate inbox handled search, requests, direct messages, reactions and unsending. |
| Facebook and Messenger | Profiles, timelines, groups, events, saved items, pages and marketplace. Messenger had contact, thread and message sync, call history, groups, polls, reactions, editing and unsending. |
| Threads and Threads Messages | Profile, followers, trends, insights, search and publication. Inbox and request management were separate. An empty account list left the latter's status unknown. |
| Google Calendar | Event and calendar operations, availability, all-day events, guests and meeting links. |
| Drive | Metadata and full-text search, download, upload, replacement, folders, moves, copies, sharing, trash, restore and permanent deletion. |
| Docs, Sheets and Slides | Partial edits and text append in Docs. Drive supplied whole-document DOCX and whole-deck PPTX replacement. Sheets offered ranges, appends and batch operations for tabs, formatting and widths. Slides offered slide insertion and partial edits. |
| Gmail and Slack | Mail search, attachment saving, drafts, replies, forwarding, labels, archiving and unsubscribe. Slack offered channel and thread reads, search, posting, delayed posting and reactions. |
| GitHub and Cloudflare | GitHub offered file, issue, PR and search operations plus uploads and writes. Cloudflare offered document and OpenAPI search and an API execution tool. |
| Notion and Spotify | Page, database, search and comment operations in Notion. Spotify exposed catalogue, library, playlist, device, queue and playback operations. |
| Health Connect and Apple Health | Categories, date coverage, aggregates, sessions, samples and export. The inventory distinguished clearing a synchronized copy from editing a device source. No synchronized records alone cannot establish connection state. |

### Auditing connector use

Before removing an integration, check live schedules and their invoked procedures in addition to memory and past reports. A Dec 13 audit checked 70 documents and nine active job definitions for references to three document integrations. It found no recorded use in that sample. Indirect dependencies, unrecorded activity and reconnection effort remained unknown. A Drive file export can also be a dependency even if the final task mentions only Docs or Slides.

## Android command coverage

The paired Android test listed 43 commands. The counts and grouped functions below describe the interface. Device permissions, online state and human confirmation still apply.

| Group | Observed scope and limit |
| --- | --- |
| Messaging | Search and read SMS, MMS and RCS, retrieve attachments, prepare a draft card. The user confirmed sending in the messaging app. |
| Notifications | List active notifications, reply, dismiss and invoke available actions. |
| Contacts and calendars | Search, create, update and delete entries. Device calendar events also supported alerts. |
| Alarms and reminders | Create, list, edit, dismiss and snooze. The list covered app-created alarms and could miss changes made in the system clock. |
| Phone | Dial for the user and search call history subject to permissions. |
| Location and health | Current location, arrival and departure triggers, sync and historical backfill. Geofencing depended on background operation and continuous location access. Trigger delivery was unverified. |
| Device status | Battery and network state, version and update checks, default assistant settings, shortcuts and background operation guidance. |

These commands provided no general Android shell or arbitrary screen control. Desktop Chrome access likewise exposed no host terminal. A separately installed and paired Gadget SDK could potentially expose command execution and files with the installing user's permissions. Its Linux host integration, reconnection behavior and ADB use were not tested. Treat such pairing as a new access decision.

[Agent environments](../agents/) · [MCP observations](../research/mcp/compatibility.md) · [Tools](./)
