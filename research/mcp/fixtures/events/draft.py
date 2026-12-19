import base64, datetime, hashlib, hmac, http.client, ipaddress, json, re, secrets, socket, ssl, threading, time, urllib.parse
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
import os

V = "2026-07-28"
OLD = ("2025-11-25", "2025-06-18", "2025-03-26")
NS = "io.modelcontextprotocol/"
EVENT = "synthetic.notice"
MARK = "SYNTHETIC_DRAFT_ONLY_WORK_42"
DOC = "example-owned-toy"
APP_PORT = 13372
ADMIN_PORT = 13373
KEY = os.environ["SYNTHETIC_EVENT_KEY"]
assert len(KEY) >= 45
INFO = {"name": "temporary-draft-only-events", "version": "1.0.0"}
LOCK = threading.RLock()
C = {}
S = {}
ARG = {
    "type": "object",
    "properties": {"document_id": {"type": "string", "const": DOC}},
    "required": ["document_id"],
    "additionalProperties": False,
}
PAY = {
    "type": "object",
    "properties": {"marker": {"type": "string", "const": MARK}},
    "required": ["marker"],
    "additionalProperties": False,
}
EMPTY = {"type": "object", "properties": {}, "additionalProperties": False}
EVENT_DEF = {
    "name": EVENT,
    "description": "A fixed no-op synthetic Work compatibility event.",
    "delivery": ["webhook"],
    "inputSchema": ARG,
    "payloadSchema": PAY,
}


def hit(k):
    with LOCK:
        C[k] = C.get(k, 0) + 1


def utc(sec=0):
    return (
        datetime.datetime.fromtimestamp(time.time() + sec, datetime.timezone.utc)
        .isoformat()
        .replace("+00:00", "Z")
    )


def safe_url(raw):
    if not isinstance(raw, str) or len(raw) > 2048:
        raise ValueError()
    p = urllib.parse.urlsplit(raw)
    host = p.hostname or ""
    if (
        p.scheme != "https"
        or p.port not in (None, 443)
        or p.username
        or p.password
        or p.fragment
        or not p.path.startswith("/")
    ):
        raise ValueError()
    if p.netloc not in (host, host + ":443"):
        raise ValueError()
    if host != os.environ.get("SYNTHETIC_CALLBACK_HOST") or host.split(".")[
        -2:
    ] not in (["chatgpt", "com"], ["openai", "com"]):
        raise ValueError()
    ips = sorted(
        {x[4][0] for x in socket.getaddrinfo(host, 443, type=socket.SOCK_STREAM)}
    )
    if not ips or any(not ipaddress.ip_address(x).is_global for x in ips):
        raise ValueError()
    return host, ips, p.path + ("?" + p.query if p.query else "")


class PinnedHTTPS(http.client.HTTPSConnection):
    def __init__(self, host, ip):
        super().__init__(host, 443, timeout=8, context=ssl.create_default_context())
        self.ip = ip

    def connect(self):
        raw = socket.create_connection((self.ip, 443), self.timeout)
        try:
            self.sock = self._context.wrap_socket(raw, server_hostname=self.host)
        except:
            raw.close()
            raise


def send(callback, secret, sid, payload, receipt):
    host, ips, path = safe_url(callback)
    data = json.dumps(payload, separators=(",", ":")).encode()
    stamp = str(int(time.time()))
    signature = base64.b64encode(
        hmac.digest(secret, (receipt + "." + stamp + ".").encode() + data, "sha256")
    ).decode()
    conn = PinnedHTTPS(host, ips[0])
    try:
        conn.request(
            "POST",
            path,
            data,
            {
                "Content-Type": "application/json",
                "webhook-id": receipt,
                "webhook-timestamp": stamp,
                "webhook-signature": "v1," + signature,
                "X-MCP-Subscription-Id": sid,
            },
        )
        r = conn.getresponse()
        return r.status, r.read(8192)
    finally:
        conn.close()


class Base(BaseHTTPRequestHandler):
    def log_message(self, *args):
        pass

    def out(self, status, data=None, headers=None):
        self.send_response(status)
        self.send_header("Cache-Control", "no-store")
        for k, v in (headers or {}).items():
            self.send_header(k, v)
        if data is not None:
            self.send_header("Content-Type", "application/json")
        self.end_headers()
        if data is not None:
            self.wfile.write(json.dumps(data, separators=(",", ":")).encode())

    def do_GET(self):
        self.out(404)

    def do_HEAD(self):
        self.out(404)


