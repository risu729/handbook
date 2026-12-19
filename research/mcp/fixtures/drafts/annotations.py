"""Synthetic MCP probe. No external I/O, arbitrary tool inputs, or persistent server state."""

from contextlib import contextmanager
from hashlib import sha256
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
import json
import multiprocessing as mp
from urllib.request import Request, build_opener, ProxyHandler

CORE = "2026-07-28"
LEGACY = "2025-11-25"
CAPS = "io.modelcontextprotocol/clientCapabilities"
PV = "io.modelcontextprotocol/protocolVersion"
CI = "io.modelcontextprotocol/clientInfo"
INTER = "io.modelcontextprotocol/interceptors"
ACTION = "io.modelcontextprotocol/action-metadata"
TRUST = "io.modelcontextprotocol/trust-annotations"
TOOL = "synthetic_constant"
REVIEW = "synthetic_review_preview"
HOOK = "synthetic_fixed_validator"
SAMPLES = {"SYNTHETIC_BASELINE", "SYNTHETIC_ALLOW", "SYNTHETIC_DENY"}
EVIDENCE = b'{"classification":"SYNTHETIC_ONLY"}'
HINTS = dict(
    title="Synthetic constant",
    readOnlyHint=True,
    destructiveHint=False,
    idempotentHint=True,
    openWorldHint=False,
)
SHAPE = dict(
    type="object",
    properties={"sample": {"enum": sorted(SAMPLES)}},
    required=["sample"],
    additionalProperties=False,
)
DESC = dict(
    name=HOOK,
    version="0.1.0",
    type="validation",
    hooks=[dict(events=["tools/call"], phase="request")],
    mode="active",
    failOpen=False,
    configSchema=dict(type="object", additionalProperties=False),
)


def params_for(sample, tool=TOOL):
    return dict(name=tool, arguments=dict(sample=sample))


def scoped_tool(p):
    args = p.get("arguments")
    return (
        set(p) <= {"_meta", "name", "arguments"}
        and p.get("name") in (TOOL, REVIEW)
        and isinstance(args, dict)
        and set(args) == {"sample"}
        and args["sample"] in SAMPLES
    )


def execute(role, msg, count):
    rp = msg.get("params", {})
    p = rp if isinstance(rp, dict) else {}
    meta = p.get("_meta", {})
    client = meta.get(CAPS, {}).get("extensions", {}) if isinstance(meta, dict) else {}
    m = msg.get("method")
    active = (
        {INTER: {"supportedEvents": ["tools/call"]}}
        if role == "validator"
        else {ACTION: {}, TRUST: {}}
    )
    cap = {"extensions": active}
    if role == "toy":
        cap["tools"] = {}
    info = dict(name="local-synthetic-" + role, version="0.1.0")
    if m == "initialize":
        return dict(protocolVersion=LEGACY, capabilities=cap, serverInfo=info)
    if m == "server/discover":
        return dict(supportedVersions=[CORE], capabilities=cap, serverInfo=info)
    if role == "validator" and m == "interceptors/list":
        if set(p) - {"event", "_meta"}:
            raise ValueError("expected optional event only")
        event = p.get("event")
        return dict(interceptors=[DESC] if event in (None, "tools/call") else [])
    if role == "validator" and m == "interceptor/invoke":
        payload = p.get("payload")
        if (
            set(p) - {"_meta", "name", "event", "phase", "payload"}
            or p.get("name") != HOOK
            or p.get("event") != "tools/call"
            or p.get("phase") != "request"
            or not isinstance(payload, dict)
            or set(payload) != {"method", "params"}
            or payload["method"] != "tools/call"
            or not isinstance(payload["params"], dict)
            or not scoped_tool(payload["params"])
            or "_meta" in payload["params"]
            or payload["params"]["name"] != TOOL
        ):
            raise ValueError("fixed synthetic tool payload required")
        sample = payload["params"]["arguments"]["sample"]
        ok = sample == "SYNTHETIC_ALLOW"
        out = dict(
            interceptor=HOOK,
            type="validation",
            phase="request",
            valid=ok,
            severity="info" if ok else "error",
        )
        if not ok:
            out["messages"] = [
                dict(
                    path="params.arguments.sample",
                    message="Synthetic rejection",
                    severity="error",
                )
            ]
        return out
    if role == "toy" and m == "tools/list":
        rows = []
        for name in (TOOL, REVIEW):
            ann = dict(HINTS)
            if ACTION in client:
                ann[ACTION] = dict(
                    inputMetadata=dict(destination="local", sensitivity="public"),
                    returnMetadata=dict(source="first-party", sensitivity="public"),
                    outcome="benign",
                    requiresReview=name == REVIEW,
                )
            rows.append(
                dict(
                    name=name,
                    description="Fixed local synthetic output only.",
                    inputSchema=SHAPE,
                    annotations=ann,
                )
            )
        return dict(tools=rows)
    if role == "toy" and m == "tools/call":
        if not scoped_tool(p):
            raise ValueError("fixed synthetic sample required")
        with count.get_lock():
            count.value += 1
        out = dict(
            content=[dict(type="text", text="SYNTHETIC_TOY_42")],
            structuredContent=dict(value=42),
            isError=False,
        )
        if meta.get(PV) == CORE:
            out["resultType"] = "complete"
        if TRUST in client:
            out["_meta"] = {
                TRUST: dict(
                    sensitive=True,
                    untrusted=True,
                    evidenceRef=dict(
                        type="synthetic-label.v1",
                        digest="sha256:" + sha256(EVIDENCE).hexdigest(),
                        canonicalization="jcs/rfc8785",
                    ),
                )
            }
        return out
    raise LookupError("method unavailable")


