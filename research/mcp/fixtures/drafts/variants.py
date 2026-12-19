"""Raw stdio probe for the actual pinned experimental Go prototype. No network."""

import json, subprocess, sys, selectors

EXT = "io.modelcontextprotocol/server-variants"
SEL = "io.modelcontextprotocol/server-variant"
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


def names(resp):
    return [t["name"] for t in resp["result"]["tools"]]


def sel(v, **kw):
    return {"_meta": {SEL: v}, **kw}


def emit(name, v):
    print(name, json.dumps(v, separators=(",", ":")))


try:
    init = send(
        "initialize",
        dict(
            protocolVersion="2025-11-25",
            capabilities={},
            clientInfo=dict(name="synthetic-raw-stdio", version="0.1.0"),
        ),
    )["result"]
    seen = init["capabilities"]["experimental"][EXT]
    ids = [row["id"] for row in seen["availableVariants"]]
    assert ids == ["alpha", "beta"] and seen["moreVariantsAvailable"] is False
    emit("VARIANTS_DISCOVERY", dict(version=init["protocolVersion"], advertised=ids))
    send("notifications/initialized", {}, False)
    baseline = send("tools/list", {})
    a = send("tools/list", sel("alpha"))
    b = send("tools/list", sel("beta"))
    assert names(baseline) == names(a) == ["alpha_probe"] and names(b) == ["beta_probe"]
    pc = a["result"]["nextCursor"]
    second = send("tools/list", sel("alpha", cursor=pc))
    assert names(second) == ["alpha_second"]
    cross = send("tools/list", sel("beta", cursor=pc))
    assert cross["error"]["code"] == -32602
    pick = send("tools/call", sel("beta", name="beta_probe", arguments={}))
    assert pick["result"]["structuredContent"]["marker"] == "SYNTHETIC_VARIANT_beta"
    wrong = send("tools/call", sel("alpha", name="beta_probe", arguments={}))
    assert (
        wrong["error"]["code"] == -32602
        and wrong["error"]["data"]["activeVariant"] == "alpha"
    )
    unknown = send("tools/list", sel("nonexistent"))
    assert unknown["error"]["code"] == -32602
    emit(
        "VARIANTS_ROUTING",
        dict(
            default=names(baseline),
            alpha=names(a),
            beta=names(b),
            selected=pick["result"]["structuredContent"]["marker"],
            page2=names(second),
            crossVariantCursor=cross["error"]["code"],
            wrongTool=wrong["error"]["data"]["activeVariant"],
            unknownVariant=unknown["error"]["code"],
        ),
    )
finally:
    proc.stdin.close()
    proc.wait(timeout=5)
