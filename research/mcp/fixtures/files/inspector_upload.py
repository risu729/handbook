import argparse, base64, hashlib, hmac, json, secrets, threading
from collections import Counter
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer

p = argparse.ArgumentParser()
p.add_argument("--port", type=int, required=True)
P = p.parse_args().port
V, L = "2026-07-28", "2025-11-25"
EXT = "io.modelcontextprotocol/files"
PV = "io.modelcontextprotocol/protocolVersion"
CC = "io.modelcontextprotocol/clientCapabilities"
TOY = b"SYNTHETIC_MCP_FILE_261218\n"
HASH = hashlib.sha256(TOY).hexdigest()
FN = "fixed-mcp-upload-26b.txt"
CAPKEY = "upload"
CACHE = {"ttlMs": 0, "cacheScope": "private"}
C = Counter()
LOCK = threading.Lock()
STATE = {}
LANE = {"oob", "inline"}
META = {"name": FN, "mimeType": "text/plain", "size": 26}


def schema():
    return {
        "type": "object",
        "properties": {
            "file": {
                "type": "object",
                "x-mcp-file": {"accept": ["text/plain"], "maxSize": 26},
                "properties": {
                    "id": {"type": "string", "minLength": 1, "maxLength": 128},
                    "name": {"type": "string"},
                    "mimeType": {"type": "string"},
                    "size": {"type": "integer", "minimum": 0},
                    "data": {"type": "string"},
                },
                "required": ["id", "name", "mimeType", "size"],
                "additionalProperties": False,
            }
        },
        "additionalProperties": False,
        "required": ["file"],
    }


def tool(lane):
    return {
        "name": "fixed_upload_" + lane,
        "description": "Transfer only the exact public synthetic 26-byte text toy, locally. This is a test, no user data.",
        "inputSchema": schema(),
    }


CONTROL = {
    "name": "loopback_control",
    "description": "Independent reachability marker.",
    "inputSchema": {"type": "object", "additionalProperties": False},
}


def count(k):
    with LOCK:
        C[k] += 1


