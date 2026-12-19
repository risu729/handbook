import argparse, base64, hashlib, json
from collections import Counter
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer

p = argparse.ArgumentParser()
p.add_argument("--port", type=int, default=39871)
cfg = p.parse_args()
FILE = "io.modelcontextprotocol/files"
FS = "io.modelcontextprotocol/resource-operations"
PVER = "io.modelcontextprotocol/protocolVersion"
CLI = "io.modelcontextprotocol/clientCapabilities"
V, L = "2026-07-28", "2025-11-25"
TOY = b"SYNTHETIC_MCP_FILE_261218\n"
URI = "mem://synthetic-file-boundaries/toy"
SHA = base64.urlsafe_b64encode(hashlib.sha256(TOY).digest()).decode().rstrip("=")
CACHE = {"ttlMs": 0, "cacheScope": "private"}
COUNT = Counter()
TOOL = lambda n, desc: {
    "name": n,
    "description": desc,
    "inputSchema": {"type": "object", "additionalProperties": False},
    "annotations": {
        "readOnlyHint": True,
        "openWorldHint": False,
        "idempotentHint": True,
        "destructiveHint": False,
    },
}
TOOLS = {
    "files": [
        TOOL("fixed_file_control", "Checks this fixed synthetic-only server."),
        TOOL(
            "fixed_file_download",
            "Offer only the fixed 26-byte synthetic file through the experimental Files download extension.",
        ),
    ],
    "fs": [
        TOOL(
            "fixed_fs_control",
            "Checks this fixed synthetic-only resource server. This ordinary tool does not implement native filesystem operations.",
        )
    ],
}
GET_TARGET = {
    "path": "fixed",
    "credentials": "omit",
    "name": "mcp-native-local-fixed-261218.txt",
    "mimeType": "text/plain",
    "size": len(TOY),
    "digest": {"algorithm": "sha-256", "value": SHA},
}
LABELS = set(
    [
        "initialize",
        "notifications/initialized",
        "server/discover",
        "tools/list",
        "tools/call",
        "resources/list",
        "resources/read",
        "resources/templates/list",
        "resources/stat",
        "resources/directory/read",
        "ping",
    ]
)


