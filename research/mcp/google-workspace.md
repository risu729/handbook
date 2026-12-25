# Google Drive MCP approval forms

Google's Workspace MCP servers ask for approval of some calls with an MCP form. What happens in a client that does not support forms? On 2026-12-24 the official Drive server was called directly from a browser, with protocol version 2026-07-28 and a file made for the test.

[Google documents](https://developers.google.com/workspace/guides/mcp-elicitation#personal-accounts) the defaults for a personal account. Reads and most private writes run without approval. Sending, sharing, changing a shared item and moving something to the trash ask first.

## Results

| Call | Form support declared | Result |
| --- | --- | --- |
| Create a private file | No | Ran |
| Search for a file owned by someone else and read its metadata | No | Ran |
| Trash the file, on `/mcp/v1` and `/mcp/v1self` | No | HTTP 400, `-32021`, file not trashed |
| Share the file with anyone who has the link | No | HTTP 400, `-32021` |
| Trash the file, answered `DENY_ONCE` | Yes | Form, then "Action canceled", file not trashed |
| Trash the file, a person chose **Allow once** | Yes | Form, then trashed |

- The error names `elicitation.form` as the missing capability.
- The form for trashing offered only `ALLOW_ONCE` and `DENY_ONCE`.
- `/mcp/v1self` listed `trash_file` and refused it in the same way. It did not list `share_file`.

A client without forms can therefore read Drive and create private files, but not trash or share. A Cloudflare MCP Portal [did not pass on form support](elicitation.md) in the tests of 2026-12-17, so its clients would be in the same position. This direct test did not go through a portal.

## What else to know before building on it

The first three points were seen in a second test on 2026-12-25, through a test proxy.

- Trashing a shared file keeps its sharing. Google's message for trashing it did not mention that. Expect the file to stay readable by link until it is deleted permanently. This was not checked.
- Two files with the same name gave the same message for sharing. Use the file ID to tell them apart, not the text of the form.
- Google's message seems to have an invisible character after the dot of a file name. This matters only if your own code compares the text.
- [Google asks hosts](https://developers.google.com/workspace/guides/mcp-elicitation#host-isolation) to keep the answer to a form out of the model's reach.

## Repeating the test

The [personal mode page](https://developers.google.com/workspace/guides/configure-mcp-servers#quick-setup) creates a project, enables the APIs and makes an OAuth client that works only for the signed-in account. Use a new project and delete it afterwards.

A browser is enough, but the calls need a second tab. Google's CORS preflight refused the MCP headers from other origins. The first tab stays on an origin that is registered for the OAuth client. It signs in, shows the form and keeps the results. The second tab is opened from it at `https://drivemcp.googleapis.com/mcp/v1` and makes the calls. The two exchange messages with `postMessage`, and each checks the origin and the window of the sender.

1. Request only `drive.file` and `drive.readonly`. Do not print the token, or the names and IDs of existing files.
2. Send `io.modelcontextprotocol/clientCapabilities` in `_meta` of each request, once as `{}` and once as `{"elicitation":{"form":{}}}`.
3. Create the test file and call each tool without form support. Read the metadata back after every refusal.
4. Repeat with form support. Return `requestState` unchanged, and the answer in `inputResponses`.
5. Delete the test file permanently in Drive and revoke the access, also after an error.

Not covered: the other Workspace servers, sending mail, changing a shared item and reading file content. The sharing was not read back after the refusal. The account type was not recorded, but reading someone else's file without approval matches the personal defaults.

[Form and URL elicitation](elicitation.md) · [MCP research](./)
