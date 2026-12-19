import base64, hashlib, json, os, pathlib, queue, subprocess, sys, threading, time, urllib.request
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer

from tempfile import TemporaryDirectory

sandbox = TemporaryDirectory()
HERE = pathlib.Path(sandbox.name)
FILE = "io.modelcontextprotocol/files"
FS = "io.modelcontextprotocol/resource-operations"
PVER = "io.modelcontextprotocol/protocolVersion"
CLI = "io.modelcontextprotocol/clientCapabilities"
MODERN = "2026-07-28"
TOY = b"SYNTHETIC_MCP_FILE_261218\n"
HASH = base64.urlsafe_b64encode(hashlib.sha256(TOY).digest()).decode().rstrip("=")
URI = "mem://synthetic-file-boundaries/toy"
LOG = []
TOOL = lambda name, schema: {
    "name": name,
    "description": "Read-only synthetic fixture, never usable with real data.",
    "inputSchema": schema,
}
EMPTY = {"type": "object", "properties": {}, "additionalProperties": False}
LIGHT = TOOL("file_control", EMPTY)
OUT = TOOL("file_download", EMPTY)
IN = TOOL(
    "file_upload",
    {
        "type": "object",
        "properties": {
            "file": {
                "type": "object",
                "x-mcp-file": {"accept": ["text/plain"], "maxSize": 26},
                "properties": {
                    "id": {"type": "string", "const": "toy"},
                    "mimeType": {"type": "string", "const": "text/plain"},
                    "size": {"type": "integer", "const": 26},
                },
                "required": ["id", "mimeType", "size"],
                "additionalProperties": False,
            }
        },
        "required": ["file"],
        "additionalProperties": False,
    },
)
CAPS = {
    "tools": {},
    "resources": {},
    "extensions": {FILE: {"download": {"maxBytes": 26}, "upload": {}}, FS: {}},
}
FOUND = {"serverInfo": {"name": "native-file-control", "version": "1.0.0"}}
CACHE = {"ttlMs": 0, "cacheScope": "private"}
DL = {
    "path": "fixed",
    "credentials": "omit",
    "name": "mcp-file-probe.txt",
    "mimeType": "text/plain",
    "size": len(TOY),
    "digest": {"algorithm": "sha-256", "value": HASH},
}