class H(BaseHTTPRequestHandler):
    server_version = "FixedSyntheticFixture"

    def log_message(self, *a):
        pass

    def guarded(self):
        return (
            self.headers.get("Host")
            in {f"127.0.0.1:{cfg.port}", f"localhost:{cfg.port}"}
            and not self.headers.get("Authorization")
            and not self.headers.get("Cookie")
            and not self.headers.get("Origin")
        )

    def send(self, status, data=None, mime="application/json"):
        data = (
            data
            if isinstance(data, bytes)
            else json.dumps(data).encode()
            if data is not None
            else b""
        )
        self.send_response(status)
        self.send_header("Content-Type", mime)
        self.send_header("Content-Length", str(len(data)))
        self.send_header("Cache-Control", "no-store")
        self.send_header("X-Content-Type-Options", "nosniff")
        self.end_headers()
        if data:
            self.wfile.write(data)

    def do_GET(self):
        if not self.guarded():
            return self.send(404)
        if self.path == "/counts":
            return self.send(200, dict(COUNT))
        if self.path == "/files/mcp/fixed":
            COUNT["files:fixed_GET"] += 1
            return self.send(200, TOY, "text/plain")
        if self.path in ("/files/mcp", "/fs/mcp"):
            return self.send(405)
        return self.send(404)

    def do_POST(self):
        lane = {"/files/mcp": "files", "/fs/mcp": "fs"}.get(self.path)
        if not lane or not self.guarded():
            return self.send(404)
        try:
            n = int(self.headers.get("Content-Length", "0"))
            if (
                not 0 < n <= 4096
                or self.headers.get_content_type() != "application/json"
            ):
                return self.send(400)
            q = json.loads(self.rfile.read(n))
        except (TypeError, ValueError):
            return self.send(400)
        if not isinstance(q, dict) or q.get("jsonrpc") != "2.0":
            return self.send(400)
        i, m, a = q.get("id"), q.get("method"), q.get("params", {})
        if m not in LABELS or not isinstance(a, dict):
            return self.send(400)
        md = a.get("_meta") or {}
        cm = md.get(CLI) or a.get("capabilities") or {}
        if not isinstance(cm, dict):
            return self.send(400)
        ext = cm.get("extensions") or {}
        if not isinstance(ext, dict):
            return self.send(400)
        v = self.headers.get("MCP-Protocol-Version") or a.get("protocolVersion")
        modern = m == "server/discover" or (v == V and md.get(PVER) == V)
        flags = f"f{int(FILE in ext)}s{int(FS in ext)}"
        t = a.get("name")
        suffix = (
            ":" + t
            if m == "tools/call"
            and t in {"fixed_file_control", "fixed_file_download", "fixed_fs_control"}
            else ""
        )
        COUNT[f"{lane}:{'modern' if modern else 'legacy'}:{m}:{flags}{suffix}"] += 1

        def ok(**fields):
            self.send(
                200,
                {
                    "jsonrpc": "2.0",
                    "id": i,
                    "result": {
                        **({"resultType": "complete"} if modern else {}),
                        **fields,
                    },
                },
            )

        def err(code, msg, data=None):
            self.send(
                200,
                {
                    "jsonrpc": "2.0",
                    "id": i,
                    "error": {
                        "code": code,
                        "message": msg,
                        **({"data": data} if data is not None else {}),
                    },
                },
            )

        cap = {
            "tools": {},
            "resources": {},
            "extensions": {FILE: {"download": {"maxBytes": 26}}}
            if lane == "files"
            else {FS: {"directoryRead": True}},
        }
        info = {"name": "fixed-loopback-" + lane, "version": "1.0.0"}
        cache = CACHE if modern else {}
        if m == "server/discover":
            return ok(
                serverInfo=info, capabilities=cap, supportedVersions=[V, L], **CACHE
            )
        if m == "initialize":
            return ok(serverInfo=info, capabilities=cap, protocolVersion=L)
        if m == "notifications/initialized":
            return self.send(202)
        if m == "ping":
            return ok()
        if m == "tools/list":
            return ok(tools=TOOLS[lane], **cache)
        if m == "resources/list":
            return ok(
                resources=[
                    {
                        "uri": URI,
                        "name": "Fixed synthetic bytes",
                        "mimeType": "text/plain",
                    }
                ],
                **cache,
            )
        if m == "resources/templates/list":
            return ok(resourceTemplates=[], **cache)
        if m == "resources/read" and a.get("uri") == URI:
            return ok(
                contents=[{"uri": URI, "mimeType": "text/plain", "text": TOY.decode()}],
                **cache,
            )
        if m == "resources/stat" and lane == "fs" and a.get("uri") == URI:
            if not modern:
                return err(-32601, "Requires 2026-07-28")
            return ok(
                uri=URI, kind="file", type="file", size=26, revision="toy-r1", **CACHE
            )
        if (
            m == "resources/directory/read"
            and lane == "fs"
            and a.get("uri") == "mem://synthetic-file-boundaries/"
        ):
            if not modern:
                return err(-32601, "Requires 2026-07-28")
            return ok(
                entries=[{"uri": URI, "name": "toy", "kind": "file", "type": "file"}],
                **CACHE,
            )
        if m == "tools/call" and a.get("arguments", {}) == {}:
            if t == ("fixed_file_control" if lane == "files" else "fixed_fs_control"):
                return ok(
                    content=[{"type": "text", "text": "SYNTHETIC_LOOPBACK_CONTROL_OK"}],
                    structuredContent={
                        "modern": modern,
                        "file": FILE in ext,
                        "fs": FS in ext,
                    },
                )
            if t == "fixed_file_download" and lane == "files":
                if (
                    not modern
                    or not isinstance(ext.get(FILE), dict)
                    or "download" not in ext[FILE]
                ):
                    return err(
                        -32021,
                        "Missing native download capability",
                        {
                            "requiredCapabilities": {
                                "extensions": {FILE: {"download": {}}}
                            }
                        },
                    )
                return ok(
                    content=[{"type": "text", "text": "SYNTHETIC_DOWNLOAD_OFFER"}],
                    _meta={FILE: {"downloads": [GET_TARGET]}},
                )
        return err(-32601, "Unimplemented or no matching fixed request")


ThreadingHTTPServer(("127.0.0.1", cfg.port), H).serve_forever()