class App(Base):
    def do_POST(self):
        if self.path != "/mcp":
            return self.out(404)
        if not hmac.compare_digest(
            self.headers.get("Authorization", ""), "Bearer " + KEY
        ):
            hit("denied_auth")
            return self.out(401, None, {"WWW-Authenticate": "Bearer"})
        try:
            n = int(self.headers.get("Content-Length", 0))
            assert 0 < n <= 32768
            req = json.loads(self.rfile.read(n))
            assert isinstance(req, dict)
            method = req.get("method")
            p = req.get("params") or {}
            rid = req.get("id")
            assert isinstance(p, dict)
        except Exception:
            return self.out(400)
        if not rid and rid != 0:
            return self.out(202)
        meta = p.get("_meta", {})
        requested = self.headers.get("Mcp-Protocol-Version") or (
            meta.get(NS + "protocolVersion") if isinstance(meta, dict) else None
        )
        modern = requested not in OLD and method != "initialize"

        def reply(data):
            self.out(
                200,
                {
                    "jsonrpc": "2.0",
                    "id": rid,
                    "result": ({"resultType": "complete", **data} if modern else data),
                },
                {
                    "Mcp-Protocol-Version": V
                    if modern
                    else (requested if requested in OLD else OLD[0])
                },
            )

        def err(code, text, reason=None):
            self.out(
                200,
                {
                    "jsonrpc": "2.0",
                    "id": rid,
                    "error": {
                        "code": code,
                        "message": text,
                        **({"data": {"reason": reason}} if reason else {}),
                    },
                },
            )

        if method == "initialize":
            hit("initialize_legacy")
            pv = p.get("protocolVersion")
            return reply(
                {
                    "protocolVersion": pv if pv in OLD else OLD[0],
                    "capabilities": {"tools": {}, "events": {}},
                    "serverInfo": INFO,
                }
            )
        if method == "server/discover":
            hit("discover_modern")
            modern = True
            return reply(
                {
                    "supportedVersions": [V],
                    "capabilities": {"tools": {}, "events": {}},
                    "_meta": {NS + "serverInfo": INFO},
                }
            )
        if method == "tools/list":
            hit("tools_list")
            return reply(
                {
                    "tools": [
                        {
                            "name": "read_marker",
                            "description": "One fixed test value only.",
                            "inputSchema": EMPTY,
                        }
                    ]
                }
            )
        if method == "tools/call" and p.get("name") == "read_marker":
            hit("tool_control")
            return reply(
                {
                    "content": [
                        {"type": "text", "text": "SYNTHETIC_DRAFT_CONNECTIVITY_OK"}
                    ]
                }
            )
        if method == "prompts/list":
            return reply({"prompts": []})
        if method == "resources/list":
            return reply({"resources": []})
        if method == "events/list":
            hit("events_list")
            return reply({"events": [EVENT_DEF]})
        if method not in ("events/subscribe", "events/unsubscribe"):
            return err(-32601, "Method not offered")
        hit("subscribe_rpc" if method == "events/subscribe" else "unsubscribe_rpc")
        if p.get("name") != EVENT or p.get("arguments") != {"document_id": DOC}:
            return err(-32602, "Only the fixed typed fixture is offered")
        delivery = p.get("delivery")
        if not isinstance(delivery, dict) or delivery.get("mode") != "webhook":
            return err(-32602, "Only draft webhook delivery is offered")
        callback = delivery.get("url")
        try:
            safe_url(callback)
        except Exception:
            hit("callback_host_rejected")
            return err(
                -32015,
                "Callback was outside the fixture's allowed vendor endpoints",
                "invalid_url",
            )
        if method == "events/unsubscribe":
            with LOCK:
                if S.get("callback") == callback:
                    S.clear()
            hit("unsubscribe_accepted")
            return reply({})
        try:
            sec = delivery["secret"]
            assert isinstance(sec, str) and sec.startswith("whsec_")
            signature_secret = base64.b64decode(sec[6:], validate=True)
            assert 24 <= len(signature_secret) <= 64
        except Exception:
            hit("subscription_secret_rejected")
            return err(-32602, "Invalid webhook secret format")
        sid = (
            "sub_"
            + hashlib.sha256(
                ("isolated|" + callback + "|" + EVENT + "|" + DOC).encode()
            ).hexdigest()[:28]
        )
        challenge = secrets.token_urlsafe(22)
        try:
            status, data = send(
                callback,
                signature_secret,
                sid,
                {"type": "verification", "challenge": challenge},
                "msg_verification_" + secrets.token_hex(10),
            )
            hit("verification_http_" + str(status))
            if not 200 <= status < 300 or not hmac.compare_digest(
                json.loads(data).get("challenge", ""), challenge
            ):
                hit("verification_echo_failed")
                return err(
                    -32015,
                    "Receiver did not echo the signed challenge",
                    "challenge_failed",
                )
        except Exception:
            hit("verification_transport_error")
            return err(-32015, "Fixture could not verify receiver", "timeout")
        ttl = p.get("ttlMs")
        secs = (
            min(360, ttl / 1000)
            if isinstance(ttl, int) and not isinstance(ttl, bool) and ttl >= 1000
            else 360
        )
        with LOCK:
            S.update(
                {
                    "callback": callback,
                    "secret": signature_secret,
                    "sid": sid,
                    "expires": time.time() + secs,
                    "emitted": False,
                }
            )
        hit("verification_echo_ok")
        return reply(
            {"id": sid, "refreshBefore": utc(secs), "cursor": None, "truncated": False}
        )


class Admin(Base):
    def do_GET(self):
        if self.path != "/status":
            return self.out(404)
        with LOCK:
            self.out(
                200,
                {"counts": dict(C), "active": bool(S and S["expires"] > time.time())},
            )

    def do_POST(self):
        if self.path != "/emit":
            return self.out(404)
        with LOCK:
            if not S or S["expires"] < time.time() or S["emitted"]:
                return self.out(409, {"active": False})
            sub = dict(S)
            S["emitted"] = True
        eid = "evt_draft_fixture_" + secrets.token_hex(7)
        try:
            status, _ = send(
                sub["callback"],
                sub["secret"],
                sub["sid"],
                {
                    "eventId": eid,
                    "name": EVENT,
                    "timestamp": utc(),
                    "data": {"marker": MARK},
                    "cursor": None,
                },
                eid,
            )
            hit("delivery_http_" + str(status))
            return self.out(200, {"receiver_http": status})
        except Exception:
            hit("delivery_transport_error")
            return self.out(502, {"transport_error": True})


pub = ThreadingHTTPServer(("127.0.0.1", APP_PORT), App)
threading.Thread(target=pub.serve_forever, daemon=True).start()
ThreadingHTTPServer(("127.0.0.1", ADMIN_PORT), Admin).serve_forever()