def start(role, queue, count):
    class Handler(BaseHTTPRequestHandler):
        def log_message(self, *unused):
            pass

        def do_POST(self):
            if self.path != "/mcp" or not (
                0 < int(self.headers.get("Content-Length", 0)) <= 4096
            ):
                self.send_error(400)
                return
            try:
                q = json.loads(self.rfile.read(int(self.headers["Content-Length"])))
                assert isinstance(q, dict) and q.get("jsonrpc") == "2.0"
                if q.get("method") == "notifications/initialized" and "id" not in q:
                    self.send_response(202)
                    self.end_headers()
                    return
                msg = {"jsonrpc": "2.0", "id": q["id"]}
                try:
                    msg["result"] = execute(role, q, count)
                except LookupError:
                    msg["error"] = dict(code=-32601, message="Method not found")
                except (KeyError, TypeError, ValueError, AttributeError):
                    msg["error"] = dict(
                        code=-32602, message="Invalid fixed fixture parameters"
                    )
                b = json.dumps(msg).encode()
                self.send_response(200)
                self.send_header("Content-Type", "application/json")
                self.send_header("Content-Length", str(len(b)))
                self.end_headers()
                self.wfile.write(b)
            except (ValueError, AssertionError, KeyError):
                self.send_error(400)

    with ThreadingHTTPServer(("127.0.0.1", 0), Handler) as http:
        queue.put(http.server_port)
        http.serve_forever()


@contextmanager
def peer(role):
    queue, count = mp.Queue(), mp.Value("i", 0)
    proc = mp.Process(target=start, args=(role, queue, count))
    proc.start()
    try:
        yield queue.get(timeout=5), count
    finally:
        proc.terminate()
        proc.join(timeout=5)
        assert not proc.is_alive()


opener = build_opener(ProxyHandler({}))
seq = 0


def rpc(port, method, params=None, ext=(), rev=CORE):
    global seq
    seq += 1
    p = dict(params or {})
    if rev == CORE:
        p["_meta"] = {
            PV: CORE,
            CI: {"name": "fixed-local-test-host", "version": "0.1"},
            CAPS: {"extensions": {x: {} for x in ext}},
        }
    notification = method == "notifications/initialized"
    q = dict(jsonrpc="2.0", method=method, params=p)
    if not notification:
        q["id"] = seq
    hdr = {
        "Content-Type": "application/json",
        "Accept": "application/json, text/event-stream",
        "MCP-Protocol-Version": rev,
        "Mcp-Method": method,
    }
    if method == "tools/call":
        hdr["Mcp-Name"] = p["name"]
    with opener.open(
        Request("http://127.0.0.1:" + str(port) + "/mcp", json.dumps(q).encode(), hdr),
        timeout=5,
    ) as f:
        if notification:
            assert f.status == 202 and f.read() == b""
            return True
        assert f.status == 200
        d = json.load(f)
    assert d["id"] == seq
    return d


def sout(label, value):
    print(label, json.dumps(value, separators=(",", ":")))