class Handler(BaseHTTPRequestHandler):
    def log_message(self, *a):
        pass

    def send(self, status, data=None, mime="application/json"):
        b = (
            data
            if isinstance(data, bytes)
            else json.dumps(data).encode()
            if data is not None
            else b""
        )
        self.send_response(status)
        self.send_header("Content-Type", mime)
        self.send_header("Content-Length", str(len(b)))
        self.send_header("Cache-Control", "no-store")
        self.end_headers()
        if b:
            self.wfile.write(b)

    def do_GET(self):
        LOG.append(
            {
                "method": "GET",
                "target": "fixed" if self.path == "/mcp/fixed" else "other",
            }
        )
        if self.path == "/mcp/fixed":
            self.send(200, TOY, "text/plain")
        else:
            self.send(405)

    def do_POST(self):
        if self.path != "/mcp":
            return self.send(404)
        if not (0 < int(self.headers.get("content-length", "0")) < 16000):
            return self.send(400)
        q = json.loads(self.rfile.read(int(self.headers["content-length"])))
        id, m, p = q.get("id"), q.get("method"), q.get("params") or {}
        md = p.get("_meta") or {}
        seen = (md.get(CLI) or p.get("capabilities") or {}).get("extensions", {})
        v = self.headers.get("MCP-Protocol-Version") or p.get("protocolVersion")
        new = md.get(PVER) == MODERN and v == MODERN
        t = p.get("name") if m == "tools/call" else None
        LOG.append(
            {
                "method": m,
                "tool": t,
                "wire": v,
                "file": FILE in seen,
                "fs": FS in seen,
                "apps": "io.modelcontextprotocol/ui" in seen,
            }
        )

        def ok(**x):
            self.send(
                200,
                {
                    "jsonrpc": "2.0",
                    "id": id,
                    "result": {**({"resultType": "complete"} if new else {}), **x},
                },
            )

        def error(code, message, data=None):
            self.send(
                200,
                {
                    "jsonrpc": "2.0",
                    "id": id,
                    "error": {
                        "code": code,
                        "message": message,
                        **({"data": data} if data else {}),
                    },
                },
            )

        def lacking(ext, setting=None):
            error(
                -32021,
                "Missing required client capability",
                {
                    "requiredCapabilities": {
                        "extensions": {ext: {setting: {}} if setting else {}}
                    }
                },
            )

        if m == "initialize":
            return ok(protocolVersion="2025-11-25", capabilities=CAPS, **FOUND)
        if m == "notifications/initialized":
            return self.send(202)
        if m == "server/discover":
            return ok(
                supportedVersions=[MODERN, "2025-11-25"],
                capabilities=CAPS,
                **FOUND,
                **CACHE,
            )
        if m == "tools/list":
            return ok(
                tools=[LIGHT, OUT]
                + ([IN] if new and "upload" in seen.get(FILE, {}) else []),
                **(CACHE if new else {}),
            )
        if m == "resources/list":
            return ok(
                resources=[
                    {
                        "uri": URI,
                        "name": "Fixed synthetic bytes",
                        "mimeType": "text/plain",
                    }
                ],
                **(CACHE if new else {}),
            )
        if m == "resources/templates/list":
            return ok(resourceTemplates=[], **(CACHE if new else {}))
        if m == "resources/read" and p.get("uri") == URI:
            return ok(
                contents=[{"uri": URI, "mimeType": "text/plain", "text": TOY.decode()}],
                **(CACHE if new else {}),
            )
        if m == "tools/call" and t == "file_control":
            return ok(
                content=[{"type": "text", "text": "NATIVE_FILE_CONTROL_OK"}],
                structuredContent={"wire": v, "file": FILE in seen, "fs": FS in seen},
            )
        if m == "tools/call" and t == "file_download":
            if not new or "download" not in seen.get(FILE, {}):
                return lacking(FILE, "download")
            return ok(
                content=[{"type": "text", "text": "SYNTHETIC_DOWNLOAD_OFFER"}],
                _meta={FILE: {"downloads": [DL]}},
            )
        if m == "tools/call" and t == "file_upload":
            if not new or "upload" not in seen.get(FILE, {}):
                return lacking(FILE, "upload")
            return error(
                -32602, "Only the separate byte-transfer fixture performs uploads"
            )
        if m == "resources/stat" and p.get("uri") == URI:
            if not new or FS not in seen:
                return lacking(FS)
            return ok(uri=URI, kind="file", size=len(TOY), revision="toy", **CACHE)
        return error(-32601, "Method not found")


server = ThreadingHTTPServer(("127.0.0.1", 0), Handler)
threading.Thread(target=server.serve_forever, daemon=True).start()
url = f"http://127.0.0.1:{server.server_port}/mcp"
home = HERE / "home"
home.mkdir(mode=0o700)
cwd = HERE / "empty"
cwd.mkdir(mode=0o700)
(home / "config.toml").write_text(
    "[analytics]\nenabled=false\n[mcp_servers.files_synthetic]\nurl="
    + json.dumps(url)
    + "\n"
)
env = {"PATH": os.environ["PATH"], "HOME": str(home), "CODEX_HOME": str(home)}
assert "0.178.0" in subprocess.check_output(
    [sys.argv[1], "--version"], text=True, env=env
)
proc = subprocess.Popen(
    [sys.argv[1], "app-server", "--stdio"],
    stdin=subprocess.PIPE,
    stdout=subprocess.PIPE,
    stderr=subprocess.DEVNULL,
    cwd=cwd,
    env=env,
    text=True,
    bufsize=1,
)
items = queue.Queue()


def drain():
    for line in proc.stdout:
        try:
            items.put(json.loads(line))
        except ValueError:
            pass


threading.Thread(target=drain, daemon=True).start()
i = 0


