# Claude in Chrome and connected services

These are dated troubleshooting notes from 2026-11-24 to 2026-12-19 JST, mostly on desktop Chrome for Windows and Linux. The extension and website versions were often unrecorded. The original tests used [Claude Projects](claude-projects.md) or [Duet](claude-duet.md). Verify the failure again before relying on an old UI workaround.

## Select the right browser and tab

1. List the connected browsers. In one project on Dec 12, Browser 1 was Windows and Browser 2 was Linux. The Dec 13 Duet inventory showed the reverse. Use the platform and current device identifier. Verify a disposable profile marker if the platform alone is ambiguous.
2. Inspect the thread's tab group. The extension only saw tabs in that group. Include the tab ID when navigating. Creating a new group after a disconnect did not necessarily recover earlier tabs.
3. Reserve any tab waiting for a human action. Start unrelated work in a different tab. A pending login can be lost if that tab navigates away.
4. Keep dependent tabs together until the flow completes. Closing the last tab dissolved the group. Three trials on Nov 24–25 also lost access to the remaining tab after closing the other of two. A Dec 8 cleanup left a sensitive tab outside every active thread's group. Check for stranded tabs and notify the operator if manual closure is needed.

The cloud browser, extension and desktop application can disagree about availability. A retail site accessible on Nov 30 was blocked in both browsers by Dec 7 while control sites still worked. Respect browser restrictions and certificate warnings. A previously successful visit gives no assurance of continuing access.

## Read and input failures

| Symptom | What helped in the recorded session |
| --- | --- |
| Background tab screenshot times out | Query targeted page text or visible elements. Bring the intended tab into view when a screenshot is necessary. |
| Screenshot permission error immediately after navigation | Wait for the new page to settle. Retry once if access is authorized. Stop on a persistent denial. |
| Script result is truncated or filtered | A result around 1,200 characters was truncated. Query only the needed counts, labels or state. Keep URL parameters, form data and tokens out of the output. |
| Empty field contains a stray letter after Select All | Focus the labelled field and select existing text before typing. Verify the final nonsecret value and target. |
| Checkbox appears to be set | Read its checked state. Its value attribute can stay constant across both states. |
| Native confirmation dialog never appears to the user | The observed tab stalled and the dialog was cancelled. Do not infer consent from a closed dialog. Have the user complete the operation in a supported interactive session. |
| Separate authorization window is missing | Pop-ups can fall outside the group. A script-generated click also failed to open an Apps Script approval window. Have the user invoke the original control and verify the resulting grant. |
| Print dialog blocks the page | A Dec 12 print workflow opened a new tab that immediately called print. Prefer a site-provided download or let the user finish the native print dialog. |

A confirmation page can echo a password in ordinary text. Avoid whole-page capture around login, secret-generation and payment forms. Inspect narrowly scoped nonsecret status indicators. Account selection can be global across tabs. In the observed X session another window changed the active account and autofill could also overwrite the login field. Verify the active identity immediately before an authorized action without exposing it in the report.

### Dynamic applications

- **Slack.** A workspace archive URL could launch a desktop app. The web client route `https://app.slack.com/client/<team>/<channel>` stayed in the browser. Some activity rows required visual inspection. Opening a conversation may change its read state. A typing trial dropped ASCII characters and line breaks. Pasting plain text into the focused editor preserved both. Compare the visible draft before any approved send. A click alone does not establish delivery.
- **Bitwarden web vault.** The observed tab could relock on a full reload. Changing routes with a dialog open left the old item visible. Close it first. Virtualized search, filters and archived items can hide results. In the custom field dialog the first input searched for a field type. Wait for the labelled editor. An out-of-date warning warrants a fresh read. The password generator opened with symbols disabled. Check the site requirements and confirm only whether the result meets them. Keep the value out of reports. Avoid capturing accessibility trees when generated values might be element names. Verify only nonsecret labels, status and field presence. A truncated mobile URI and a missing label in the DOM were unreliable evidence. The web UI generated a fresh key in a new SSH item and offered no import there. The extension pop-up was outside browser control. Use the product's supported interactive flow for sensitive changes.
- **Asset lists.** Virtualized rows require scrolling and deduplication. Grouped photos could repeat a date label. Selecting that label twice reversed a selection. Check the final selection count and never infer a completed operation from a toast alone.
- **WebMCP.** On Nov 27 the desktop browser had WebMCP testing enabled. Claude in Chrome did not automatically discover page tools. On a public pizza demo, `document.modelContext.getTools()` returned the catalogue and `document.modelContext.executeTool` exercised the demo. The corresponding navigator property was absent. The built-in Chrome 156 browser did not expose the same feature. This describes a historical experiment, not a recommendation to enable experimental flags.

## Retrieval versus rendering

A hosted shell, WebFetch and an attached browser use separate network paths. On Nov 29 the project shell returned proxy errors for six public event sites. On Dec 2 WebFetch read TECH PLAY, Luma, Doorkeeper, Findy and Fortee, while retrieving robots information failed for connpass. The [Duet trial](claude-duet.md) later recorded different outcomes. Check the date on retrieved content, since a saved page can be stale.

In an authorized interactive session on Dec 6 the connpass search page initially returned an empty 202 response. Loading the search page normally produced the list. A group subdomain required its own page navigation because of the origin boundary. Test a single page, verify a known event and use the site's normal pagination. Treat HTTP 202 without a list as inconclusive.