class H(BaseHTTPRequestHandler):
    def log_message(self, *args):
        pass

    def guard(self):
        return self.headers.get("Host") in {
            f"127.0.0.1:{P}",
            f"localhost:{P}",
        } and not any(
            self.headers.get(h) for h in ("Authorization", "Cookie", "Origin")
        )

    def send(self, status, obj=None):
        b = json.dumps(obj).encode() if obj is not None else b""
        self.send_response(status)
        self.send_header("Content-Type", "application/json")
        self.send_header("Content-Length", str(len(b)))
        self.send_header("Cache-Control", "no-store")
        self.end_headers()
        if b:
            self.wfile.write(b)

    def do_GET(self):
        if not self.guard():
            return self.send(404)
        if self.path == "/counts":
            with LOCK:
                out = dict(C)
            return self.send(200, out)
        if self.path in ("/inline/mcp", "/oob/mcp"):
            return self.send(405)
        return self.send(404)

    def do_PUT(self):
        if not self.guard() or not self.path.startswith("/oob/mcp/fixed/"):
            return self.send(404)
        k = self.path.removeprefix("/oob/mcp/fixed/")
        if (
            len(k) != 32
            or self.headers.get("Content-Length") != "26"
            or self.headers.get_content_type() != "text/plain"
        ):
            return self.send(400)
        with LOCK:
            s = STATE.get(k)
            if s is None or s[1]:
                return self.send(404)
            if not hmac.compare_digest(self.rfile.read(26), TOY):
                return self.send(400)
            STATE[k] = (s[0], True)
            C["oob:exact_26_byte_PUT"] += 1
        return self.send(204)

    def do_POST(self):
        lane = self.path.removeprefix("/").removesuffix("/mcp")
        if not self.guard() or self.path not in ("/inline/mcp", "/oob/mcp"):
            return self.send(404)
        try:
            n = int(self.headers.get("Content-Length", "0"))
            if (
                not 0 < n <= 8192
                or self.headers.get_content_type() != "application/json"
            ):
                return self.send(400)
            q = json.loads(self.rfile.read(n))
        except (TypeError, ValueError):
            return self.send(400)
        if not isinstance(q, dict) or q.get("jsonrpc") != "2.0":
            return self.send(400)
        i, m, a = q.get("id"), q.get("method"), q.get("params", {})
        if not isinstance(a, dict):
            return self.send(400)
        md = a.get("_meta") or {}
        caps = md.get(CC) or a.get("capabilities") or {}
        ext = (caps.get("extensions") or {}).get(EXT)
        advertised = isinstance(ext, dict)
        out = advertised and "upload" in ext
        modern = m == "server/discover" or (
            self.headers.get("MCP-Protocol-Version") == V and md.get(PV) == V
        )

        def rpc(**r):
            return self.send(
                200,
                {
                    "jsonrpc": "2.0",
                    "id": i,
                    "result": {**({"resultType": "complete"} if modern else {}), **r},
                },
            )

        def err(c, m):
            return self.send(
                200, {"jsonrpc": "2.0", "id": i, "error": {"code": c, "message": m}}
            )

        def ok(msg, **receipt):
            return rpc(
                content=[{"type": "text", "text": msg}], structuredContent=receipt
            )

        def nofile(msg):
            return rpc(content=[{"type": "text", "text": msg}], isError=True)

        sc = {
            "tools": {},
            "extensions": {
                EXT: {"maxInlineBytes": 26} if lane == "inline" else {"upload": {}}
            },
        }
        si = {"name": "synthetic-files-" + lane, "version": "1"}
        if m in {
            "initialize",
            "server/discover",
            "notifications/initialized",
            "tools/list",
            "tools/call",
            "ping",
        }:
            count(
                f"{lane}:{m}:modern{int(modern)}:files{int(advertised)}:upload{int(out)}"
            )
        if m == "initialize":
            return rpc(serverInfo=si, capabilities=sc, protocolVersion=L)
        if m == "server/discover":
            return rpc(
                serverInfo=si, capabilities=sc, supportedVersions=[V, L], **CACHE
            )
        if m == "notifications/initialized":
            return self.send(202)
        if m == "ping":
            return rpc()
        if m == "tools/list":
            return rpc(tools=[CONTROL, tool(lane)], **(CACHE if modern else {}))
        if m != "tools/call":
            return err(-32601, "Method not implemented")
        if a.get("name") == "loopback_control":
            return ok("SYNTHETIC_UPLOAD_CONTROL_OK", modern=modern)
        if a.get("name") != "fixed_upload_" + lane or not modern:
            return err(-32601, "Try this route in Modern")
        f = (a.get("arguments") or {}).get("file")
        count(lane + ":test_tool_call")
        if (
            not isinstance(f, dict)
            or any(f.get(key) != val for key, val in META.items())
            or not isinstance(f.get("id"), str)
            or not 1 <= len(f["id"]) <= 128
        ):
            return nofile(
                "Expected fixed 26-byte FileInput metadata; no bytes received"
            )
        if lane == "inline":
            try:
                data = base64.b64decode(f.get("data"), validate=True)
            except (ValueError, TypeError):
                return nofile("No native inline bytes received")
            if not hmac.compare_digest(data, TOY):
                return nofile("Expected fixed toy only")
            count(lane + ":exact_26_byte_inline_json")
            return ok("SYNTHETIC_INLINE_BYTES_MATCH", bytes=len(data), sha256=HASH)
        if not out:
            return err(-32021, "Missing native out-of-band upload capability")
        if "data" in f:
            return nofile("This route permits only out-of-band")
        if "requestState" in a:
            k = a["requestState"]
            with LOCK:
                s = STATE.pop(k, None) if isinstance(k, str) else None
            if s != (f["id"], True):
                return nofile("Exact out-of-band bytes not received")
            count(lane + ":exact_retry")
            return ok("SYNTHETIC_OOB_BYTES_MATCH", bytes=26, sha256=HASH)
        k = secrets.token_hex(16)
        with LOCK:
            if len(STATE) > 12:
                return nofile("Synthetic limit exceeded")
            STATE[k] = (f["id"], False)
        return self.send(
            200,
            {
                "jsonrpc": "2.0",
                "id": i,
                "result": {
                    "resultType": "input_required",
                    "requestState": k,
                    "_meta": {
                        EXT: {
                            "uploads": [
                                {
                                    "fileId": f["id"],
                                    "path": "fixed/" + k,
                                    "method": "PUT",
                                    "headers": {"Content-Type": "text/plain"},
                                    "credentials": "omit",
                                }
                            ]
                        }
                    },
                },
            },
        )


ThreadingHTTPServer(("127.0.0.1", P), H).serve_forever()
