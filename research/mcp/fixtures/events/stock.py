import base64, datetime, hashlib, hmac, http.client, json, os, re, secrets, ssl, threading, time, urllib.parse
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer

VERSION = "2026-07-28"
NS = "io.modelcontextprotocol/"
NAME = "synthetic.webhook"
MARKER = "SYNTHETIC_STOCK_INSPECTOR_WEBHOOK_42"
PUBLISH = 13267
PROXY = 13268
INSPECTOR = 13269
CALLBACK_PATH = "/webhooks/events"
lock = threading.Lock()
state = {"sub": None, "payload": None}
counts = {}


def hit(key):
    with lock:
        counts[key] = counts.get(key, 0) + 1


def utc(after=0):
    return (
        datetime.datetime.fromtimestamp(time.time() + after, datetime.timezone.utc)
        .isoformat()
        .replace("+00:00", "Z")
    )


def callback_host():
    url = os.environ["SYNTHETIC_RECEIVER_URL"]
    p = urllib.parse.urlsplit(url)
    if (
        p.scheme != "https"
        or p.path != CALLBACK_PATH
        or p.query
        or p.fragment
        or not re.fullmatch(r"[a-z0-9-]+\.trycloudflare\.com", p.netloc)
    ):
        raise RuntimeError("invalid test receiver")
    return p.netloc


def send(payload, subscription, key, receipt, invalid=False):
    ts = str(int(time.time()))
    raw = json.dumps(payload, separators=(",", ":")).encode()
    sig = base64.b64encode(
        hmac.digest(key, (receipt + "." + ts + ".").encode() + raw, "sha256")
    ).decode()
    headers = {
        "content-type": "application/json",
        "webhook-id": receipt,
        "webhook-timestamp": ts,
        "webhook-signature": "v1," + ("eA==" if invalid else sig),
        "x-mcp-subscription-id": subscription,
    }
    conn = http.client.HTTPSConnection(
        callback_host(), timeout=9, context=ssl.create_default_context()
    )
    try:
        conn.request("POST", CALLBACK_PATH, raw, headers)
        res = conn.getresponse()
        return res.status, res.read(8192)
    finally:
        conn.close()


class Base(BaseHTTPRequestHandler):
    def log_message(self, *args):
        pass

    def out(self, status, obj=None, wire=False):
        self.send_response(status)
        self.send_header("Cache-Control", "no-store")
        if wire:
            self.send_header("Mcp-Protocol-Version", VERSION)
        if obj is not None:
            self.send_header("Content-Type", "application/json")
        self.end_headers()
        if obj is not None:
            self.wfile.write(json.dumps(obj, separators=(",", ":")).encode())

    def body(self):
        n = int(self.headers.get("content-length", "0"))
        if not 0 < n <= 8192:
            raise ValueError("size")
        return self.rfile.read(n)


class Proxy(Base):
    def do_GET(self):
        self.out(404)

    def do_POST(self):
        if self.path != CALLBACK_PATH:
            return self.out(404)
        try:
            data = self.body()
            c = http.client.HTTPConnection("127.0.0.1", INSPECTOR, timeout=8)
            headers = {
                k: v
                for k in (
                    "Content-Type",
                    "Webhook-Id",
                    "Webhook-Timestamp",
                    "Webhook-Signature",
                    "X-MCP-Subscription-Id",
                )
                if (v := self.headers.get(k))
            }
            c.request("POST", CALLBACK_PATH, data, headers)
            r = c.getresponse()
            raw = r.read(8192)
            self.send_response(r.status)
            self.send_header("Cache-Control", "no-store")
            if raw:
                self.send_header("Content-Type", "application/json")
            self.end_headers()
            if raw:
                self.wfile.write(raw)
            c.close()
        except Exception:
            self.out(502)


