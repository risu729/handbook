import json
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer

O = "http://127.0.0.1:43853"
V = "2026-07-28"
L = "2025-11-25"
C = "/.well-known/ai-catalog.json"
D = "/mcp/server-card"
CMT = "application/ai-catalog+json"
DMT = "application/mcp-server-card+json"
INFO = {
    "name": "local.example/synthetic-browser-card",
    "title": "Synthetic Browser Card",
    "version": "1.0.0",
    "description": "Fixed read-only localhost probe",
}
TOOL = {
    "name": "card_control",
    "description": "Read a fixed inert marker",
    "inputSchema": {"type": "object", "properties": {}, "additionalProperties": False},
    "annotations": {"readOnlyHint": True},
}


class Toy(BaseHTTPRequestHandler):
    def log_message(self, *arg):
        pass

    def send(self, status, doc=None, typ="application/json"):
        body = (
            json.dumps(doc, separators=(",", ":")).encode() if doc is not None else b""
        )
        self.send_response(status)
        self.send_header("Content-Type", typ)
        self.send_header("Content-Length", str(len(body)))
        self.send_header("Cache-Control", "no-store")
        self.send_header("Access-Control-Allow-Origin", "*")
        self.send_header("Access-Control-Allow-Methods", "GET")
        self.send_header("Access-Control-Allow-Headers", "Content-Type, If-None-Match")
        self.end_headers()
        if body:
            self.wfile.write(body)

    def seen(self, kind, path, m=None):
        print(
            json.dumps(
                {
                    "http": kind,
                    "path": path if path in ("/", "/mcp", C, D) else "[other]",
                    "rpc": m
                    if m
                    in (
                        "initialize",
                        "notifications/initialized",
                        "server/discover",
                        "tools/list",
                        "tools/call",
                        "ping",
                    )
                    else "[none]",
                }
            ),
            flush=True,
        )

    def do_OPTIONS(self):
        self.seen("OPTIONS", self.path)
        self.send(204)

    def do_GET(self):
        self.seen("GET", self.path)
        if self.path == C:
            return self.send(
                200,
                {
                    "specVersion": "1.0",
                    "entries": [
                        {
                            "identifier": "urn:air:localhost:mcp:synthetic-browser-card",
                            "type": DMT,
                            "url": O + D,
                        }
                    ],
                },
                CMT,
            )
        if self.path == D:
            return self.send(
                200,
                {
                    "$schema": "https://static.modelcontextprotocol.io/schemas/v1/server-card.schema.json",
                    **INFO,
                    "remotes": [
                        {
                            "type": "streamable-http",
                            "url": O + "/mcp",
                            "supportedProtocolVersions": [V, L],
                        }
                    ],
                },
                DMT,
            )
        return self.send(405 if self.path == "/mcp" else 404)

    def do_POST(self):
        try:
            n = int(self.headers.get("Content-Length", "0"))
            if not 0 < n <= 8192:
                return self.send(400)
            q = json.loads(self.rfile.read(n))
            p = q.get("params", {})
            i = q.get("id")
            m = q["method"]
        except Exception:
            return self.send(400)
        self.seen("POST", self.path, m)
        if self.path != "/mcp":
            return self.send(404)
        new = m == "server/discover" or self.headers.get("Mcp-Protocol-Version") == V
        cache = {"cacheScope": "public", "ttlMs": 0} if new else {}

        def result(r):
            return self.send(
                200,
                {
                    "jsonrpc": "2.0",
                    "id": i,
                    "result": {**({"resultType": "complete"} if new else {}), **r},
                },
            )

        if m == "initialize":
            return result(
                {
                    "serverInfo": INFO,
                    "protocolVersion": L,
                    "capabilities": {"tools": {}},
                }
            )
        if m == "server/discover":
            return result(
                {
                    "serverInfo": INFO,
                    "supportedVersions": [V, L],
                    "capabilities": {"tools": {}},
                    **cache,
                }
            )
        if m == "notifications/initialized":
            return self.send(202)
        if m == "tools/list":
            return result({"tools": [TOOL], **cache})
        if m == "tools/call" and p.get("name") == "card_control":
            return result(
                {
                    "content": [
                        {
                            "type": "text",
                            "text": "EXAMPLE_INSPECTOR_WEB_CARD_EXPLICIT_OK",
                        }
                    ],
                    "isError": False,
                }
            )
        if m == "ping":
            return result({})
        return self.send(
            200,
            {
                "jsonrpc": "2.0",
                "id": i,
                "error": {"code": -32601, "message": "Not an exact toy method"},
            },
        )


ThreadingHTTPServer(("127.0.0.1", 43853), Toy).serve_forever()