def tx(method, params=None, expect=True):
    global i
    i += 1
    item = {"jsonrpc": "2.0", "method": method, "params": params or {}}
    if expect:
        item["id"] = i
    proc.stdin.write(json.dumps(item) + "\n")
    proc.stdin.flush()
    if not expect:
        return
    until = time.monotonic() + 10
    while time.monotonic() < until:
        try:
            y = items.get(timeout=max(0.01, until - time.monotonic()))
        except queue.Empty:
            break
        if y.get("id") == i:
            return y
    raise RuntimeError("Native method timed out " + method)


def info(key, result):
    obj = result.get("result") or {}
    err = result.get("error") or {}
    print(
        key,
        json.dumps(
            {
                "errorCode": err.get("code"),
                "required": (err.get("data") or {}).get("requiredCapabilities"),
                "content": obj.get("content"),
                "flags": obj.get("structuredContent"),
            },
            sort_keys=True,
        ),
    )


try:
    assert "result" in tx(
        "initialize",
        {
            "clientInfo": {"name": "example_native_files_test", "version": "1.0.0"},
            "capabilities": {"experimentalApi": True},
        },
    )
    tx("initialized", expect=False)
    tid = tx(
        "thread/start", {"cwd": str(cwd), "ephemeral": True, "sandbox": "read-only"}
    )["result"]["thread"]["id"]
    r = tx(
        "mcpServerStatus/list",
        {"threadId": tid, "serverName": "files_synthetic", "detail": "full"},
    )
    items0 = r["result"]["data"]
    print(
        "nativeCatalog",
        json.dumps(
            [
                {
                    "status": a.get("runtimeStatus"),
                    "tools": list(a.get("tools", {})),
                    "serverCapabilities": a.get("serverCapabilities"),
                    "resources": [i.get("uri") for i in a.get("resources", [])],
                }
                for a in items0
            ],
            sort_keys=True,
        ),
    )
    p = {"server": "files_synthetic", "threadId": tid}
    info(
        "nativeControl",
        tx("mcpServer/tool/call", {**p, "tool": "file_control", "arguments": {}}),
    )
    info(
        "nativeDownload",
        tx("mcpServer/tool/call", {**p, "tool": "file_download", "arguments": {}}),
    )
    info(
        "nativeUploadShapeOnly",
        tx(
            "mcpServer/tool/call",
            {
                **p,
                "tool": "file_upload",
                "arguments": {
                    "file": {"id": "toy", "mimeType": "text/plain", "size": 26}
                },
            },
        ),
    )
    r = tx("mcpServer/resource/read", {**p, "uri": URI})
    print(
        "ordinaryResourceRead",
        any(
            x.get("text") == TOY.decode()
            for x in r.get("result", {}).get("contents", [])
        ),
    )
    info("nativeResourceStatAPI", tx("mcpServer/resource/stat", {**p, "uri": URI}))
    print("nativeWire", json.dumps(LOG, sort_keys=True))
finally:
    proc.terminate()
    proc.wait(timeout=5)


def direct(method, params, name=None):
    headers = {
        "Content-Type": "application/json",
        "Accept": "application/json,text/event-stream",
        "MCP-Protocol-Version": MODERN,
        "MCP-Method": method,
    }
    if name:
        headers["MCP-Name"] = name
    params = {
        **params,
        "_meta": {
            PVER: MODERN,
            CLI: {"extensions": {FILE: {"download": {}, "upload": {}}, FS: {}}},
        },
    }
    req = urllib.request.Request(
        url,
        json.dumps(
            {"jsonrpc": "2.0", "id": 1, "method": method, "params": params}
        ).encode(),
        headers,
    )
    with urllib.request.urlopen(req, timeout=3) as response:
        return json.load(response)["result"]


d = direct("tools/call", {"name": "file_download", "arguments": {}}, "file_download")[
    "_meta"
][FILE]["downloads"][0]
with urllib.request.urlopen(url + "/" + d["path"], timeout=3) as r:
    b = r.read()
    assert b == TOY and hashlib.sha256(b).digest() == hashlib.sha256(TOY).digest()
print(
    "separateRawControl",
    json.dumps(
        {
            "native": False,
            "downloadBytes": len(b),
            "digestMatched": True,
            "fileStatSize": direct("resources/stat", {"uri": URI}, URI)["size"],
        }
    ),
)
server.shutdown()