class Publisher(Base):
    def do_GET(self):
        if self.path == "/status":
            with lock:
                self.out(200, {"counts": dict(counts), "active": bool(state["sub"])})
        else:
            self.out(404)

    def do_POST(self):
        if self.path in ("/emit", "/replay", "/bad-signature"):
            with lock:
                sub = state["sub"]
                if not sub or sub[2] < time.time():
                    return self.out(409, {"active": False})
                if state["payload"] is None:
                    state["payload"] = {
                        "eventId": "evt_only_42",
                        "name": NAME,
                        "timestamp": utc(),
                        "data": {"marker": MARKER},
                        "cursor": None,
                    }
                payload = state["payload"]
            try:
                status, _ = send(
                    payload,
                    sub[0],
                    sub[1],
                    payload["eventId"],
                    self.path == "/bad-signature",
                )
                if self.path in ("/emit", "/replay"):
                    hit("signed_delivery_http_" + str(status))
                else:
                    hit("bad_signature_http_" + str(status))
                return self.out(200, {"receiver_http": status})
            except Exception:
                hit("delivery_transport_error")
                return self.out(502, {"transport_error": True})
        if self.path != "/mcp":
            return self.out(404)
        try:
            q = json.loads(self.body())
        except Exception:
            return self.out(400)
        m = q.get("method")
        i = q.get("id")
        p = q.get("params") or {}
        if not isinstance(p, dict):
            return self.out(400)
        if i is None:
            return self.out(202)

        def ok(x):
            self.out(
                200,
                {"jsonrpc": "2.0", "id": i, "result": {"resultType": "complete", **x}},
                True,
            )

        def err(c, t, d=None):
            self.out(
                200,
                {
                    "jsonrpc": "2.0",
                    "id": i,
                    "error": {"code": c, "message": t, **({"data": d} if d else {})},
                },
                True,
            )

        if m == "server/discover":
            hit("discover")
            return ok(
                {
                    "supportedVersions": [VERSION],
                    "capabilities": {
                        "tools": {"listChanged": False},
                        "extensions": {NS + "events": {"listChanged": False}},
                    },
                    "_meta": {
                        NS + "serverInfo": {
                            "name": "stock-inspector-webhook-toy",
                            "version": "1.0.0",
                        }
                    },
                }
            )
        if m == "tools/list":
            hit("tools_list")
            return ok(
                {
                    "tools": [
                        {
                            "name": "toy_read_marker",
                            "description": "Return one synthetic marker",
                            "inputSchema": {
                                "type": "object",
                                "properties": {},
                                "additionalProperties": False,
                            },
                        }
                    ]
                }
            )
        if m == "tools/call" and p.get("name") == "toy_read_marker":
            hit("control")
            return ok(
                {"content": [{"type": "text", "text": "SYNTHETIC_WEBHOOK_CONTROL_OK"}]}
            )
        if m == "events/list":
            hit("events_list")
            return ok(
                {
                    "events": [
                        {
                            "name": NAME,
                            "description": "One fixed synthetic occurrence; no real data.",
                            "delivery": ["webhook"],
                            "inputSchema": {
                                "type": "object",
                                "properties": {},
                                "additionalProperties": False,
                            },
                            "payloadSchema": {
                                "type": "object",
                                "properties": {
                                    "marker": {"type": "string", "const": MARKER}
                                },
                                "required": ["marker"],
                                "additionalProperties": False,
                            },
                        }
                    ]
                }
            )
        if m not in ("events/subscribe", "events/unsubscribe"):
            return err(-32601, "Not offered")
        if (
            p.get("name") != NAME
            or self.headers.get("Mcp-Name") != NAME
            or p.get("arguments") != {}
        ):
            return err(-32602, "Only the fixed synthetic subscription is permitted")
        d = p.get("delivery") or {}
        try:
            host = callback_host()
            if d.get("url") != "https://" + host + CALLBACK_PATH or (
                m == "events/subscribe" and d.get("mode") != "webhook"
            ):
                raise ValueError()
        except Exception:
            return err(
                -32602, "Only the exact configured synthetic receiver is permitted"
            )
        if m == "events/unsubscribe":
            hit("unsubscribe")
            with lock:
                state["sub"] = None
            return ok({})
        hit("subscribe")
        try:
            secret = d.get("secret", "")
            if not secret.startswith("whsec_"):
                raise ValueError()
            key = base64.b64decode(secret[6:], validate=True)
            if not 24 <= len(key) <= 64:
                raise ValueError()
        except Exception:
            return err(-32602, "Invalid signing key")
        subid = "sub_synth_" + hashlib.sha256((host + NAME).encode()).hexdigest()[:18]
        challenge = secrets.token_urlsafe(24)
        try:
            status, data = send(
                {"type": "verification", "challenge": challenge},
                subid,
                key,
                "verify_" + secrets.token_hex(8),
            )
            hit("challenge_http_" + str(status))
            if not 200 <= status < 300 or not hmac.compare_digest(
                json.loads(data).get("challenge", ""), challenge
            ):
                return err(
                    -32027,
                    "Receiver did not echo signed challenge",
                    {"reason": "challenge-failed"},
                )
        except Exception:
            hit("challenge_transport_or_echo_error")
            return err(
                -32027,
                "Synthetic callback verification failed",
                {"reason": "challenge-failed"},
            )
        seconds = 240
        with lock:
            state["sub"] = (subid, key, time.time() + seconds)
        return ok(
            {
                "id": subid,
                "refreshBefore": utc(seconds),
                "cursor": None,
                "truncated": False,
            }
        )


p = ThreadingHTTPServer(("127.0.0.1", PROXY), Proxy)
threading.Thread(target=p.serve_forever, daemon=True).start()
ThreadingHTTPServer(("127.0.0.1", PUBLISH), Publisher).serve_forever()
