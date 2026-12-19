"""Raw stdio probe for the actual pinned Interceptors Go reference. No network."""

import json, subprocess, sys, selectors

EXT = "io.modelcontextprotocol/interceptors"
proc = subprocess.Popen(
    [sys.argv[1]],
    stdin=subprocess.PIPE,
    stdout=subprocess.PIPE,
    stderr=subprocess.PIPE,
    text=True,
    encoding="utf-8",
    bufsize=1,
)
selector = selectors.DefaultSelector()
selector.register(proc.stdout, selectors.EVENT_READ)
seq = 0


def next_msg():
    if not selector.select(5):
        raise TimeoutError("prototype stdio read timed out")
    line = proc.stdout.readline()
    if not line:
        raise RuntimeError("prototype exited")
    return json.loads(line)


def send(method, p, expect=True):
    global seq
    seq += 1
    msg = dict(jsonrpc="2.0", method=method, params=p)
    if expect:
        msg["id"] = seq
    proc.stdin.write(json.dumps(msg) + "\n")
    proc.stdin.flush()
    if not expect:
        return None
    for _ in range(8):
        out = next_msg()
        if out.get("id") == seq:
            return out
    raise RuntimeError("response id missing")


try:
    init = send(
        "initialize",
        dict(
            protocolVersion="2025-11-25",
            capabilities={},
            clientInfo=dict(name="synthetic-raw-stdio", version="0.1.0"),
        ),
    )["result"]
    events = init["capabilities"]["extensions"][EXT]["supportedEvents"]
    assert events == ["tools/call"]
    send("notifications/initialized", {}, False)
    l = send("interceptors/list", {"event": "tools/call"})["result"]["interceptors"]
    assert [d["name"] for d in l] == ["synthetic_fixed_validator"]
    assert (
        send("interceptors/list", {"event": "resources/read"})["result"]["interceptors"]
        == []
    )
    for sample, want in (("SYNTHETIC_ALLOW", True), ("SYNTHETIC_DENY", False)):
        r = send(
            "interceptor/invoke",
            dict(
                name=l[0]["name"],
                event="tools/call",
                phase="request",
                payload=dict(
                    method="tools/call",
                    params=dict(name="synthetic_tool", arguments=dict(sample=sample)),
                ),
            ),
        )["result"]
        assert (
            "valid" not in r and r["validation"]["valid"] is want and "payload" not in r
        )
        print(
            "INTERCEPTOR_REFERENCE",
            json.dumps(
                dict(
                    version=init["protocolVersion"],
                    matched=len(l),
                    sample=sample,
                    draftFlatValid="valid" in r,
                    referenceNestedValid=r["validation"]["valid"],
                    responseHasMutation="payload" in r,
                ),
                separators=(",", ":"),
            ),
        )
finally:
    proc.stdin.close()
    proc.wait(timeout=5)
