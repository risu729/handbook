---- MODULE Fire ----
\* A relay that wakes a receiver at most once per id, and at most Limit times in
\* total.
\* The network is a separate process: a request or an answer can still be under
\* way after the relay has given up on it or restarted.
\* Left out: time (the lock, the rolling limits, the retention), response bodies
\* and failed saves. Assumed: a receiver that refuses a request did not run it.
EXTENDS Naturals, FiniteSets

CONSTANTS Ids, Limit, MaxRestarts,
          LostIsUnknown  \* FALSE is the bug: a lost connection clears the record

VARIABLES record,    \* the relay's stored state of each id
          slots,     \* the ids that count toward the limit
          awaited,   \* the ids whose answer the running relay awaits
          requests,  \* the ids on their way to the receiver
          answers,   \* the ids whose answer is on its way back
          ran,       \* how often the receiver ran each id
          restarts

vars == <<record, slots, awaited, requests, answers, ran, restarts>>

Init ==
  /\ record = [i \in Ids |-> "none"]
  /\ slots = {} /\ awaited = {} /\ requests = {} /\ answers = {}
  /\ ran = [i \in Ids |-> 0]
  /\ restarts = 0

\* The relay stores the record and takes the slot in one step, then sends.
Send(i) ==
  /\ record[i] = "none" /\ Cardinality(slots) < Limit
  /\ record' = [record EXCEPT ![i] = "sending"]
  /\ slots' = slots \cup {i}
  /\ awaited' = awaited \cup {i}
  /\ requests' = requests \cup {i}
  /\ UNCHANGED <<answers, ran, restarts>>

Receive(i) ==
  /\ i \in requests
  /\ requests' = requests \ {i}
  /\ ran' = [ran EXCEPT ![i] = @ + 1]
  /\ answers' = answers \cup {i}
  /\ UNCHANGED <<record, slots, awaited, restarts>>

\* The relay stops awaiting i. A cleared record gives its slot back.
Store(i, state) ==
  /\ i \in awaited
  /\ awaited' = awaited \ {i}
  /\ record' = [record EXCEPT ![i] = state]
  /\ slots' = IF state = "none" THEN slots \ {i} ELSE slots
  /\ UNCHANGED <<ran, restarts>>

Answered(i) ==
  /\ i \in answers /\ Store(i, "forwarded")
  /\ answers' = answers \ {i} /\ UNCHANGED requests

Refused(i) ==
  /\ i \in requests /\ Store(i, "none")
  /\ requests' = requests \ {i} /\ UNCHANGED answers

Timeout(i) == Store(i, "unknown") /\ UNCHANGED <<requests, answers>>

\* The connection breaks before or after the receiver got the request.
Lost(i) ==
  /\ Store(i, IF LostIsUnknown THEN "unknown" ELSE "none")
  /\ requests' = requests \ {i} /\ answers' = answers \ {i}

Restart ==
  /\ awaited # {} /\ restarts < MaxRestarts
  /\ awaited' = {} /\ restarts' = restarts + 1
  /\ UNCHANGED <<record, slots, requests, answers, ran>>

Next ==
  \/ Restart
  \/ \E i \in Ids : \/ Send(i) \/ Receive(i) \/ Answered(i)
                    \/ Refused(i) \/ Timeout(i) \/ Lost(i)

Spec == Init /\ [][Next]_vars

AtMostOnce == \A i \in Ids : ran[i] <= 1
WithinLimit == Cardinality({i \in Ids : ran[i] > 0}) <= Limit
====
