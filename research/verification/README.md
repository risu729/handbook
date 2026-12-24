# A walk around real code compared with TLA+

Tested on 2026-12-24 on the same target: [tayori](https://github.com/risu729/tayori)'s `fire`, which wakes a receiver at most once per id and within a limit. The guidance drawn from it is in [checking every case](../../development/verification.md).

| | Walk around the real code | TLA+ model |
| --- | --- | --- |
| Files | [`relay-walk.ts` and `relay.exhaustive.test.ts`](https://github.com/risu729/tayori/tree/main/test) | [`Fire.tla`](Fire.tla) |
| Size | About 700 lines, for `fire`, webhooks, routing and Muse | About 80 lines, for `fire` only |
| Run | About 20 s in the Workers runtime, about 19,000 states | About 1 s, 283 states |
| A lost connection clears the record, so an id is sent twice | Found in the code | Found, once the model says that the connection can break after the receiver got the request |
| A failed response body turns a 200 into a retry | Found in the code | Left out of the model, which has no response body |
| An off-by-one time limit | Found when put into the code | Left out of the model, which has no clock |
| A request that arrives after the relay restarted or timed out | Counted as "may have arrived" | Explored as a separate step |

TLA+ can describe both, a clock for example as a counter that a step advances. This model leaves them out to stay small. It also leaves out the 60 s lock, the rolling hour and day, the 7-day retention and answers that could not be saved.

Both needed someone to write down the rule and the event, a connection lost after the request arrived. The walk then ran the code and showed that it breaks the rule. The model shows only what follows from the behavior written into it, so someone had to read the code and copy its mistake (`LostIsUnknown = FALSE`). In return the model was quick to write and fast to check, and it treats messages under way as part of its state.

The sizes and times describe these two files only. The walk was written first, so the model profited from what it had found.

## Reproduce the TLA+ run

Versions: TLC 2.19 from [TLA+ tools 1.7.4](https://github.com/tlaplus/tlaplus/releases/tag/v1.7.4), OpenJDK 21.0.13 on Ubuntu 24.04. Download `tla2tools.jar` outside the checkout. TLC writes its states to `-metadir`.

```sh
java -cp /tmp/tla2tools.jar tlc2.TLC -deadlock -metadir /tmp/tlc -config Fire.cfg Fire.tla
java -cp /tmp/tla2tools.jar tlc2.TLC -deadlock -metadir /tmp/tlc -config FireLost.cfg Fire.tla
```

`-deadlock` turns the deadlock check off, because this model may stop: once every slot is used and every answer is settled, nothing is left to do. `Fire.cfg` reports no error. `FireLost.cfg` puts the bug in and must fail with `AtMostOnce is violated`: send, receive, lost, send, receive. With only `WithinLimit` in that file, TLC reports that the limit breaks as well.

[Research](../) · [Handbook](../../)
