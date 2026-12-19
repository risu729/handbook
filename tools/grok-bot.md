# Grok Bot

Separate desktops can still share browser state. In the 2026-12-13 JST test, bots in one account had separate XFCE displays and browser windows on a common Linux machine. A site signed in by one bot could open signed in for another. Treat the machine, shared volumes and persistent browser data as a common workspace.

The [VM survey](https://github.com/risu729/techo/blob/373bb45/ref/grok/vm-environment.md) recorded local measurements and inspected connector descriptions. Hosted build numbers were unavailable. Tool presence describes an interface. Actual calls need their own verification.

## Host and base image

| Layer | Observed configuration |
| --- | --- |
| OS | Debian 13.8 trixie, Linux 6.12.115+, KVM, x86-64, Asia/Tokyo |
| Compute | 8 visible Xeon vCPUs, one thread per core, 15 GiB memory, no swap |
| Storage | 128 GB root filesystem with 122 GB free. Home and workspace shared a 125 GB volume with 104 GB free. |
| Desktop | Per-bot 1280 × 800 XFCE display, Xvfb, x11vnc, noVNC, Chrome and GNOME Keyring |
| Development | Node.js, npm, npx, pnpm, Corepack, Bun, bunx, Python, pip, venv, uv, uvx, Go, rustc and Cargo |
| Shell | Git, GitHub CLI, ripgrep, jq, curl, wget, tmux, OpenSSH and PostgreSQL clients |
| Documents and browser automation | LibreOffice Writer, Calc and Impress, ffmpeg, Poppler, MarkItDown, markdownify, Mammoth, Playwright Core and Playwright MCP |

The image inventory came from the Dec 9 build. No later system apt additions appeared. The user-space setup included mise with Bash activation, extra runtimes and repository tools. Examples included TypeScript, oxlint, oxfmt, ShellCheck, shfmt, yamllint, yamlfmt, Tombi, typos, rumdl, Pkl, hk, ghalint, jactionlint, pinact, zizmor and Betterleaks. Confirm which executable wins in the current shell. A tool under the user's mise installation can have a different version from the image.

A home restore can replace modification times in bulk. A recent modification timestamp alone cannot date installation or demonstrate that a credential was just created. Use the image manifest, version output or repository history instead. Separate downloaded files, source trees and generated extension builds. Keep source material required to reproduce a distributed build.

## Git, connectors and desktop state

In the VM test, port 22 was unavailable. A repository-specific SSH setup using [GitHub's port 443 endpoint](https://docs.github.com/en/authentication/troubleshooting-ssh/using-ssh-over-the-https-port) completed pull and push. GitHub CLI was signed out after the transition. Git repository access, API access through a portal and the browser session remained independent.

An earlier inventory line still suggested using the CLI. The later explicit authentication check supersedes that advice. Verify the selected remote and the actual CLI status. Co-resident agents can see shared files. A new desktop window does not isolate a key, keyring or browser identity.

## What the connector inventory establishes

Only read-only checks ran during the inventory. The counts describe the tools presented that day. No OAuth scope list was available. In particular, an advertised write operation did not demonstrate write access.

| Interface | Count | Functions shown |
| --- | ---: | --- |
| Google Calendar | 15 | Calendars, event search, free/busy, event changes, RSVP |
| Drive | 22 | Search, downloads, exports, file changes, sharing and comments |
| Docs | 21 | Document I/O, formatting, tables and images |
| Sheets | 33 | Data, formatting and protected ranges |
| Slides | 26 | Presentation reading, creation and editing |
| Slack | 30 | Channels, threads, users, files, lists, canvases, drafts, scheduling, posting and reactions |
| X | 103 | Timeline, following, bookmarks, lists, posting, direct messages, broadcasts, Spaces and communities |
| Chrome DevTools | 29 | Local stdio interface for pages, screenshots, console, network and Lighthouse |
| Origin | 34 | Repository and PR operations. A namespace lookup returned no visible repositories. |
| MCP portal | 143 | Multiple upstream namespaces plus portal management. Count each namespace separately to detect catalogue changes. |

An independent public X search interface exposed 13 read-only operations. It cannot establish private message access. A connector asking for authentication may expose only a connect action or no tools. Check a known harmless resource in the intended namespace before assigning actual work.

## Browser, shell and devices

The VM supported foreground commands, background jobs, file search and editing. Commands could be rejected or sent for approval. The desktop supported clicks, text entry, scrolling, dragging, uploads and downloads across Chrome, LibreOffice and native file dialogs. Prefer an authorized connector for structured operations. Use takeover for a human-only login, passkey, challenge or payment step. Keep secret values out of the chat and test record.

A connected PC provided separate storage. Use explicit file transfer between the VM and the PC and compare a harmless marker before using local output. The observed setup required user approval for each PC command. The Android command list included alarms, timers, device calendar operations, contacts, current location and selected Health Connect readings. It lacked a notification reader. [Muse](muse.md) exposed a different phone interface.

A separate calling feature listed caller ID verification, a call history and in-call questions. An authorized test from Japan on Dec 13 stopped with `country_not_allowed`. No successful call was demonstrated. Check supported regions without placing a test call.

## Coordination and scheduling

Bot-to-bot messages were asynchronous. Some recipients ran immediately and others picked up a message on their next activation. A room could include people and multiple bots. History search could reach earlier conversations across bots. Persistent memory had per-bot and shared components that could outlast a chat.

Routines offered time, webhook and event triggers. For a handoff, persist the request before triggering a wake-up. Check receipt and completion separately. If the routine can run twice, claim a unique work item before starting any external action. Keep concurrent changes to the same checkout, browser profile or account under one writer.

## Other interfaces recorded

- Search covered web pages and product comparisons. A separate weather tool exposed forecasts. The source behind the weather tool was unverified.
- Canvas offered interactive reports, comparison tables, dashboards and calculators outside chat, with Library storage and sharing. A built-in mailbox was distinct from external mail connectors.
- The configured feature list included joining Google Meet, Zoom and Teams meetings, mute, exit and meeting chat. No live participation test was performed in this inventory.
- Document and media features included PDF and office files, images, videos, voice notes and video analysis. VM files and chat attachments could be saved in a shared or individual Library folder.
- Communication controls included drafts, channel delivery, reactions, choice and input cards, secret entry and a vault. The inventory also described approval-based 1Password access.
- Travel, event and shopping workflows covered search, comparisons, carts, booking and checkout. Connected finance services offered account and transaction views. A listed operation alone provides no approval to use it.
- Grok Build exposed cloud code changes, web app builds, publishing, collaboration and share links. Bot management included templates, reusable skills, review-rule proposals, proactive notification settings, voice settings, usage and plan checks. Connector management exposed installation, authentication, restart, renaming and removal.

[Agent environments](../agents/) · [Tools](./)
