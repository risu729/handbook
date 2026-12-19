"""Loopback-only inert Events catalogue, deterministic A/B; no external calls."""

import json, time, threading
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer

VERSION = "2026-07-28"
NS = "io.modelcontextprotocol/"
EXT = NS + "events"
LOCK = threading.Condition()
S = {m: {"phase": 0, "pages": [], "acks": 0, "notifications": 0} for m in ("off", "on")}


def desc(name, invalid=False):
    args = (
        {
            "type": "object",
            "properties": {"probe": {"type": "string", "x-mcp-header": "Bad Header"}},
        }
        if invalid
        else {"type": "object", "properties": {}}
    )
    return {
        "name": name,
        "description": "Fixed synthetic-only descriptor",
        "delivery": ["poll"],
        "inputSchema": args,
        "payloadSchema": {"type": "object", "properties": {}},
    }


class H(BaseHTTPRequestHandler):
    protocol_version = "HTTP/1.1"

    def log_message(self, *a):
        pass

    def out(self, status, obj):
        b = json.dumps(obj, separators=(",", ":")).encode()
        self.send_response(status)
        self.send_header("Content-Type", "application/json")
        self.send_header("Content-Length", str(len(b)))
        self.send_header("Mcp-Protocol-Version", VERSION)
        self.end_headers()
        self.wfile.write(b)

    def do_GET(self):
        if self.path != "/status":
            self.out(404, {})
            return
        with LOCK:
            self.out(200, S)

    def do_POST(self):
        parts = self.path.split("/")
        if len(parts) != 3 or parts[2] not in S:
            self.out(404, {})
            return
        mode = parts[2]
        s = S[mode]
        try:
            n = int(self.headers.get("Content-Length", "0"))
            assert 0 < n <= 8192
            q = json.loads(self.rfile.read(n))
            assert isinstance(q, dict)
        except (ValueError, AssertionError):
            self.out(400, {})
            return
        if parts[1] == "switch":
            with LOCK:
                if q != {"change": "fixed"} or s["acks"] < 1 or s["phase"] != 0:
                    self.out(409, {})
                    return
                s["phase"] = 1
                LOCK.notify_all()
            self.out(200, {"phase": 1})
            return
        if parts[1] != "mcp":
            self.out(404, {})
            return
        rid = q.get("id")
        p = q.get("params", {})
        m = q.get("method")

        def res(**r):
            return {
                "jsonrpc": "2.0",
                "id": rid,
                "result": {"resultType": "complete", **r},
            }

        def bad(code, msg):
            return {
                "jsonrpc": "2.0",
                "id": rid,
                "error": {"code": code, "message": msg},
            }

        if (
            self.headers.get("Mcp-Protocol-Version") != VERSION
            or p.get("_meta", {}).get(NS + "protocolVersion") != VERSION
        ):
            self.out(400, bad(-32020, "Expected modern synthetic control"))
            return
        if m == "server/discover":
            self.out(
                200,
                res(
                    supportedVersions=[VERSION],
                    capabilities={
                        "tools": {},
                        "extensions": {EXT: {"listChanged": True}},
                    },
                    serverInfo={
                        "name": "loopback-events-catalogue",
                        "version": "1.0.0",
                    },
                ),
            )
            return
        if m == "tools/list":
            self.out(200, res(tools=[]))
            return
        if m == "events/list":
            c = p.get("cursor")
            if c not in (None, "next-page"):
                self.out(400, bad(-32602, "Invalid synthetic cursor"))
                return
            with LOCK:
                phase = s["phase"]
                s["pages"].append([phase, c])
            if c is None:
                self.out(
                    200,
                    res(
                        events=[
                            desc("synthetic.stable"),
                            desc("synthetic.new" if phase else "synthetic.old"),
                        ],
                        nextCursor="next-page",
                        ttlMs=0,
                        cacheScope="private",
                    ),
                )
            else:
                self.out(
                    200,
                    res(
                        events=[
                            desc("synthetic.page.two"),
                            desc("synthetic.invalid.header", True),
                        ],
                        ttlMs=0,
                        cacheScope="private",
                    ),
                )
            return
        if m == "subscriptions/listen":
            has = p.get("notifications", {}).get("eventsListChanged") is True
            tag = {"_meta": {NS + "subscriptionId": rid}}

            def frame(obj):
                self.wfile.write(
                    (
                        "data: " + json.dumps(obj, separators=(",", ":")) + "\n\n"
                    ).encode()
                )
                self.wfile.flush()

            def note(method, **params):
                frame({"jsonrpc": "2.0", "method": method, "params": {**tag, **params}})

            try:
                self.send_response(200)
                self.send_header("Content-Type", "text/event-stream")
                self.send_header("Cache-Control", "no-store")
                self.send_header("Connection", "close")
                self.end_headers()
                self.close_connection = True
                with LOCK:
                    phase = s["phase"]
                note(
                    "notifications/subscriptions/acknowledged",
                    notifications={"eventsListChanged": True} if has else {},
                )
                with LOCK:
                    if has:
                        s["acks"] += 1
                    changed = LOCK.wait_for(lambda: s["phase"] != phase, 90)
                if changed and has:
                    note("notifications/events/list_changed")
                    with LOCK:
                        s["notifications"] += 1
                time.sleep(9)
                frame(res(**tag))
            except OSError:
                pass
            return
        self.out(404, bad(-32601, "Outside the fixed synthetic fixture"))


ThreadingHTTPServer(("127.0.0.1", 13484), H).serve_forever()
