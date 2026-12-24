# Checking every case

Example tests check the orders someone thought of. For a small part whose mistakes are costly, such as sending twice, paying twice or deleting the wrong file, let a program try every order or every input.

## Choose by the target

Start at the top and take the first row that fits. Checking the real code beats checking a model of it: a model repeats its author's assumptions and drifts from the code.

| Target | Tool | Evidence |
| --- | --- | --- |
| A pure function whose inputs can be listed | A loop over every input in an ordinary test | [pateat's `*.exhaustive.test.ts`](https://github.com/risu729/pateat/blob/main/apps/extension/src/login/generation-slots.exhaustive.test.ts) |
| A state machine written as `next = transition(state, event)` | A walk: apply every event to every reached state until no new state appears | [pateat's login walk](https://github.com/risu729/pateat/blob/main/packages/contracts/src/__fixtures__/login-orders.ts) |
| One process that stores state and waits for others, with restarts and timeouts | The same walk around the real code, with the clock, network and restart replaced | [tayori's Relay](https://github.com/risu729/tayori/blob/main/test/relay.exhaustive.test.ts), [compared with TLA+](../research/verification/) |
| Several processes that share state, or a design with no code yet | [TLA+](https://github.com/tlaplus/tlaplus) and its checker TLC | Small [trial](../research/verification/) only |
| Two implementations that must agree, such as an old and a new SQL query | The same generated inputs to both, with [fast-check](https://fast-check.dev/docs/advanced/) in TypeScript | Not tried here |
| Rust inputs too many to list | proptest for random inputs. [Kani](https://model-checking.github.io/kani/tool-comparison.html) checks all of them up to a bound, but not concurrent code | Not tried here |
| A calculation that must hold for every number | Lean | Not tried here. Its proof covers a Lean copy of the calculation, so test the real code against it |

Restarts and timeouts alone are no reason for TLA+. If one process owns the state and changes it only between waits, a walk can produce them around the real code. Choose TLA+ when the steps of two or more processes interleave and no single test can hold them all.

## Write a walk

1. **List what the outside sees.** Take each rule from the design document, such as "a handoff id is sent at most once". State it in terms of what the sender and the receiver observe. A check that reads the code's own tables repeats the code's mistakes.
2. **List the events.** Include every way a call can end: success, refusal, timeout, a connection lost after the request arrived, and an answer that could not be saved. Add a restart, and waits to just before and exactly at each time limit.
3. **Replace only the edges.** Run the real code on its real storage. Replace the clock, the network and the process restart.
4. **Describe a state by what can still matter.** Use ages instead of dates, and drop records that no rule needs any more. Include values the code keeps in memory. A forgotten value merges two different states and hides bugs. A useless one makes the walk endless.
5. **Shrink the numbers.** Two or three ids and a limit of one or two reach the same decisions as real traffic. Write the design's times out in the test, so that a changed constant fails.
6. **Go breadth first and print the path.** The first path to a broken rule is then a shortest one, such as `call A, connection lost, call A`.
7. **Make an empty pass impossible.** Assert a minimum number of states and the exact set of answers seen. Fail when the number of states passes a maximum.
8. **Break the code on purpose.** Remove a lock, shift a limit by one, let an older value win. Each break must fail the walk. Then ask an independent reviewer to choose other breaks.
9. **Write down what is not covered** in the design document, and check each assumption in a test of its own.

Keep the walk in the normal test run if it takes seconds. Split a longer one into its own CI job, as pateat does.

## What tayori showed

The walk covers more than 10,000 states in under 20 seconds. It found that a lost connection let the same handoff be sent twice, although the design forbids it and the example tests passed ([tayori#153](https://github.com/risu729/tayori/pull/153)). Two lessons came from the review:

- The first version passed with three kinds of broken code. It left an in-memory flag out of the state, never waited to just before the end of a day, and read its times from the code under test.
- The walk follows the assumptions it is given. It takes a 5xx answer to mean that the receiver did nothing, because the design says so. Question such assumptions separately.

[Development](./) · [Handbook](../)
