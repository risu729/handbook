# What a client can do over MCP

Use the [2026-07-28 specification](https://modelcontextprotocol.io/specification/2026-07-28) for the protocol vocabulary and the [extensions directory](https://modelcontextprotocol.io/extensions/overview) for optional features. Reviewed 2026-12-20 JST. Older sessions in the comparison negotiated 2025-11-25.

| Feature | Test that distinguishes it from a look-alike |
| --- | --- |
| Tools | List a tool and call it. Check the structured result as well as its text. |
| Resources | Follow the listing cursor and read the returned URI. Repeat with a template. A known URI tests read access alone. |
| Prompts | Fetch the second page and request the selected prompt with and without a required argument. |
| Completion | Capture a request for a prompt argument and a resource template. Include a prefix with no matches. |
| Elicitation | Check the form or URL interaction and the original tool's resumed result separately. |
| MCP Apps | Check rendering, a button click and its effect at the server. Fallback text proves only text delivery. |
| [Skills over MCP](skills.md) | Check discovery, manifest, file reads and use of the instructions independently. |

Apps and Skills are extensions. A vendor file picker, an agent's shell and a scheduler are separate product features. Record the actual path used in the [comparison](compatibility.md).

## Scope of the comparison

The labels below record how the [extension catalog](https://modelcontextprotocol.io/extensions/overview) grouped the work when the test plan was written in December 2026. A proposal's status, a repository's schema version and a shipped client feature can change independently.

| Group in the test plan | Feature | What was tested |
| --- | --- | --- |
| Core | Version, transport, pagination, lists, schemas, errors, caching | [Direct and relayed controls](core.md), including legacy fallback. |
| Core | List change, resource subscription, progress, stop | [Subscription filters](core.md) and [what stops upstream](cancellation.md). |
| Core | Form and URL elicitation | [Capability, response, state and continuation](elicitation.md). |
| Stable extensions | Apps, OAuth Client Credentials | [Embedded UI](apps.md) and [a direct TLS issuer](portal.md). |
| Stable extension | Enterprise-managed authorization | No authorized enterprise trust environment in this test. No token-exchange conclusion. |
| Beta extensions | Tasks, Server Cards | [Lifecycle and origin discovery](tasks.md). |
| Beta extensions | Skills, Events | [Manifest and execution](skills.md), [poll, SSE, webhook and automatic wake](events.md). |
| Experimental work | File Uploads, Filesystems, draft downloads | [Transfer, filesystem and product-specific file controls](files.md). |
| Exploratory work | Interceptors, variants, action and trust annotations | Pinned prototype observations below. |
| Product behavior | Server selection, OAuth callbacks, user grants, tool namespace and connector cache | [Two authentication hops and selection changes](portal.md). |
| Product behavior | Native viewers, scheduled tasks and child sessions | [Files](files.md) and [execution modes](compatibility.md). |

The suite did not add new implementations for roots, sampling, logging or older HTTP+SSE transport. Streamable HTTP can itself carry SSE frames. The legacy initialization and DCR tests were compatibility checks. No policy, DLP or enterprise permission decision was inferred from an ordinary tool response.

## Prototype controls, December 17–18 JST

Use isolated synthetic servers and compare the raw response with the client's parsed representation. The following controls ran against fixed inputs, plus Inspector 2.19.0 CLI in WSL. They establish observations at the tested revisions.

### Interceptors

The [working-group draft](https://github.com/modelcontextprotocol/experimental-ext-interceptors/blob/b488d14e34564dbe4e325632bd73d5f29b25af78/docs/sep.md) used plural `interceptors/list` and singular `interceptor/invoke`. A local synthetic validator saw only the fixed method and arguments. An allowed constant call reached the toy implementation once. A denied one reached it zero times.

A separate stdio Go reference implementation at the same revision reported `result.validation.valid`. The draft fixture used `result.valid`. Both distinguished allow and deny, but their response shapes differed. Inspector rejected the candidate operations without sending an upstream RPC. Recheck [SEP 2624](https://github.com/modelcontextprotocol/modelcontextprotocol/pull/2624) and the client entry point before repeating. The comparison did not involve intercepting real traffic.

### Variants and grouping

The [older proposal](https://github.com/modelcontextprotocol/modelcontextprotocol/pull/2053) was closed before these trials. A pinned legacy Go dispatcher returned available variants under experimental capabilities at initialization. A request selected one with `params._meta["io.modelcontextprotocol/server-variant"]`.

The two variants exposed different lists and calls on one connection. The test rejected an unknown variant, a cursor from the other variant and a call to the other set's tool. Inspector defaulted to alpha. Supplying beta with generic metadata reached the server and selected its list. There was no observed automatic selection. A dedicated `variants/list` attempt was rejected by the CLI. These controls did not measure ranking, access control or portal aggregation.

### Annotations

Compare three independent properties.

| Property | Control | Observation |
| --- | --- | --- |
| Core hints | Return separate direct and annotation titles and all four behavior hints. | Inspector retained them. UI priority and permission checks were outside the JSON test. |
| [Action metadata](https://github.com/modelcontextprotocol/experimental-ext-tool-annotations/blob/fecace78a9552f70ba735d750fc3c4b190e20429/specification/draft/action-metadata.mdx) | Same schema, different `requiresReview` values. The local control withheld the review-required action. | Inspector did not advertise the extension. Injected synthetic review metadata was absent from its parsed output. |
| [Trust annotations](https://github.com/modelcontextprotocol/experimental-ext-tool-annotations/blob/fecace78a9552f70ba735d750fc3c4b190e20429/specification/draft/trust-annotations.mdx) | Hold the result constant. Add a classification and evidence reference in result metadata. | Inspector preserved the unknown key and digest. No evidence retrieval, trust decision or signature validation was observed. |

The same CLI discovered an app using the standard UI resource URI and actually read the resource. With only legacy vendor keys the read counter stayed at zero. A preserved field and a feature the client acts on are different outcomes.

[Prototype tests](https://github.com/risu729/techo/blob/373bb45/ref/research/mcp-interceptors-variants-annotations-2026-12-17.md) · [Inspector controls](https://github.com/risu729/techo/blob/373bb45/ref/research/mcp-inspector-experimental-native-2026-12-18.md)
