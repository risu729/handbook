import argparse
import json
import threading
import time
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from uuid import UUID

NS = "io.modelcontextprotocol/"
NEW = "2026-07-28"
OLD = "2025-11-25"
URI = "core://mcp-local/toy"
INFO = {"name": "synthetic-core-local-observer", "version": "1.0.0"}
CAP = {
    "resources": {"subscribe": True, "listChanged": True},
    "tools": {"listChanged": True},
}
WAIT_TOOL = {
    "name": "local_wait",
    "description": "Bounded in-memory synthetic progress",
    "inputSchema": {
        "type": "object",
        "properties": {"run": {"type": "string"}},
        "required": ["run"],
    },
    "annotations": {"readOnlyHint": True},
}
TOOLS = [
    {
        "name": "local_revise",
        "description": "Advance a toy loopback resource revision once",
        "inputSchema": {
            "type": "object",
            "properties": {},
            "additionalProperties": False,
        },
    },
    {
        "name": "local_control",
        "description": "Return synthetic control marker",
        "inputSchema": {
            "type": "object",
            "properties": {},
            "additionalProperties": False,
        },
    },
    WAIT_TOOL,
    {
        "name": "local_status",
        "description": "Read synthetic operation status by trial UUID",
        "inputSchema": WAIT_TOOL["inputSchema"],
        "annotations": {"readOnlyHint": True},
    },
]
LOCK = threading.Condition()
LOG_LOCK = threading.Lock()
RUNS = {}
ID_TO_RUN = {}
REVISION = 0


def log(event, **data):
    with LOG_LOCK:
        print(json.dumps({"event": event, **data}, separators=(",", ":")), flush=True)


def env(ident, result, modern):
    return {
        "jsonrpc": "2.0",
        "id": ident,
        "result": {**({"resultType": "complete"} if modern else {}), **result},
    }


def note(method, params):
    return {"jsonrpc": "2.0", "method": method, "params": params}


def data(result, modern):
    return {
        "content": [
            {"type": "text", "text": json.dumps(result, separators=(",", ":"))}
        ],
        "structuredContent": result,
        "isError": False,
    }


