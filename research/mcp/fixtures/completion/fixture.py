import json
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer

NS = "io.modelcontextprotocol/"
V = "2026-07-28"
L = "2025-11-25"
CAP = {
    "prompts": {"listChanged": False},
    "resources": {"listChanged": False, "subscribe": False},
    "completions": {},
}
INFO = {"name": "example-fixed-completion-observer", "version": "1.0.0"}
PROMPT = {
    "name": "completion_demo",
    "description": "Bounded synthetic Completion test",
    "arguments": [
        {"name": "audience", "description": "Synthetic audience", "required": True}
    ],
}
SECOND = {
    "name": "completion_second",
    "description": "Synthetic second page",
    "arguments": [],
}
URI = "core://example/fixed/colors/{color}"
TEMPLATE = {
    "name": "Toy color",
    "uriTemplate": URI,
    "mimeType": "text/plain",
    "description": "Bounded synthetic color test",
}


class Toy(BaseHTTPRequestHandler):
    protocol_version = "HTTP/1.1"

    def log_message(self, *arg):
        pass

    def do_GET(self):
        self.send_response(405)
        self.send_header("Content-Length", "0")
        self.end_headers()

    def out(self, code, obj=None):
        b = json.dumps(obj).encode() if obj is not None else b""
        self.send_response(code)
        self.send_header("Content-Type", "application/json")
        self.send_header("Content-Length", str(len(b)))
        self.end_headers()
        if b:
            self.wfile.write(b)

    def do_POST(self):
        if self.path != "/mcp":
            return self.out(404)
        try:
            n = int(self.headers.get("Content-Length", 0))
            if not 0 < n <= 8192:
                return self.out(400)
            q = json.loads(self.rfile.read(n))
            p = q.get("params", {})
            i = q.get("id")
            m = q["method"]
        except Exception:
            return self.out(400)
        new = self.headers.get("Mcp-Protocol-Version") == V or m == "server/discover"
        cache = {"cacheScope": "public", "ttlMs": 0} if new else {}

        def result(r):
            return self.out(
                200,
                {
                    "jsonrpc": "2.0",
                    "id": i,
                    "result": {**({"resultType": "complete"} if new else {}), **r},
                },
            )

        def error(c, s):
            return self.out(
                200, {"jsonrpc": "2.0", "id": i, "error": {"code": c, "message": s}}
            )

        cursor = p.get("cursor")
        ref = p.get("ref", {})
        arg = p.get("argument", {})
        if m == "initialize":
            return result(
                {"serverInfo": INFO, "protocolVersion": L, "capabilities": CAP}
            )
        if m == "server/discover":
            return result(
                {
                    "serverInfo": INFO,
                    "supportedVersions": [V, L],
                    "capabilities": CAP,
                    **cache,
                }
            )
        if m.startswith("notifications/"):
            return self.out(202)
        if m == "ping":
            return result({})
        if m == "tools/list":
            return result({"tools": [], **cache})
        if m == "resources/list":
            return result({"resources": [], **cache})
        if m == "resources/templates/list":
            return result({"resourceTemplates": [TEMPLATE], **cache})
        if m == "resources/read" and p.get("uri") == "core://example/fixed/colors/blue":
            return result(
                {
                    "contents": [
                        {
                            "uri": p["uri"],
                            "mimeType": "text/plain",
                            "text": "EXAMPLE_INSPECTOR_WEB_COLOR_BLUE",
                        }
                    ],
                    **cache,
                }
            )
        if m == "prompts/list":
            if cursor is None:
                return result(
                    {"prompts": [PROMPT], "nextCursor": "toy-page-2", **cache}
                )
            if cursor == "toy-page-2":
                return result({"prompts": [SECOND], **cache})
            return error(-32602, "Unknown toy cursor")
        if m == "prompts/get":
            if (
                p.get("name") == PROMPT["name"]
                and p.get("arguments", {}).get("audience") == "ci"
            ):
                return result(
                    {
                        "messages": [
                            {
                                "role": "user",
                                "content": {
                                    "type": "text",
                                    "text": "EXAMPLE_INSPECTOR_WEB_AUDIENCE_CI",
                                },
                            }
                        ],
                        **cache,
                    }
                )
            if p.get("name") == SECOND["name"]:
                return result(
                    {
                        "messages": [
                            {
                                "role": "user",
                                "content": {
                                    "type": "text",
                                    "text": "EXAMPLE_INSPECTOR_WEB_PROMPT_PAGE_2",
                                },
                            }
                        ],
                        **cache,
                    }
                )
            return error(-32602, "The toy requires ci")
        if m == "completion/complete":
            vals = []
            if (
                ref.get("type") == "ref/prompt"
                and ref.get("name") == PROMPT["name"]
                and arg.get("name") == "audience"
            ):
                vals = ["ci"] if "ci".startswith(arg.get("value", "")) else []
            elif (
                ref.get("type") in ("ref/resource", "ref/resourceTemplate")
                and ref.get("uri") == URI
                and arg.get("name") == "color"
            ):
                vals = ["blue"] if "blue".startswith(arg.get("value", "")) else []
            else:
                return error(-32602, "Use the exact toy prompt or template")
            return result(
                {
                    "completion": {
                        "values": vals,
                        "total": len(vals),
                        "hasMore": False,
                    },
                    **cache,
                }
            )
        return error(-32601, "Unknown toy method")


if __name__ == "__main__":
    with ThreadingHTTPServer(("127.0.0.1", 43843), Toy) as server:
        server.serve_forever()