def main():
    with peer("toy") as (toy, sent), peer("validator") as (gate, _):
        assert rpc(
            gate,
            "initialize",
            {"protocolVersion": LEGACY, "capabilities": {}},
            rev=LEGACY,
        )["result"]["capabilities"]["extensions"][INTER]["supportedEvents"] == [
            "tools/call"
        ]
        assert rpc(gate, "notifications/initialized", rev=LEGACY)
        assert rpc(toy, "interceptors/list")["error"]["code"] == -32601
        assert rpc(gate, "tools/list", rev=LEGACY)["error"]["code"] == -32601
        r = rpc(gate, "interceptors/list", {"event": "tools/call"}, rev=LEGACY)[
            "result"
        ]["interceptors"]
        assert r == [DESC]
        assert (
            rpc(gate, "interceptors/list", {"event": "resources/read"}, rev=LEGACY)[
                "result"
            ]["interceptors"]
            == []
        )
        sout(
            "INTERCEPTOR_DISCOVERY",
            {
                "version": LEGACY,
                "initializedNotification": 202,
                "kind": r[0]["type"],
                "matched": len(r),
                "otherEvent": 0,
                "ordinaryToolServer": -32601,
                "interceptorHasNoTools": -32601,
            },
        )
        bad = dict(
            name=HOOK,
            event="tools/call",
            phase="response",
            payload=dict(method="tools/call", params=params_for("SYNTHETIC_ALLOW")),
        )
        assert (
            rpc(gate, "interceptor/invoke", bad, rev=LEGACY)["error"]["code"] == -32602
        )
        for sample, expected in (("SYNTHETIC_ALLOW", True), ("SYNTHETIC_DENY", False)):
            p = params_for(sample)
            request = dict(method="tools/call", params=p)
            before = json.dumps(request)
            res = rpc(
                gate,
                "interceptor/invoke",
                dict(name=HOOK, event="tools/call", phase="request", payload=request),
                rev=LEGACY,
            )["result"]
            assert res["valid"] is expected and res["phase"] == "request"
            assert "payload" not in res and json.dumps(request) == before
            n = sent.value
            if res["valid"]:
                assert (
                    rpc(toy, "tools/call", p)["result"]["structuredContent"]["value"]
                    == 42
                )
            assert sent.value - n == int(expected)
            sout(
                "INTERCEPTOR_DECISION",
                {
                    "sample": sample,
                    "valid": res["valid"],
                    "toolRequests": sent.value - n,
                    "changed": False,
                },
            )
        assert rpc(toy, "server/discover")["result"]["capabilities"]["extensions"] == {
            ACTION: {},
            TRUST: {},
        }
        q = rpc(toy, "tools/list")["result"]["tools"]
        a = rpc(toy, "tools/list", ext=[ACTION])["result"]["tools"]
        t = rpc(toy, "tools/list", ext=[TRUST])["result"]["tools"]
        h0 = q[0]["annotations"]
        h1 = {k: v for k, v in a[0]["annotations"].items() if k != ACTION}
        assert h0 == h1 == HINTS and q == t
        assert a[0]["annotations"][ACTION]["requiresReview"] is False
        assert a[1]["annotations"][ACTION]["requiresReview"] is True
        n = sent.value
        review = a[1]["annotations"][ACTION]["requiresReview"]
        assert (
            review and sent.value == n
        )  # compare only; model/CLI cannot submit the review
        sout(
            "ANNOTATION_LIST",
            {
                "coreStable": h0 == h1,
                "reviewSignal": review,
                "reviewPolicyInvokedTool": False,
            },
        )
        p = params_for("SYNTHETIC_BASELINE")
        plain = rpc(toy, "tools/call", p)["result"]
        aonly = rpc(toy, "tools/call", p, ext=[ACTION])["result"]
        raw = rpc(toy, "tools/call", p, ext=[TRUST])["result"]
        assert "_meta" not in plain and plain == aonly
        tags = raw["_meta"][TRUST]
        assert tags["sensitive"] and tags["untrusted"]
        assert tags["evidenceRef"]["digest"] == "sha256:" + sha256(EVIDENCE).hexdigest()
        assert tags["evidenceRef"]["canonicalization"] == "jcs/rfc8785"
        assert plain == {k: v for k, v in raw.items() if k != "_meta"}
        sout(
            "ANNOTATION_RESULT",
            {
                "baselineNoClaim": True,
                "contentUnchanged": True,
                "sensitive": tags["sensitive"],
                "untrusted": tags["untrusted"],
                "evidenceDigestVerified": True,
                "externalRequests": 0,
            },
        )


if __name__ == "__main__":
    main()