A separate directory trial saw HTTP 503 with four concurrent reads. The historical observation was that serial reads spaced 1.2 seconds apart succeeded for about 100 entries with three pages each. That interval is no general rate limit. Respect service terms, retry instructions and persistent errors. For calendar grids compare a known date with its time header. The first table in one UI held times, with availability starting in the second. A working listing does not guarantee a reservation. An authentication round trip twice invalidated a pending form.

## Downloads and synchronization

A second automatic download in one tab could stall. Prefer a site's own folder archive or individual explicit downloads. The built-in PDF viewer's Save control opened an inaccessible native dialog. A fully populated temporary file could exist before the save finished. Prefer the site's PDF link, wait for a completed file and check expected size, file type and contents. A temporary suffix or PDF header alone is insufficient.

| Interface | Observed limit | Response |
| --- | --- | --- |
| Desktop folder access | A virtual Drive volume appeared in folder selection but had no shell mount. Slash and colon characters could appear as spaces. | List the folder and stage selected files. For authorized writes, prepare a project file and commit it through the device interface. Stage capacity was 400 MB per file in this setup. |
| Drive connector | A download over 10 MB failed. The update tool handled metadata only. | Compare sizes and checksums using approved file staging. A new upload acquires a different ID. Check references and sharing before considering replacement. |
| Browser PDF preview | Local file URLs were blocked and the artifact view did not support the PDF. | Prefer an authorized private preview of the existing file. Uploading to another service changes its access boundary. |
| Gmail connector | A multi-file call above roughly 7.5 MB left the expected attachments missing. | Verify the attachment count and each size before sending. Use an approved transfer method for larger files. |

For a Drive inventory filter on `trashed = false` when the work excludes trash. A trash query repeated pages in one test. Stop at a repeated cursor, compare distinct file IDs and inspect the authorized trash UI if needed. The last viewed time cannot prove who deleted a file. Editing, moving, trashing and changing permissions each require a separate capability check. A synchronized deletion can also remove a desktop copy.

For a Markdown export, narrow the search by folder, MIME type and a known phrase. A file title containing an export ID can locate a page when body search misses it. Read selected files after listing. Avoid a full archive transfer when a few files suffice. With classic Outlook, one export included only the synchronized year. Select the intended synchronization period, restart, verify all folders are current and include subfolders before comparing the resulting PST with the intended range.

## Mail and cloud tools

The following details explain how a successful tool call can still yield incomplete evidence.

- A Gmail search above roughly 4,000 characters appeared to ignore trailing filters. Put the date and most selective filters first, use a full address rather than a short alias, and split long ranges. Check a known positive and a negative case. Recipient display sometimes normalized dots. Inspect the original metadata before collapsing distinct aliases.
- The Gmail forwarding settings deep link produced a different form with no add button. Opening the settings from the inbox restored the expected flow. A separate confirmation window required human action. Verify the intended forwarding destination independently. A self-addressed mail test may not exercise the intended SMTP path.
- Forwarded copies can be incomplete. Inspect the authorized source mailbox and its delivery state before reporting a missing answer. One connector returned roughly 1.5 KB for each search hit. ID-only search followed by metadata batches of up to ten reduced transfer. Its health view showed a maximum of 20 recent forwarding failures with recovery indicators. That view could not establish an all-time count.
- A mail tool truncated HTML-only content. A raw URL was separately access-controlled. Verify that the required text actually arrived. The [Duet attachment experiment](claude-duet.md) documents a similar gap between a file reference and its bytes.
- A manual base64 copy lost data even at 35 KB. An approved upload flow instead supplied filename, type, byte count and digest, uploaded the bytes during a 15-minute window, then checked stored status and digest. An existing attachment could be copied server-side. Never publish the upload URL or token. If the proxy rejects the upload, check the selected environment with the owner.
- When several threads can work on the same draft, recheck the sent folder and claim the action before submission. Return the observed status promptly, then finish housekeeping. A single approval cannot justify multiple submissions.
- In a cloud API integration, notification policy reads succeeded while billing endpoints returned 403. An enabled portal server also once lacked a usable tool. Confirm server registration, actual tool discovery, authentication and a read separately. A prior authorized refresh restored a missing tool. That did not establish that an earlier wake request ran.
- An upstream OAuth grant was configured for 730 hours in one installation. Starting an early authentication from the server editor interrupted the existing grant before the new flow completed. This caused a waiting state and tool failures. Arrange an approved maintenance window and verify a harmless read afterwards. Do not assume continuous access during renewal.

## Desktop and device handoff

The Windows Remote Control bridge operated on a different machine from the project container. A PowerShell executable can be installed through mise yet absent from PATH. See [the Windows runtime inventory](claude-duet.md). The device shell in one session could not delete files. Preserve the target and use the owner's normal authorized cleanup process.

A connected Windows host could reach an authorized Android phone through USB debugging. Check the cable supports data, the device is unlocked and the intended device has authorized the connection. A cloud agent's browser access does not grant Android access. A successful app installation request on the web still needs verification on the selected device. During an authorized test, record any temporary screen-awake change and restore it. A failed accessibility snapshot cannot establish an empty screen. Stop for a user-managed challenge. Do not generate a billable call or message just to verify connectivity.

[Claude Projects](claude-projects.md) · [Tools](./)
