# What moved the file?

A successful upload might mean the user picked a name, the host issued a reference or a server actually read bytes. A correct download might reach disk even after the embedded app times out. Test each mechanism on its own.

## Common input and measurement

For the December 18–19, 2026 JST product trials the only payload was the ASCII string `SYNTHETIC_MCP_FILE_261218` followed by one LF. Its length is 26 bytes. To generate and verify a fresh copy in an empty directory:

```python
from hashlib import sha256
from pathlib import Path

sample = b"SYNTHETIC_MCP_FILE_261218\n"
assert len(sample) == 26
with Path("sample.txt").open("xb") as out:
    out.write(sample)
print(sha256(sample).hexdigest())
```

Compare the received length and digest independently. Record the number of requests at each hop. Keep reference identifiers, query strings, signatures and access URLs out of reports. Reject unrelated selections and leave the picker if the exact synthetic file is unavailable.

| Path | Sufficient evidence for the stated step |
| --- | --- |
| JSON tool argument | Matching bytes at the receiving tool. Record whether someone typed the argument by hand. |
| Experimental Files transfer | Advertised capability, target issuance, actual upload or download and matching contents. For upload, also resume the original call. |
| Filesystems | The requested directory, stat or revision operation reached the implementation. |
| MCP Apps | A real `ui/download-file` request and host response. Check the saved file separately. |
| Composer attachment | A native tool received the host's file argument. Check reference validation and actual retrieval separately. |
| Widget helper | Observe the picker, upload and temporary reference APIs independently. Report whether a byte read or later library lookup succeeded. |
| Desktop viewer | Open a synthetic extension with the registered handler and check the host-mediated read. |

## Experimental Files

