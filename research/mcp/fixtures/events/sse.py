import datetime, json, sys, time, threading
from pathlib import Path
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer

root = Path.cwd()
audit = root / "sse-observer.jsonl"
port_file = root / "sse-port.txt"
KEY = "io.modelcontextprotocol/subscriptionId"
event = "synthetic.cursor-proof"


def auditrow(x):
    with audit.open("a", encoding="utf-8") as f:
        f.write(json.dumps(x) + "\n")


def occurrence(n, c):
    return {
        "name": event,
        "eventId": "synthetic-resume-" + str(n),
        "timestamp": datetime.datetime.now(datetime.timezone.utc).strftime(
            "%Y-%m-%dT%H:%M:%SZ"
        ),
        "cursor": c,
        "data": {"marker": "SYNTHETIC_CURSOR_EVENT", "step": n},
    }


def descriptor():
    return {
        "name": event,
        "title": "Synthetic cursor proof",
        "description": "Benign loopback test only",
        "inputSchema": {
            "type": "object",
            "properties": {},
            "additionalProperties": False,
        },
        "payloadSchema": {
            "type": "object",
            "properties": {"marker": {"type": "string"}, "step": {"type": "integer"}},
            "required": ["marker", "step"],
            "additionalProperties": False,
        },
        "delivery": ["push"],
    }


class Server(BaseHTTPRequestHandler):
    protocol_version = "HTTP/1.1"

    def log_message(self, *x):
        pass

    def js(self, b, status=200):
        b = json.dumps(b).encode()
        self.send_response(status)
        self.send_header("Content-Type", "application/json")
        self.send_header("Content-Length", str(len(b)))
        self.end_headers()
        self.wfile.write(b)

    def do_GET(self):
        self.js({"synthetic": True}, 404)

    def do_DELETE(self):
        self.js({}, 200)

    def do_POST(self):
        if self.path not in ("/mcp", "/missing-meta", "/complete-with-meta"):
            return self.js({}, 404)
        q = json.loads(self.rfile.read(int(self.headers.get("Content-Length", "0"))))
        m = q.get("method")
        n = q.get("id")
        p = q.get("params", {})
        auditrow(
            {
                "route": self.path,
                "method": m,
                "cursor": p.get("cursor"),
                "hasMcpName": self.headers.get("Mcp-Name") == event,
                "hasEventsCapability": "io.modelcontextprotocol/events"
                in p.get("_meta", {})
                .get("io.modelcontextprotocol/clientCapabilities", {})
                .get("extensions", {}),
            }
        )
        complete = lambda x: {
            "jsonrpc": "2.0",
            "id": n,
            "result": {"resultType": "complete", **x},
        }
        if m == "server/discover":
            return self.js(
                complete(
                    {
                        "supportedVersions": ["2026-07-28"],
                        "cacheScope": "private",
                        "ttlMs": 0,
                        "serverInfo": {
                            "name": "loopback-event-cursor-witness",
                            "version": "1.0",
                        },
                        "capabilities": {
                            "tools": {},
                            "extensions": {"io.modelcontextprotocol/events": {}},
                        },
                    }
                )
            )
        if m == "tools/list":
            return self.js(complete({"tools": []}))
        if m == "events/list":
            return self.js(complete({"events": [descriptor()]}))
        if m != "events/stream":
            return self.js(
                {
                    "jsonrpc": "2.0",
                    "id": n,
                    "error": {
                        "code": -32601,
                        "message": "Not a loopback proof operation",
                    },
                },
                404,
            )
        self.send_response(200)
        self.send_header("Content-Type", "text/event-stream")
        self.send_header("Cache-Control", "no-cache")
        self.send_header("Connection", "close")
        self.end_headers()
        self.close_connection = True

        def send(method, x):
            params = {**x}
            if self.path != "/missing-meta":
                params["_meta"] = {KEY: n}
            b = {
                "jsonrpc": "2.0",
                "method": "notifications/events/" + method,
                "params": params,
            }
            self.wfile.write(("data: " + json.dumps(b) + "\n\n").encode())
            self.wfile.flush()
            time.sleep(0.15)

        try:
            c = p.get("cursor")
            if c is None:
                send(
                    "active", {"cursor": "p0", "truncated": False, "heartbeatMs": 2000}
                )
                send("event", occurrence(1, "p1"))
                send("heartbeat", {"cursor": "p1h"})
                if self.path in ("/missing-meta", "/complete-with-meta"):
                    self.wfile.write(
                        ("data: " + json.dumps(complete({})) + "\n\n").encode()
                    )
                    self.wfile.flush()
                # No terminated: intentionally mimic a closed response socket.
                return
            # The recorded input cursor proves the native client, not our driver, resumed.
            send("active", {"cursor": c, "truncated": False, "heartbeatMs": 2000})
            send(
                "event", occurrence(1, "p1h")
            )  # bounded delivery duplicate, same eventId
            send("event", occurrence(2, "p2"))
            send(
                "terminated",
                {
                    "error": {
                        "code": -32026,
                        "message": "Synthetic stream ended intentionally",
                    }
                },
            )
            self.wfile.write(("data: " + json.dumps(complete({})) + "\n\n").encode())
            self.wfile.flush()
        except (BrokenPipeError, ConnectionResetError):
            pass


server = ThreadingHTTPServer(("127.0.0.1", 0), Server)
port_file.write_text(str(server.server_port))
server.serve_forever()