class Toy(BaseHTTPRequestHandler):
    protocol_version = "HTTP/1.1"

    def log_message(self, *args):
        pass

    def do_GET(self):
        self.send_response(405)
        self.send_header("Content-Length", "0")
        self.end_headers()

    def emit(self, status, obj=None):
        body = (
            json.dumps(obj, separators=(",", ":")).encode() if obj is not None else b""
        )
        self.send_response(status)
        self.send_header("Content-Type", "application/json")
        self.send_header("Content-Length", str(len(body)))
        self.end_headers()
        if body:
            self.wfile.write(body)

    def error(self, ident, code, message, status=400):
        self.emit(
            status,
            {
                "jsonrpc": "2.0",
                "id": ident,
                "error": {"code": code, "message": message},
            },
        )

    def stream(self):
        self.send_response(200)
        self.send_header("Content-Type", "text/event-stream")
        self.send_header("Cache-Control", "no-store")
        self.send_header("Connection", "close")
        self.end_headers()
        self.close_connection = True

    def event(self, obj):
        self.wfile.write(
            ("data: " + json.dumps(obj, separators=(",", ":")) + "\n\n").encode()
        )
        self.wfile.flush()

    def do_POST(self):
        global REVISION
        if self.path != "/mcp":
            return self.error(None, -32601, "Only local synthetic MCP /mcp", 404)
        try:
            size = int(self.headers.get("Content-Length", "0"))
            if size <= 0 or size > 8192:
                raise ValueError()
            q = json.loads(self.rfile.read(size))
            method = q["method"]
            p = q.get("params", {})
            ident = q.get("id")
        except (ValueError, KeyError, TypeError):
            return self.error(None, -32700, "Expected bounded JSON")
        meta = p.get("_meta", {})
        wire = self.headers.get("Mcp-Protocol-Version")
        body = meta.get(NS + "protocolVersion")
        modern = wire == NEW or body == NEW or method == "server/discover"
        method_match = self.headers.get("Mcp-Method") == method
        name = p.get("name") or p.get("uri")
        name_match = self.headers.get("Mcp-Name") == name
        log(
            "request",
            method=method,
            wire=wire,
            body=body,
            method_match=method_match,
            name_match=name_match,
            progress_token="progressToken" in meta,
            filter=list(p.get("notifications", {})),
            resource_exact=URI
            in p.get("notifications", {}).get("resourceSubscriptions", []),
        )
        if modern and (wire != NEW or body != NEW or not method_match):
            return self.error(ident, -32020, "Synthetic metadata mismatch")
        if modern and method in ("tools/call", "resources/read") and not name_match:
            return self.error(ident, -32020, "Synthetic routing-name mismatch")
        answer = lambda r: self.emit(
            200,
            env(
                ident,
                {
                    **(
                        {"ttlMs": 0, "cacheScope": "public"}
                        if modern
                        and method in ("tools/list", "resources/list", "resources/read")
                        else {}
                    ),
                    **r,
                },
                modern,
            ),
        )
        if method == "server/discover":
            return answer(
                {
                    "serverInfo": INFO,
                    "supportedVersions": [NEW, OLD],
                    "capabilities": CAP,
                    "ttlMs": 0,
                    "cacheScope": "public",
                }
            )
        if method == "initialize":
            return answer(
                {"serverInfo": INFO, "protocolVersion": OLD, "capabilities": CAP}
            )
        if method == "notifications/initialized":
            return self.emit(202)
        if method == "notifications/cancelled" and not modern:
            with LOCK:
                key = ID_TO_RUN.get(p.get("requestId"))
                if key in RUNS:
                    RUNS[key].update(
                        phase="cancelled", signal="notifications/cancelled"
                    )
                    log("legacy_cancelled", ticks=RUNS[key]["ticks"])
            return self.emit(202)
        if method == "tools/list":
            return answer({"tools": TOOLS})
        if method == "resources/list":
            return answer(
                {
                    "resources": [
                        {"uri": URI, "name": "Toy revision", "mimeType": "text/plain"}
                    ]
                }
            )
        if method == "resources/read" and name == URI:
            with LOCK:
                n = REVISION
            return answer(
                {
                    "contents": [
                        {
                            "uri": URI,
                            "mimeType": "text/plain",
                            "text": f"TOY_REVISION_{n}",
                        }
                    ]
                }
            )
        if method == "subscriptions/listen" and modern:
            match = URI in p.get("notifications", {}).get("resourceSubscriptions", [])
            with LOCK:
                seen = REVISION
            tagged = {"_meta": {NS + "subscriptionId": ident}}
            try:
                self.stream()
                self.event(
                    note(
                        "notifications/subscriptions/acknowledged",
                        {
                            "notifications": {"resourceSubscriptions": [URI]}
                            if match
                            else {},
                            **tagged,
                        },
                    )
                )
                log("subscription_ack", matched=match, revision=seen)
                until = time.monotonic() + 10
                while time.monotonic() < until:
                    with LOCK:
                        LOCK.wait_for(lambda: REVISION != seen, 0.25)
                        n = REVISION
                    if match and n != seen:
                        self.event(
                            note(
                                "notifications/resources/updated",
                                {"uri": URI, **tagged},
                            )
                        )
                        log("revision_notification", revision=n)
                    seen = n
                self.event(env(ident, tagged, modern))
            except (OSError, ConnectionError):
                log("subscription_closed")
            return
        if method != "tools/call":
            return self.error(ident, -32601, "No such synthetic method", 404)
        args = p.get("arguments", {})
        if name == "local_control":
            return answer(data({"marker": "TOY_CORE_CONTROL", "value": 42}, modern))
        if name == "local_revise":
            with LOCK:
                REVISION += 1
                n = REVISION
                LOCK.notify_all()
            log("revision_committed", revision=n)
            return answer(data({"revision": n}, modern))
        if name not in ("local_wait", "local_status"):
            return self.error(ident, -32602, "Unknown synthetic tool")
        try:
            key = str(UUID(args.get("run")))
        except (ValueError, TypeError, AttributeError):
            return self.error(ident, -32602, "Need random synthetic UUID")
        with LOCK:
            if name == "local_status":
                return answer(data(RUNS.get(key, {"phase": "none"}).copy(), modern))
            if key in RUNS or len(RUNS) >= 8:
                return self.error(ident, -32602, "Bounded synthetic trial limit")
            run = {"phase": "running", "ticks": 0, "signal": None}
            RUNS[key] = run
            ID_TO_RUN[ident] = key
        token = meta.get("progressToken")
        try:
            self.stream()
            if token is not None:
                self.event(
                    note(
                        "notifications/progress",
                        {"progressToken": token, "progress": 0, "total": 12},
                    )
                )
                log("progress_frame", progress=0)
            for _ in range(12):
                time.sleep(0.35)
                with LOCK:
                    if run["phase"] != "running":
                        return
                    run["ticks"] += 1
                    tick = run["ticks"]
                if token is not None:
                    self.event(
                        note(
                            "notifications/progress",
                            {"progressToken": token, "progress": tick, "total": 12},
                        )
                    )
                    log("progress_frame", progress=tick)
            with LOCK:
                if run["phase"] != "running":
                    return
                run["phase"] = "finished"
                result = run.copy()
            self.event(env(ident, data(result, modern), modern))
            log("natural_finish", ticks=12)
        except (OSError, ConnectionError):
            if modern:
                with LOCK:
                    run.update(phase="cancelled", signal="peer_closed")
                    log("observed_close", ticks=run["ticks"])


if __name__ == "__main__":
    p = argparse.ArgumentParser()
    p.add_argument("port_file")
    a = p.parse_args()
    s = ThreadingHTTPServer(("127.0.0.1", 0), Toy)
    with open(a.port_file, "x", encoding="utf-8") as f:
        f.write(str(s.server_port))
    s.serve_forever()
