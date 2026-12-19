import requests, json, uuid, time
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path

V = "2026-07-28"
OLD = "2025-11-25"
NS = "io.modelcontextprotocol/"
BASE = "http://127.0.0.1:18861/mcp"
R = "core://synthetic-change/main.txt"


def uid():
    return str(uuid.uuid4())


def client():
    s = requests.Session()
    s.trust_env = False
    return s


def req(m, p=None, *, v=V, x=None, s=None, stream=False, nt=False, token=None):
    p = dict(p or {})
    headers = {"Accept": "application/json, text/event-stream"}
    if v != OLD or m != "initialize":
        headers["Mcp-Protocol-Version"] = v
    if v == V:
        headers["Mcp-Method"] = m
        p["_meta"] = {
            NS + "protocolVersion": V,
            NS + "clientInfo": {"name": "stateful-synthetic-probe", "version": "1"},
            NS + "clientCapabilities": {},
        }
        if m in ("tools/call", "resources/read", "prompts/get"):
            headers["Mcp-Name"] = p.get("name", p.get("uri"))
    if token is not None:
        p.setdefault("_meta", {})["progressToken"] = token
    data = {"jsonrpc": "2.0", "method": m, "params": p}
    if not nt:
        data["id"] = x if x is not None else uid()
    sess = s if s is not None else client()
    return sess.post(BASE, json=data, headers=headers, timeout=18, stream=stream)


def tool(n, a=None, **kw):
    return req("tools/call", {"name": n, "arguments": a or {}}, **kw)


def asresult(r):
    j = r.json()
    assert r.status_code == 200 and "result" in j, (r.status_code, j)
    return j["result"]


def state(t):
    return asresult(tool("core_liveness_status", {"run": t}))["structuredContent"]


def frames(r):
    assert r.status_code == 200 and "text/event-stream" in r.headers.get(
        "Content-Type", ""
    ), (r.status_code, r.text[:120])
    for x in r.iter_lines(chunk_size=1, decode_unicode=True):
        if x.startswith("data:"):
            yield json.loads(x[5:])


def wait(v=V):
    t = uid()
    r = tool("core_liveness_wait", {"run": t}, v=v, x=t, stream=True, token="fixed")
    f = frames(r)
    first = next(f)
    assert (
        first["method"] == "notifications/progress" and first["params"]["progress"] == 0
    )
    return t, r, f


def expect_phase(t, phase, sec=14):
    end = time.monotonic() + sec
    while time.monotonic() < end:
        item = state(t)
        if item["phase"] == phase:
            return item
        if item["phase"] in ("done", "cancelled"):
            raise AssertionError(item)
        time.sleep(0.25)
    raise RuntimeError((t, state(t), phase))


def ctl_done():
    t, r, f = wait()
    with r:
        ms = list(f)
    assert ms[-1]["result"]["structuredContent"]["ticks"] == 16
    z = state(t)
    assert z["phase"] == "done" and z["ticks"] == 16
    return z


def ctl_close():
    t, r, f = wait()
    assert state(t)["phase"] == "running"
    # Close the TCP response from the real client after the server started, without sending any cancellation notification.
    r.close()
    return t, expect_phase(t, "cancelled", 12)


def ctl_legacy(close_only):
    t, r, f = wait(OLD)
    time.sleep(1.05)
    start = state(t)
    assert start["version"] == OLD and start["ticks"] >= 1
    if close_only:
        r.close()
        return expect_phase(t, "done", 13)
    ack = req(
        "notifications/cancelled",
        {"requestId": t, "reason": "synthetic explicit cancellation"},
        v=OLD,
        nt=True,
    )
    assert ack.status_code == 202
    z = expect_phase(t, "cancelled", 3)
    with r:
        after = list(f)
        assert not any("result" in a for a in after)
    assert z["signal"] == "notifications/cancelled" and z["ticks"] < 16
    return z


