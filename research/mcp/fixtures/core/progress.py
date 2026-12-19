"""No-op localhost fixture: record real product progress tokens and cancellation."""

import json, time, socket, select, threading
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer

LOCK = threading.RLock()
MOD = "2026-07-28"
LEG = "2025-11-25"
NS = "io.modelcontextprotocol/"
S = {e: {"runs": []} for e in ("modern", "legacy")}
TOOL = {
    "name": "synthetic_progress_check",
    "description": "Fixed no-op progress only; no files or external calls",
    "inputSchema": {"type": "object", "properties": {}, "additionalProperties": False},
    "annotations": {"readOnlyHint": True, "destructiveHint": False},
}


class H(BaseHTTPRequestHandler):
    protocol_version = "HTTP/1.1"

    def log_message(self, *a):
        pass

    def out(self, status, obj=None):
        b = b"" if obj is None else json.dumps(obj, separators=(",", ":")).encode()
        self.send_response(status)
        if obj is not None:
            self.send_header("Content-Type", "application/json")
        self.send_header("Content-Length", str(len(b)))
        self.end_headers()
        self.wfile.write(b)

    def do_GET(self):
        if self.path == "/status":
            with LOCK:
                self.out(200, S)
        else:
            self.out(405)

    def do_POST(self):
        era = self.path.removeprefix("/mcp/") if self.path.startswith("/mcp/") else ""
        if era not in S:
            self.out(404)
            return
        try:
            n = int(self.headers.get("Content-Length", "0"))
            assert 0 < n <= 8192
            q = json.loads(self.rfile.read(n))
            assert isinstance(q, dict)
        except (AssertionError, ValueError):
            self.out(400)
            return
        p = q.get("params", {})
        m = q.get("method")
        rid = q.get("id")
        modern = era == "modern"
        res = lambda val: {
            "jsonrpc": "2.0",
            "id": rid,
            "result": ({"resultType": "complete", **val} if modern else val),
        }
        info = {"name": "synthetic-progress-cancel", "version": "1"}
        cap = {"tools": {}}
        if m == "server/discover" and modern:
            self.out(
                200,
                res(
                    {
                        "supportedVersions": [MOD],
                        "capabilities": cap,
                        "serverInfo": info,
                    }
                ),
            )
            return
        if m == "initialize" and not modern:
            self.out(
                200,
                res({"protocolVersion": LEG, "capabilities": cap, "serverInfo": info}),
            )
            return
        if m == "notifications/initialized":
            self.out(202)
            return
        if m == "tools/list":
            self.out(
                200,
                res(
                    {
                        "tools": [TOOL],
                        **({"ttlMs": 0, "cacheScope": "private"} if modern else {}),
                    }
                ),
            )
            return
        if m == "notifications/cancelled":
            with LOCK:
                for run in S[era]["runs"]:
                    if p.get("requestId") == run["_id"]:
                        run["explicit"] += 1
            self.out(202)
            return
        if m != "tools/call" or p.get("name") != TOOL["name"]:
            self.out(
                404,
                {
                    "jsonrpc": "2.0",
                    "id": rid,
                    "error": {
                        "code": -32601,
                        "message": "Not part of synthetic fixture",
                    },
                },
            )
            return
        token = p.get("_meta", {}).get("progressToken")
        version = self.headers.get("Mcp-Protocol-Version")
        run = {
            "_id": rid,
            "token_present": token is not None,
            "ticks": 0,
            "explicit": 0,
            "closed": False,
            "reason": "running",
            "wire": version,
        }
        with LOCK:
            S[era]["runs"].append(run)

        def frame(v):
            self.wfile.write(
                ("data: " + json.dumps(v, separators=(",", ":")) + "\n\n").encode()
            )
            self.wfile.flush()

        try:
            self.send_response(200)
            self.send_header("Content-Type", "text/event-stream")
            self.send_header("Connection", "close")
            self.send_header("Cache-Control", "no-store")
            self.end_headers()
            self.close_connection = True
            for i in range(1, 46):
                with LOCK:
                    if run["explicit"] and not modern:
                        run["reason"] = "explicit-notification"
                        return
                ready, _, _ = select.select([self.connection], [], [], 1.0)
                if ready and not self.connection.recv(1, socket.MSG_PEEK):
                    with LOCK:
                        run["closed"] = True
                        run["reason"] = "stream-close"
                    return
                if token is not None:
                    frame(
                        {
                            "jsonrpc": "2.0",
                            "method": "notifications/progress",
                            "params": {
                                "progressToken": token,
                                "progress": i,
                                "total": 45,
                                "message": "SYNTHETIC_PROGRESS_CHECK",
                            },
                        }
                    )
                with LOCK:
                    run["ticks"] = i
            frame(
                res(
                    {
                        "content": [{"type": "text", "text": "SYNTHETIC_FINISHED"}],
                        "isError": False,
                    }
                )
            )
            with LOCK:
                run["reason"] = "natural-complete"
        except OSError:
            with LOCK:
                run["closed"] = True
                run["reason"] = "stream-close"


ThreadingHTTPServer(("127.0.0.1", 13504), H).serve_forever()
