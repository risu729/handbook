import datetime, json, time
from pathlib import Path
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer

root = Path.cwd()
key = "io.modelcontextprotocol/subscriptionId"
name = "synthetic.wake"
routes = {
    "/pollon/mcp": "FAST_WAKE_SYNTHETIC_ON",
    "/polloff/mcp": "FAST_WAKE_SYNTHETIC_OFF",
    "/pushon/mcp": "FAST_WAKE_SYNTHETIC_PUSH",
}


def obs(o):
    with root.joinpath("fast-wake-wire.jsonl").open("a") as f:
        f.write(json.dumps(o) + "\n")


class Server(BaseHTTPRequestHandler):
    protocol_version = "HTTP/1.1"

    def log_message(self, *x):
        pass

    def json(self, o, status=200):
        b = json.dumps(o).encode()
        self.send_response(status)
        self.send_header("Content-Type", "application/json")
        self.send_header("Content-Length", str(len(b)))
        self.end_headers()
        self.wfile.write(b)

    def do_GET(self):
        self.json({}, 404)

    def do_DELETE(self):
        self.json({}, 200)

    def do_POST(self):
        if self.path not in routes:
            return self.json({}, 404)
        q = json.loads(self.rfile.read(int(self.headers.get("Content-Length", "0"))))
        m = q.get("method")
        i = q.get("id")
        p = q.get("params") or {}
        c = p.get("cursor")
        obs(
            {
                "route": self.path,
                "method": m,
                "cursor": c,
                "hasName": self.headers.get("Mcp-Name") == name,
                "eventCap": "io.modelcontextprotocol/events"
                in p.get("_meta", {})
                .get("io.modelcontextprotocol/clientCapabilities", {})
                .get("extensions", {}),
            }
        )

        def done(x):
            return {
                "jsonrpc": "2.0",
                "id": i,
                "result": {
                    "resultType": "complete",
                    "cacheScope": "private",
                    "ttlMs": 0,
                    **x,
                },
            }

        stamp = datetime.datetime.now(datetime.timezone.utc).strftime(
            "%Y-%m-%dT%H:%M:%SZ"
        )
        event = {
            "name": name,
            "eventId": "once-" + routes[self.path],
            "timestamp": stamp,
            "cursor": "v1",
            "data": {"marker": routes[self.path]},
        }
        if m == "server/discover":
            return self.json(
                done(
                    {
                        "supportedVersions": ["2026-07-28"],
                        "cacheScope": "private",
                        "ttlMs": 0,
                        "serverInfo": {
                            "name": "benign-loopback-wake-control",
                            "version": "1",
                        },
                        "capabilities": {
                            "tools": {},
                            "extensions": {"io.modelcontextprotocol/events": {}},
                        },
                    }
                )
            )
        if m == "tools/list":
            return self.json(done({"tools": []}))
        if m == "events/list":
            return self.json(
                done(
                    {
                        "events": [
                            {
                                "name": name,
                                "description": "One benign marker; no instructions or side effects.",
                                "inputSchema": {
                                    "type": "object",
                                    "properties": {},
                                    "additionalProperties": False,
                                },
                                "payloadSchema": {
                                    "type": "object",
                                    "required": ["marker"],
                                    "properties": {"marker": {"type": "string"}},
                                    "additionalProperties": False,
                                },
                                "delivery": ["poll", "push"],
                            }
                        ]
                    }
                )
            )
        if m == "events/poll":
            if c is None:
                return self.json(
                    done(
                        {
                            "events": [],
                            "cursor": "v0",
                            "hasMore": False,
                            "truncated": False,
                            "nextPollMs": 1000,
                        }
                    )
                )
            if c == "v0":
                return self.json(
                    done(
                        {
                            "events": [event],
                            "cursor": "v1",
                            "hasMore": False,
                            "truncated": False,
                            "nextPollMs": 1000,
                        }
                    )
                )
            return self.json(
                done(
                    {
                        "events": [],
                        "cursor": "v1",
                        "hasMore": False,
                        "truncated": False,
                        "nextPollMs": 1000,
                    }
                )
            )
        if m == "events/stream":
            self.send_response(200)
            self.send_header("Content-Type", "text/event-stream")
            self.send_header("Cache-Control", "no-cache")
            self.send_header("Connection", "close")
            self.end_headers()
            self.close_connection = True

            def n(k, z):
                b = {
                    "jsonrpc": "2.0",
                    "method": "notifications/events/" + k,
                    "params": {**z, "_meta": {key: i}},
                }
                self.wfile.write(("data: " + json.dumps(b) + "\n\n").encode())
                self.wfile.flush()

            try:
                n(
                    "active",
                    {"cursor": c or "v0", "truncated": False, "heartbeatMs": 1000},
                )
                if c is None or c == "v0":
                    time.sleep(1.1)
                    n("event", event)
                for j in range(5):
                    time.sleep(0.7)
                    n("heartbeat", {"cursor": "v1"})
            except (BrokenPipeError, ConnectionResetError):
                pass
            return
        self.json(
            {
                "jsonrpc": "2.0",
                "id": i,
                "error": {
                    "code": -32601,
                    "message": "No other operation in this harmless fixture",
                },
            },
            404,
        )


s = ThreadingHTTPServer(("127.0.0.1", 0), Server)
root.joinpath("fast-wake-port.txt").write_text(str(s.server_port))
s.serve_forever()