The December 17 raw trial used MCP 2026-07-28 and the [File Uploads draft at 0608027](https://github.com/modelcontextprotocol/experimental-ext-file-uploads/blob/0608027f22c8e579823c89d942a158b57cf4916f/specification/draft/file-uploads.md). It combined an `x-mcp-file` schema annotation, a multi-round tool call and an HTTP transfer. The download variant was a working-group experiment. Keep both separate from vendor attachments.

1. Check discovery and tool listing. The fixture advertised a 32-byte inline limit. Its ordinary list omitted the file tool for a client without the extension. A client supplying bytes explicitly to the known tool could still exercise the inline JSON path. An empty file needed no target. Wrong MIME type, digest or inline size failed.
2. For a separate transfer, omit the bytes, send the declared metadata and observe `input_required` with an upload target. PUT the fixed file to the designated test location with no MCP credential. The response was 204. Repeat `tools/call` with the same arguments and returned `requestState`. Completion required the matching staged data.
3. Check resumption before staging, incorrect data, a repeated PUT, changed metadata and reuse after consumption. The isolated fixture rejected all five. Expiry made the PUT return 404 and later resumption fail with `-32602`. Missing client capability yielded `-32021`.
4. For download, the result text contained only a marker. The target came from the extension metadata. A credential-free GET returned HTTP 200 and the expected bytes. Multipart and general cross-origin behavior were outside this experiment.

### Same input, different clients

| Path | Result |
| --- | --- |
| Service-authenticated Cloudflare portal, Code Mode off, one upstream | Discovery, the ordinary tool, namespaced core resource read and hand-supplied inline data worked. The downstream client advertised upload and download. The upstream observed neither capability on the transfer requests. Both failed with `-32021`. Only the direct controls incremented the PUT and GET counters. |
| Codex App Server | Dedicated requests lacked the required capability. No verified transfer. |
| Inspector Web 2.19.0 | The schema produced ordinary fields for ID, name, MIME type, size and data. No file input was visible. Entering the sample manually matched 26 bytes. Omitting data reached a modern call with no upload capability, zero PUTs and zero resumptions. Download produced zero GETs. |
| Independent control on the same server | One accepted PUT, one resubmission and a verified result. The download control retrieved the matching file. |

The portal comparison excluded an early Access denial and malformed modern requests missing metadata or the resource-name header. First establish a valid control with the actual namespaced URI. A generic registration error before calling a tool says nothing about the file transfer.

## Filesystems

The [resource operations prototype](https://github.com/modelcontextprotocol/experimental-ext-filesystems/blob/386ba00c1dc25e6f94753a237e430b16381ac086/docs/proposals/resource-operations.md) was exercised locally with Python packages `mcp` 2.3.0 and `mcp-ext-filesystems` 0.1.0. An in-memory ASGI server exposed only a disposable synthetic root.

- Check discovery and directory-read support. Create an item with `resources/write`, then examine size, revision and private cache metadata via `resources/stat`. Read the directory across two pages. Supply the current revision on update and deletion. Exercise an ordinary `resources/read` separately.
- Duplicate creation and stale revision updates or deletes returned the prototype's `-32010`. Missing preconditions returned `-32602`. Do not promote these prototype codes into a general MCP contract.
- In the separate read-only HTTP test, direct stat returned size 26 and a directory read returned one item. The portal failed both methods with `-32601` before the upstream observed either call. The ordinary resource read still worked.
- Inspector Web read the ordinary resource. Its server counters showed zero stat and directory requests. In the CLI, a similarly named directory operation was tied to Skills capability. A command name alone cannot identify the protocol extension.

## Standard Apps download

The [Apps experiment](apps.md) checks that an embedded UI can send an action. Add a dedicated download action and verify its result on the device.

| December 18 environment | Observed result |
| --- | --- |
| Inspector Web 2.19.0, desktop Chrome, legacy MCP over local stdio | The app reported host download support. One click opened the host confirmation. The saved file matched all 26 bytes and the digest. |
| ChatGPT Business Web | A standard download from a rendered app produced the matching file in Windows Downloads. This path did not need a widget temporary URL. |
| Claude Web, Opus 5.5 High, isolated portal with user OAuth | The app reported host support and the saved file matched. The iframe timed out while waiting for the confirmation. Delivery succeeded, but the app did not get a verified success acknowledgement. |

Test slow confirmation explicitly. A retry based solely on the iframe timeout might duplicate a download.

## Composer attachments and widget helpers

See the [OpenAI plugin reference](https://developers.openai.com/plugins/reference) for product vocabulary. The following results were observed in desktop Chrome on Business Web. The isolated apps were private. They did not have general access to the user's files.

### Composer and `openai/fileParams`

**Instant, December 18.** Direct attachment reached the native tool with a file reference. The initial receiver refused an unexpected origin. Its read counter stayed at zero. In a separate owner-only portal trial the exact test origin was checked independently. A single reserved read, with no redirect or ambient credentials, returned HTTP 200 and the expected length and digest.

**Work, High, December 19.** An initial environment error occurred even though the file was visible in Sources. A new ordinary control established that tool dispatch worked. Reusing the original attachment reached a native tool. The returned reference had a different origin from other trials. A read-only classification in one turn followed by a read in another failed the reference-binding check. No GET was sent.

A fresh one-call test validated the attachment and reserved one read in the same invocation. It accepted only the exact sample name, expected type or omitted type, verified origin, unexpired read-only reference and matching file identity. The server enforced an 8.5-second and 26-byte limit and declined redirects. The real product and independent state agreed on one read, 26 bytes and a matching digest. The result does not establish stable references across turns.

### In an embedded widget

1. **Picker.** The first trusted click invoked `selectFiles` and opened the host picker. Cancel produced no selection. A later attempt stopped because a widget upload was not discoverable there. In a separate positive test, a known synthetic file already present in the private picker was selected and its name verified. No URL or bytes were requested in that test.
2. **Upload.** Hand a new file containing only the sample to `uploadFile(file, {library: false})`. An accepted upload produced a new reference. Keep it inside the originating frame. A separate call to `getFileDownloadUrl` established the availability of a temporary HTTPS reference. The initial test stopped at this boundary.
3. **Temporary read.** In Instant on December 18 and Work High on December 19, the first allowed origin did not always match the actual widget reference. A classifier with no retrieval capability established the origin category. A separate read-enabled fixture used only a verified exact origin and matching frame policy. Each positive run used the frame's own upload, no redirect, cookie or referrer, an eight-second budget and at most 26 bytes. Both returned a matching digest. The initial no-read outcomes remain valid.
4. **Persistence.** A Work High test requested `library: true` and the host accepted the upload. The independent personal-items view could find two known composer controls. The exact new widget file could not be rediscovered or reselected there. Indexing delay, scope and retention could not be separated. Acceptance alone provides no retention guarantee.

### Registration and viewer limitations

For the positive Work picker control, the first proposed test space lacked an upload operation and a scoped creation attempt failed before invocation. A separately confirmed private sample in the personal root provided a usable control. The picker displayed the unique filename stem without the extension. Selecting that single match returned the full filename, text MIME type and one opaque identifier. The widget had never uploaded that control, so it could not compare the identifier with a previous upload. The successful selection demonstrates picker behavior only.

Two early Access configurations produced protected resource metadata but no usable discovery challenge at the target. The server returned 404 without the expected challenge. No product transfer had begun. Later isolated portal connections succeeded. A tunnel was considered separately. No conclusion about tunnel delivery follows from the portal result.

The filename viewer needs a desktop file-open surface, a harmless custom extension and explicit handling of the opaque URI supplied by the host. The controlled mock read only the designated toy and refused a different name. A web attachment, browser download and simulated viewer do not establish desktop support. The real desktop interaction remains unverified.

## Local regression suite

Run the [three-lane test](fixtures/files/test.mjs) as described in [testing](testing.md). It separates the vendor helper, standard host acknowledgement and simulated viewer. The checks cover an untrusted click, a duplicate click, unrelated selections, changed bytes, a mismatched resource and an invalid origin. It performs no live host integration.

[Fixture guide](fixtures/README.md) · [Wire comparison](https://github.com/risu729/techo/blob/373bb45/ref/research/mcp-files-portal-wire-2026-12-18.md) · [Composer follow-up](https://github.com/risu729/techo/blob/373bb45/ref/research/mcp-work-composer-native-fileparams-bytes-2026-12-19.md) · [Persistence follow-up](https://github.com/risu729/techo/blob/373bb45/ref/research/mcp-work-widget-library-persistence-2026-12-19.md)
