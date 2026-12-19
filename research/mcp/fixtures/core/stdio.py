import sys, json, threading, subprocess, queue, time, uuid

V = "2026-07-28"
OLD = "2025-11-25"
NS = "io.modelcontextprotocol/"
LIMIT = 8
lock = threading.Lock()
output = threading.Lock()
runs = {}


def id_():
    return str(uuid.uuid4())


def emit(x):
    with output:
        print(json.dumps({"jsonrpc": "2.0", **x}), flush=True)


def run(rid, v, token):
    for _ in range(LIMIT):
        time.sleep(0.12)
        with lock:
            r = runs[rid]
            if r["phase"] != "running":
                return
            r["ticks"] += 1
        emit(
            {
                "method": "notifications/progress",
                "params": {
                    "progressToken": token,
                    "progress": r["ticks"],
                    "total": LIMIT,
                },
            }
        )
    with lock:
        if runs[rid]["phase"] != "running":
            return
        runs[rid]["phase"] = "done"
        res = dict(runs[rid])
    emit(
        {
            "id": rid,
            "result": {
                **({"resultType": "complete"} if v == V else {}),
                "content": [{"type": "text", "text": "SYNTHETIC_LOCAL_STDIO_DONE"}],
                "structuredContent": res,
            },
        }
    )


def serve():
    for line in sys.stdin:
        q = json.loads(line)
        method = q["method"]
        rid = q.get("id")
        p = q.get("params", {})
        if method == "initialize":
            emit(
                {
                    "id": rid,
                    "result": {
                        "protocolVersion": OLD,
                        "capabilities": {"tools": {}},
                        "serverInfo": {
                            "name": "synthetic-stdio-cancel",
                            "version": "1",
                        },
                    },
                }
            )
            continue
        if method == "notifications/initialized":
            continue
        if method == "server/discover":
            emit(
                {
                    "id": rid,
                    "result": {
                        "resultType": "complete",
                        "supportedVersions": [V, OLD],
                        "capabilities": {"tools": {}},
                        "cacheScope": "public",
                        "ttlMs": 0,
                    },
                }
            )
            continue
        if method == "notifications/cancelled":
            with lock:
                r = runs.get(p.get("requestId"))
                if r and r["phase"] == "running":
                    r["phase"] = "cancelled"
                    r["signal"] = "notifications/cancelled"
            continue
        if method == "ping":
            emit({"id": rid, "result": {}})
            continue
        if method != "tools/call":
            continue
        v = p.get("_meta", {}).get(NS + "protocolVersion", OLD)
        if p["name"] == "stdio_wait":
            with lock:
                runs[rid] = {"phase": "running", "ticks": 0, "signal": None}
            threading.Thread(
                target=run,
                args=(rid, v, p.get("_meta", {}).get("progressToken")),
                daemon=True,
            ).start()
        elif p["name"] == "stdio_status":
            with lock:
                r = dict(runs[p["arguments"]["run"]])
            emit(
                {
                    "id": rid,
                    "result": {
                        **({"resultType": "complete"} if v == V else {}),
                        "structuredContent": r,
                    },
                }
            )


def test(v):
    with subprocess.Popen(
        [sys.executable, __file__, "worker"],
        stdin=subprocess.PIPE,
        stdout=subprocess.PIPE,
        text=True,
    ) as ch:
        pipe = queue.Queue()
        transcript = []

        def collect():
            for raw in ch.stdout:
                x = json.loads(raw)
                transcript.append(x)
                pipe.put(x)

        threading.Thread(target=collect, daemon=True).start()

        def send(m, p=None, rid=None, notification=False):
            i = rid or id_()
            d = dict(p or {})
            d["_meta"] = {**d.get("_meta", {})}
            if v == V:
                d["_meta"].update(
                    {
                        NS + "protocolVersion": V,
                        NS + "clientInfo": {
                            "name": "true-stdio-client",
                            "version": "1",
                        },
                        NS + "clientCapabilities": {},
                    }
                )
            q = {"jsonrpc": "2.0", "method": m, "params": d}
            if not notification:
                q["id"] = i
            ch.stdin.write(json.dumps(q) + "\n")
            ch.stdin.flush()
            return i

        def receive(pred, sec=3):
            stop = time.monotonic() + sec
            while time.monotonic() < stop:
                z = pipe.get(timeout=max(0.01, stop - time.monotonic()))
                if pred(z):
                    return z
            raise RuntimeError("No expected stdio response")

        def result(rid):
            return receive(lambda q: q.get("id") == rid)["result"]

        hello = (
            result(
                send(
                    "initialize",
                    {
                        "protocolVersion": OLD,
                        "capabilities": {},
                        "clientInfo": {"name": "legacy-stdio-test", "version": "1"},
                    },
                )
            )
            if v == OLD
            else result(send("server/discover"))
        )
        assert (
            hello["protocolVersion"] == OLD
            if v == OLD
            else V in hello["supportedVersions"]
        )
        if v == OLD:
            send("notifications/initialized", notification=True)
        stay = id_()
        stop = id_()
        for ident, tok in [(stay, "stay"), (stop, "stop")]:
            send(
                "tools/call",
                {"name": "stdio_wait", "_meta": {"progressToken": tok}},
                ident,
            )
        receive(
            lambda q: (
                q.get("method") == "notifications/progress"
                and q["params"]["progressToken"] == "stop"
                and q["params"]["progress"] >= 2
            )
        )
        send(
            "notifications/cancelled",
            {"requestId": id_(), "reason": "unmatched synthetic ID"},
            notification=True,
        )
        send(
            "notifications/cancelled",
            {"requestId": stop, "reason": "matching synthetic ID"},
            notification=True,
        )
        a = result(
            send("tools/call", {"name": "stdio_status", "arguments": {"run": stop}})
        )["structuredContent"]
        b = result(stay)["structuredContent"]
        c = result(
            send("tools/call", {"name": "stdio_status", "arguments": {"run": stop}})
        )["structuredContent"]
        assert a == c and a["phase"] == "cancelled" and 1 < a["ticks"] < LIMIT
        assert b == {"phase": "done", "ticks": LIMIT, "signal": None}
        assert not any(x.get("id") == stop for x in transcript)
        print(
            v,
            "real stdio subprocess / pipe: matching notification",
            a,
            "other work and unknown ID",
            b,
            "no final response for cancelled ID",
        )
        ch.stdin.close()


if __name__ == "__main__":
    if len(sys.argv) > 1:
        serve()
    else:
        test(OLD)
        test(V)