def changed():
    f = asresult(req("resources/read", {"uri": R}))["contents"][0]["text"]
    before = int(f.rsplit("_", 1)[-1])
    prompts0 = [x["name"] for x in asresult(req("prompts/list"))["prompts"]]
    resource0 = [x["uri"] for x in asresult(req("resources/list"))["resources"]]
    tools0 = [x["name"] for x in asresult(req("tools/list"))["tools"]]
    fpos = {
        "toolsListChanged": True,
        "promptsListChanged": True,
        "resourcesListChanged": True,
        "resourceSubscriptions": [R, "core://synthetic-change/unknown"],
    }
    fneg = {"resourceSubscriptions": ["core://synthetic-change/unknown"]}
    ip, inone, ires = uid(), uid(), uid()
    p = req("subscriptions/listen", {"notifications": fpos}, x=ip, stream=True)
    n = req("subscriptions/listen", {"notifications": fneg}, x=inone, stream=True)
    only = req(
        "subscriptions/listen",
        {"notifications": {"resourceSubscriptions": [R]}},
        x=ires,
        stream=True,
    )
    streams = [(p, ip), (n, inone), (only, ires)]
    roots = [frames(x) for x, _ in streams]
    for gen, (r, id1) in zip(roots, streams):
        a = next(gen)
        assert (
            a["method"] == "notifications/subscriptions/acknowledged"
            and a["params"]["_meta"][NS + "subscriptionId"] == id1
        )
        expect = (
            {**fpos, "resourceSubscriptions": [R]}
            if id1 == ip
            else ({"resourceSubscriptions": [R]} if id1 == ires else {})
        )
        assert a["params"]["notifications"] == expect, a
    marker = asresult(tool("core_change_once"))["structuredContent"]
    rev = marker["revision"]
    assert rev == before + 1
    callback = asresult(req("resources/read", {"uri": R}))["contents"][0]["text"]
    assert callback == "SYNTHETIC_RESOURCE_REVISION_" + str(rev)
    prompts1 = [x["name"] for x in asresult(req("prompts/list"))["prompts"]]
    resource1 = [x["uri"] for x in asresult(req("resources/list"))["resources"]]
    tools1 = [x["name"] for x in asresult(req("tools/list"))["tools"]]
    assert prompts1 != prompts0 and resource1 != resource0 and tools1 != tools0
    with ThreadPoolExecutor(max_workers=3) as t:
        abc = list(t.map(list, roots))
    for row, (_, sid) in zip(abc, streams):
        assert row[-1]["result"]["_meta"][NS + "subscriptionId"] == sid
        assert all(d["params"]["_meta"][NS + "subscriptionId"] == sid for d in row[:-1])
    methods = lambda a: [x.get("method") for x in a if "method" in x]
    assert methods(abc[0]) == [
        "notifications/tools/list_changed",
        "notifications/prompts/list_changed",
        "notifications/resources/list_changed",
        "notifications/resources/updated",
    ]
    assert not methods(abc[1]) and methods(abc[2]) == [
        "notifications/resources/updated"
    ]
    print(
        "Actual work mutation bumped fake resource content and prompt/resource/tool list revision:",
        before,
        "→",
        rev,
    )
    print(
        "ACK subset then actual changes, full/rejected URI/resource only:",
        *[methods(row) for row in abc],
        sep=" | ",
    )
    for r, _ in streams:
        r.close()


if __name__ == "__main__":
    assert asresult(req("server/discover"))["capabilities"]["resources"]["subscribe"]
    assert (
        asresult(
            req(
                "initialize",
                {
                    "protocolVersion": OLD,
                    "capabilities": {},
                    "clientInfo": {"name": "fixture", "version": "1"},
                },
                v=OLD,
            )
        )["protocolVersion"]
        == OLD
    )
    with ThreadPoolExecutor(max_workers=5) as e:
        a = e.submit(ctl_done)
        b = e.submit(ctl_close)
        c = e.submit(ctl_legacy, False)
        d = e.submit(ctl_legacy, True)
        f = e.submit(changed)
        print("Modern keep response open:", a.result(), flush=True)
        t, m = b.result()
        print("Modern close actual response stream (no JSON cancel):", m, flush=True)
        assert state(t) == m, "work tick count kept moving after terminal cancellation"
        print("Legacy explicit notification and HTTP 202:", c.result(), flush=True)
        print(
            "Legacy disconnect only, no cancellation request:", d.result(), flush=True
        )
        f.result()
