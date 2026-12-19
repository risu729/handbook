"""Loopback toy: switch visibility of fixed inert tools; never authorizes real users."""

import json, threading, time, sys
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer

VERSION = "2026-07-28"
NS = "io.modelcontextprotocol/"
INFO = {"name": "synthetic-catalog-change", "version": "1.0.0"}
CAP = {"tools": {"listChanged": True}}
LOCK = threading.Condition()
LOG = threading.Lock()
STATE = {"grant_phase": "before", "signal": "none"}
SCHEMA = {"type": "object", "properties": {}, "additionalProperties": False}
EXACT = {"common_toy", "retired_toy", "new_toy"}


def log(kind, **extra):
    with LOG:
        print(json.dumps({"kind": kind, **extra}, separators=(",", ":")), flush=True)


def tool(name):
    return {
        "name": name,
        "description": f"Fixed inert marker {name}",
        "inputSchema": SCHEMA,
        "annotations": {"readOnlyHint": True, "destructiveHint": False},
    }


def env(id, value):
    return {"jsonrpc": "2.0", "id": id, "result": {"resultType": "complete", **value}}


def note(method, params):
    return {"jsonrpc": "2.0", "method": method, "params": params}


class Fixture(BaseHTTPRequestHandler):
    protocol_version = "HTTP/1.1"

    def log_message(self, *args):
        pass

    def give(self, code, value):
        b = json.dumps(value, separators=(",", ":")).encode()
        self.send_response(code)
        self.send_header("Content-Type", "application/json")
        self.send_header("Content-Length", str(len(b)))
        self.end_headers()
        self.wfile.write(b)

    def frame(self, obj):
        self.wfile.write(
            ("data: " + json.dumps(obj, separators=(",", ":")) + "\n\n").encode()
        )
        self.wfile.flush()

    def fail(self, id, status, code, msg):
        return self.give(
            status,
            {"jsonrpc": "2.0", "id": id, "error": {"code": code, "message": msg}},
        )

    def do_POST(self):
        try:
            size = int(self.headers.get("Content-Length", "0"))
            assert 0 < size <= 8192
            q = json.loads(self.rfile.read(size))
            assert isinstance(q, dict)
        except (ValueError, AssertionError):
            return self.fail(None, 400, -32700, "Expected bounded synthetic JSON")
        if self.path == "/__toy_switch":
            k = q.get("signal")
            if (
                k not in ("correct", "wrong", "silent")
                or STATE["grant_phase"] != "before"
            ):
                return self.fail(None, 400, -32602, "Expected one new toy switch")
            with LOCK:
                STATE.update(grant_phase="after", signal=k)
                log(
                    "state_changed",
                    signal=k,
                    new_visible="new_toy",
                    retired="retired_toy",
                )
                LOCK.notify_all()
            return self.give(200, {"changed": True})
        if self.path != "/mcp":
            return self.fail(None, 404, -32601, "Only loopback MCP fixture")
        id = q.get("id")
        method = q.get("method")
        p = q.get("params", {})
        meta = p.get("_meta", {})
        wire = self.headers.get("Mcp-Protocol-Version")
        body = meta.get(NS + "protocolVersion")
        mh = self.headers.get("Mcp-Method") == method
        nm = self.headers.get("Mcp-Name") == p.get("name")
        with LOCK:
            phase = STATE["grant_phase"]
        log(
            "wire_request",
            method=method,
            phase=phase,
            wire=wire,
            body=body,
            method_match=mh,
            name_match=nm,
            subscribed_tools=p.get("notifications", {}).get("toolsListChanged") is True,
        )
        if wire != VERSION or body != VERSION or not mh:
            return self.fail(id, 400, -32020, "Synthetic modern headers do not match")
        if method == "server/discover":
            return self.give(
                200,
                env(
                    id,
                    {
                        "serverInfo": INFO,
                        "supportedVersions": [VERSION],
                        "capabilities": CAP,
                        "ttlMs": 60000,
                        "cacheScope": "private",
                    },
                ),
            )
        if method == "tools/list":
            second = "retired_toy" if phase == "before" else "new_toy"
            log("issued_catalog", phase=phase, second=second)
            return self.give(
                200,
                env(
                    id,
                    {
                        "tools": [tool("common_toy"), tool(second)],
                        "ttlMs": 60000,
                        "cacheScope": "private",
                    },
                ),
            )
        if method == "tools/call":
            name = p.get("name")
            if not nm:
                return self.fail(id, 400, -32020, "Synthetic tool name mismatch")
            if name not in EXACT:
                return self.fail(id, 400, -32602, "Not a fixture tool")
            if (phase == "before" and name == "new_toy") or (
                phase == "after" and name == "retired_toy"
            ):
                log("denied_stale_tool", phase=phase, name=name)
                return self.fail(
                    id, 400, -32602, "Not authorized by current synthetic visibility"
                )
            log("called_toy_tool", phase=phase, name=name)
            return self.give(
                200,
                env(
                    id,
                    {
                        "content": [
                            {"type": "text", "text": "SYNTHETIC_" + name.upper()}
                        ],
                        "isError": False,
                    },
                ),
            )
        if method == "subscriptions/listen":
            has = p.get("notifications", {}).get("toolsListChanged") is True
            tagged = {"_meta": {NS + "subscriptionId": id}}
            try:
                self.send_response(200)
                self.send_header("Content-Type", "text/event-stream")
                self.send_header("Cache-Control", "no-store")
                self.send_header("Connection", "close")
                self.end_headers()
                self.close_connection = True
                self.frame(
                    note(
                        "notifications/subscriptions/acknowledged",
                        {
                            **tagged,
                            "notifications": {"toolsListChanged": True} if has else {},
                        },
                    )
                )
                log("watch_ack", phase=phase, tools=has)
                with LOCK:
                    changed = LOCK.wait_for(lambda: STATE["grant_phase"] != phase, 16)
                    signal = STATE["signal"]
                if changed and has and signal in ("correct", "wrong"):
                    route = id if signal == "correct" else "not-this-subscription"
                    self.frame(
                        note(
                            "notifications/tools/list_changed",
                            {"_meta": {NS + "subscriptionId": route}},
                        )
                    )
                    log("notice_sent", signal=signal, matched=route == id)
                elif changed:
                    log("no_notice", signal=signal)
                time.sleep(2.0)
                self.frame(env(id, tagged))
            except OSError:
                log("watch_peer_closed")
            return
        return self.fail(id, 404, -32601, "Method not implemented by synthetic control")

    def do_GET(self):
        self.send_response(405)
        self.send_header("Content-Length", "0")
        self.end_headers()


if __name__ == "__main__":
    srv = ThreadingHTTPServer(("127.0.0.1", 0), Fixture)
    with open(sys.argv[1], "x", encoding="ascii") as f:
        f.write(str(srv.server_port))
    srv.serve_forever()
