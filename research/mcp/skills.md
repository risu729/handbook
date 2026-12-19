# Can an agent use a remote skill?

A server can deliver every byte while a client has no way to launch the skill. Test the stages separately. The [Skills extension](https://skills.extensions.modelcontextprotocol.io/specification/beta/skills) describes discovery and file delivery.

## Synthetic experiment, 2026-12-18 JST

Use the [synthetic Worker](fixtures/skills/worker.mjs) to trace the native path. Find the skill with `skills/list`, retrieve its manifest with `skills/get`, inspect the catalog with `resources/list` and request each file with `resources/read`. Record which calls actually happened. A client that already knows a URI can skip discovery.

The instruction file specified a transformation. A supporting file held two fresh random strings. The user request contained neither the transformation nor the strings. Compare the answer with the expected transformation and record which methods supplied the files.

| Environment | Observation | Limit |
| --- | --- | --- |
| Raw HTTP, MCP 2026-07-28, direct and isolated Cloudflare portal | Discovery advertised Skills. Listing and getting the manifest succeeded. Both resource digests matched. | Protocol control only. |
| ChatGPT Business Instant Web via portal | The answer matched. Two ordinary tool reads supplied the instructions and reference. | No native Skills or resource calls in that run. |
| ChatGPT Business Instant Web, native-only trial | With tool fallback excluded, the task did not run. | Applies to that session. |
| Cursor Cloud, direct | Known resource URIs worked. A fallback completed the task. | Automatic discovery remains unproven. |
| Muse Web | Access or consent blocked some trials. | Those trials cannot decide native support. |

A registration-time list request cannot establish execution. Repeat the task with fallback disabled, a fresh marker and a separate counter for each method. A correct answer alone cannot identify the path.

The [local Worker](fixtures/skills/worker.mjs) and [test](fixtures/skills/test.mjs) isolate file delivery from tool reads. They omit the original deployment, admin route and persistent counters. The test calls the handler in memory. It does not exercise a model or native dispatcher. See [reproduction](testing.md) and the [original comparison](https://github.com/risu729/techo/blob/373bb45/ref/research/mcp-skill-portal-execution-live-2026-12-18.md).

## Reading the results by execution mode

The December 18 tests used two different skills. One checked a fixed reference marker. The other required the agent to reverse two fresh dot-separated tokens and add a fixed prefix known only from the instructions. The first proves a reference became accessible. The second also tests application of the delivered instructions. The tests do not establish automatic skill selection for arbitrary prompts.

| Client | Method actually observed | How to interpret it |
| --- | --- | --- |
| Business Instant, direct and through an isolated OAuth portal | One regular tool read per file. The answer matched the transformation. An independent native-only conversation did not dispatch it. | Reproduction via the fallback succeeded. No native invocation on this path. |
| Dot root, portal | Before registration, the witness tool was absent. A fresh surface after explicitly attaching the private app used the normal tool for both files and produced the expected result. | Server counters for Skills and Resources stayed at the preflight baseline. |
| Grok Bot Android, portal | An earlier attempt stopped before OAuth when sending failed. After recovery, a new trial ran an ordinary connectivity check. Native-only and then resource-only attempts produced zero file requests. The ordinary tool fetched each file once and the answer matched. | The earlier connectivity failure is independent of the later result. |
| Cursor Cloud, direct | The first run used the regular tool for each file. A separate run used the client resource reader with two supplied URIs and showed two read activities. | Neither run demonstrated discovery through `skills/list`. |
| Claude Web, direct and portal | The composer plugin selector listed the remote fixed-marker skill. Selecting it showed a real resource read and returned the reference marker on both routes. | Product selection and use worked. The UI alone does not identify the underlying RPC for each step. |
| Claude Code Cloud, manual | A native launch was visible for the namespaced skill. In a further turn the built-in resource reader obtained the marker. | A separate tool's diagnostic flag for Skills was false. It did not predict the native launcher. |
| Claude Code Cloud, child | A separate agent activity launched a namespaced remote skill and read the exact reference in the child. | The parent did not substitute a read. A side chat with a quoted parent result had no equivalent launcher. |
| Duet Main and focused | The dedicated native-only attempts did not launch a remote skill. A different direct focused run read both files as resources. | A built-in skill menu and resource access are separate evidence. |
| Duet child | A temporary helper read a known portal resource and returned the marker. | No independent native skill dispatch. |
| Muse Main and side | The side chat's official connector worked for an ordinary diagnostic call. Its visible actions did not include native listing or resource access. Direct registration attempts separately encountered an unsupported sign-in option or a 403. | The first observation concerns exposed commands. The registration failures cannot decide skill execution. |

### Duet Scheduled, separate one-shot runs

1. The ordinary direct tool returned a modern response. A search exposed seven normal tools but no remote launch. A resource URI copied from a different route failed. Never infer a direct URI by stripping a portal prefix.
2. In a new run, list resources on that direct connector. The product returned two entries. Read the reference exactly as listed. The expected marker returned.
3. The isolated portal initially had only the core selected. After a fresh authorized connection and a verified selection, the scheduled tool check succeeded. A list scoped to that portal returned three resources, one core and two skill files. Reading the listed reference worked.
4. A separate strict search for the exact namespaced skill returned an unrelated tool. There were zero launches, resource reads or fallback calls in this trial. Restoring the original portal selection was verified from a new conversation.

These runs used the account's connected services in fresh sessions. The presence of a connector in another session did not establish either dispatch or authorization in the next one.

## A repeatable acceptance test

- Establish a control before the agent run. Fetch the manifest by the URI returned by the list, compare both resource URIs and recompute the SHA-256 digest and byte count for each file. Record counters after the control so registration traffic cannot count as invocation.
- Give each trial fresh synthetic values and isolate the session. In the first run allow only native selection. In a second run provide an exact resource URI. In a third allow only the ordinary read tool. Do not disclose the expected answer or use local files and shell access as substitutes.
- Record catalog presence, launcher invocation, instruction read, reference read, result and any fallback. A working agent may need only the fallback. Report that path explicitly.
- Recheck after a grant change and after a fresh session. A loader that caches a manifest may issue no new list call, so preserve both client activity and the independent counter deltas.

[Local fixtures](fixtures/README.md) · [Native and fallback comparison](https://github.com/risu729/techo/blob/373bb45/ref/research/mcp-skill-execution-live-2026-12-18.md) · [Scheduled follow-up](https://github.com/risu729/techo/blob/373bb45/ref/research/mcp-duet-scheduled-account-connectors-2026-12-18.md) · [Android follow-up](https://github.com/risu729/techo/blob/373bb45/ref/research/mcp-skills-grok-portal-practical-2026-12-18.md)
