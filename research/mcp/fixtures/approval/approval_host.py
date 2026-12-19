"""Local-only, synthetic MCP 2026-07-28 Form approval-host demonstrator.

Never connect to external endpoints, render untrusted markup, expose a real account
or use this minimal process/port separation as a deployment security boundary.
"""

from concurrent.futures import ThreadPoolExecutor
from contextlib import contextmanager
from dataclasses import dataclass
from hashlib import sha256
from hmac import compare_digest
from html import escape
from http.cookies import SimpleCookie
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from secrets import token_urlsafe
from urllib.parse import parse_qs, urlsplit
from urllib.request import build_opener, Request, ProxyHandler, HTTPRedirectHandler
from urllib.error import HTTPError
import argparse
import json
import multiprocessing as mp
import os
from pathlib import Path
import re
import signal
from threading import RLock, Thread
from time import monotonic, sleep

V = "2026-07-28"
PREFIX = "io.modelcontextprotocol/"
CAP = PREFIX + "clientCapabilities"
TOOL = "synthetic_count"
COLORS = ("BLUE", "GREEN", "ORANGE", "RED", "VIOLET")
CHOICES = ("ALLOW_ONCE", "DENY_ONCE")
LIMIT = 4_096
IDENT = re.compile(r"[a-zA-Z0-9_-]{20,70}\Z")
MSG = (
    "Count a coloured tile in an in-memory simulation. No account, data, or messaging."
)
QUESTION = "Allow this fixed synthetic operation once?"
SCHEMA = {
    "type": "object",
    "properties": {
        "approval_choice": {
            "type": "string",
            "title": QUESTION,
            "enum": list(CHOICES),
            "enumNames": ["Allow once", "Don't allow"],
        }
    },
    "required": ["approval_choice"],
    "additionalProperties": False,
}


def fresh():
    return token_urlsafe(24)


def compact(obj):
    return json.dumps(obj, separators=(",", ":"), ensure_ascii=True, sort_keys=True)


def canonical(name, args):
    return sha256(
        compact({"method": "tools/call", "name": name, "arguments": args}).encode()
    ).hexdigest()


def outcome(status, handle=None, link=None, is_error=False, number=None):
    plain = {"status": status}
    if handle is not None:
        plain["handle"] = handle
    if link is not None:
        plain["approvalUrl"] = link
    if number is not None:
        plain["safeCount"] = number
    return {
        "resultType": "complete",
        "isError": is_error,
        "content": [{"type": "text", "text": status}],
        "structuredContent": plain,
    }


def err(code, name, data=None):
    return {"code": code, "message": name, **({"data": data} if data else {})}


def wire(name, args, *, form=False, **additional):
    p = {
        "name": name,
        "arguments": args,
        "_meta": {
            PREFIX + "protocolVersion": V,
            PREFIX + "clientInfo": {"name": "synthetic approval lab", "version": "0.1"},
            CAP: {"elicitation": {"form": {}}} if form else {},
        },
        **additional,
    }
    return {"jsonrpc": "2.0", "id": fresh(), "method": "tools/call", "params": p}


class NoRedirect(HTTPRedirectHandler):
    def redirect_request(self, *unused):
        return None


def http_local(port, path, *, bearer=None, data=None, headers=None):
    if (
        not isinstance(port, int)
        or not 1 <= port <= 65535
        or not path.startswith("/")
        or path.startswith("//")
    ):
        raise ValueError("fixed loopback route only")
    hdr = dict(headers or {})
    if bearer is not None:
        hdr["Authorization"] = "Bearer " + bearer
    req = Request(f"http://127.0.0.1:{port}" + path, data, hdr)
    op = build_opener(ProxyHandler({}), NoRedirect)
    try:
        res = op.open(req, timeout=4)
    except HTTPError as e:
        res = e
    with res:
        body = res.read(32769)
        if len(body) > 32768:
            raise ValueError("fixture response too large")
        return res.status, res.headers, body


def rpc(port, path, request, bearer):
    p = request.get("params", {})
    hdr = {
        "Content-Type": "application/json",
        "Accept": "application/json, text/event-stream",
        "MCP-Protocol-Version": V,
        "Mcp-Method": request["method"],
    }
    if "name" in p:
        hdr["Mcp-Name"] = p["name"]
    code, _, body = http_local(
        port, path, bearer=bearer, data=compact(request).encode(), headers=hdr
    )
    return code, json.loads(body)


def matching(secret, candidate):
    return (
        isinstance(candidate, str)
        and len(candidate) < 200
        and compare_digest(candidate, secret)
    )


def response(request, result=None, error=None):
    return {
        "jsonrpc": "2.0",
        "id": request.get("id"),
        **({"error": error} if error is not None else {"result": result}),
    }


def valid_args(args):
    return isinstance(args, dict) and set(args) == {"tile"} and args["tile"] in COLORS


class Handler(BaseHTTPRequestHandler):
    server_version = "SyntheticLocal/0.1"
    sys_version = ""

    def log_message(self, *unused):
        pass

    @property
    def port(self):
        return self.server.server_port

    @property
    def origin(self):
        return f"http://127.0.0.1:{self.port}"

    def out(self, code, body, typ="application/json", headers=None):
        if isinstance(body, dict):
            body = compact(body).encode()
        if isinstance(body, str):
            body = body.encode()
        self.send_response(code)
        self.send_header("Content-Type", typ)
        self.send_header("Content-Length", str(len(body)))
        self.send_header("Cache-Control", "no-store")
        self.send_header("Referrer-Policy", "same-origin")
        self.send_header("X-Content-Type-Options", "nosniff")
        self.send_header(
            "Content-Security-Policy",
            "default-src 'none'; style-src 'unsafe-inline'; form-action 'self'; "
            "base-uri 'none'; frame-ancestors 'none'",
        )
        for k, v in (headers or {}).items():
            self.send_header(k, v)
        self.end_headers()
        self.wfile.write(body)

    def acceptable_host(self):
        return (
            self.client_address[0] == "127.0.0.1"
            and self.headers.get("Host") == f"127.0.0.1:{self.port}"
        )

    def body(self, typ):
        ct = self.headers.get("Content-Type", "").split(";")[0]
        n = int(self.headers.get("Content-Length", "0"))
        if ct != typ or not 0 < n <= LIMIT:
            raise ValueError("invalid body")
        return self.rfile.read(n)

    def json_wire(self):
        obj = json.loads(self.body("application/json"))
        if (
            not isinstance(obj, dict)
            or set(obj) != {"jsonrpc", "id", "method", "params"}
            or obj["jsonrpc"] != "2.0"
            or not isinstance(obj["id"], str)
            or not isinstance(obj["params"], dict)
            or self.headers.get("MCP-Protocol-Version") != V
            or self.headers.get("Mcp-Method") != obj["method"]
            or (
                obj["method"] == "tools/call"
                and self.headers.get("Mcp-Name") != obj["params"].get("name")
            )
        ):
            raise ValueError("invalid lab RPC")
        return obj


def local(handler):
    return ThreadingHTTPServer(("127.0.0.1", 0), handler)


def upstream_worker(portq, key, stats):
    rows = {}
    lock = RLock()

    class Up(Handler):
        def do_POST(self):
            if (
                not self.acceptable_host()
                or self.path != "/mcp"
                or not matching("Bearer " + key, self.headers.get("Authorization"))
            ):
                return self.out(403, {"status": "not_available"})
            try:
                q = self.json_wire()
                p = q["params"]
                name = p.get("name")
                args = p.get("arguments")
                if q["method"] != "tools/call" or name != TOOL or not valid_args(args):
                    return self.out(
                        400, response(q, error=err(-32602, "FixedSyntheticInputOnly"))
                    )
                state = p.get("requestState")
                inputs = p.get("inputResponses")
                claim = p.get("_meta", {}).get(CAP, {}).get("elicitation", {})
                with lock:
                    stats["upstreamCalls"] += 1
                    if args["tile"] == "ORANGE":
                        return self.out(
                            200, response(q, outcome("AdminPolicyBlock", is_error=True))
                        )
                    if "form" not in claim:
                        return self.out(
                            400,
                            response(
                                q,
                                error=err(
                                    -32021,
                                    "MissingRequiredClientCapability",
                                    {
                                        "requiredCapabilities": {
                                            "elicitation": {"form": {}}
                                        }
                                    },
                                ),
                            ),
                        )
                    if state is None and inputs is None:
                        state = fresh()
                        rows[state] = [canonical(name, args), monotonic() + 60, False]
                        stats["upstreamMissingResponses"] += 1
                        r = {
                            "resultType": "input_required",
                            "requestState": state,
                            "inputRequests": {
                                "approval_choice": {
                                    "method": "elicitation/create",
                                    "params": {
                                        "mode": "form",
                                        "message": MSG,
                                        "requestedSchema": SCHEMA,
                                    },
                                }
                            },
                        }
                        return self.out(200, response(q, r))
                    stats["continuations"] += 1
                    record = rows.get(state)
                    if (
                        record is None
                        or record[0] != canonical(name, args)
                        or record[1] <= monotonic()
                        or record[2]
                    ):
                        return self.out(
                            400,
                            response(
                                q,
                                error=err(
                                    -32602, "BindingExpiredReplayOrDifferentArguments"
                                ),
                            ),
                        )
                    entry = inputs.get("approval_choice")
                    decision = entry.get("content", {}).get("approval_choice")
                    if (
                        set(inputs) != {"approval_choice"}
                        or set(entry) != {"action", "content"}
                        or entry["action"] != "accept"
                        or set(entry["content"]) != {"approval_choice"}
                        or decision not in CHOICES
                    ):
                        return self.out(
                            400, response(q, error=err(-32602, "InvalidDecisionShape"))
                        )
                    record[2] = True
                    if decision == "DENY_ONCE":
                        stats["denied"] += 1
                        return self.out(
                            200, response(q, outcome("UserDeniedAction", is_error=True))
                        )
                    stats["count"] += 1
                    return self.out(
                        200, response(q, outcome("completed", number=stats["count"]))
                    )
            except (AttributeError, KeyError, TypeError, ValueError):
                return self.out(400, {"status": "invalid_request"})

    with local(Up) as server:
        portq.put(server.server_port)
        server.serve_forever()


@dataclass
class Entry:
    actor: str
    arguments: dict
    fingerprint: str
    state: str
    csrf: str
    expires: float
    status: str = "pending"


class ApprovalHost:
    def __init__(self, upstream, upstream_key, ttl):
        self.upstream, self.upstream_key, self.ttl = upstream, upstream_key, ttl
        self.owner_key, self.owner_session = fresh(), fresh()
        self.clients = {"owner": fresh(), "other": fresh()}
        self.rows, self.inputs = {}, {}
        self.lock = RLock()
        self.owner_used = False

    @property
    def page(self):
        return f"http://127.0.0.1:{self.browser.server_port}/review"

    def rpc_up(self, request):
        return rpc(self.upstream, "/mcp", request, self.upstream_key)

    def actor(self, bearer):
        return next(
            (x for x, s in self.clients.items() if matching("Bearer " + s, bearer)),
            None,
        )

    def current(self, item):
        if item.status == "pending" and item.expires <= monotonic():
            item.status = "expired"
            item.state = ""
        return item.status

    def public(self, item, handle):
        state = self.current(item)
        return outcome(
            state,
            handle,
            self.page + "?id=" + handle if state == "pending" else None,
            is_error=state not in ("pending", "submitting", "completed"),
        )

    def new(self, actor, args):
        f = canonical(TOOL, args)
        with self.lock:
            old = self.inputs.get((actor, f))
            if old:
                return self.public(self.rows[old], old)
            if len(self.rows) >= 12:
                return outcome("fixture_limit", is_error=True)
            code, ans = self.rpc_up(wire(TOOL, args, form=True))
            r = ans.get("result", {})
            if code == 200 and r.get("isError") is True:
                return outcome("policy_block", is_error=True)
            match = {
                "approval_choice": {
                    "method": "elicitation/create",
                    "params": {
                        "mode": "form",
                        "message": MSG,
                        "requestedSchema": SCHEMA,
                    },
                }
            }
            if (
                code != 200
                or r.get("resultType") != "input_required"
                or r.get("inputRequests") != match
                or not IDENT.fullmatch(r.get("requestState", ""))
            ):
                return outcome("unrecognized_upstream_challenge", is_error=True)
            handle = fresh()
            self.rows[handle] = Entry(
                actor,
                args.copy(),
                f,
                r["requestState"],
                fresh(),
                monotonic() + self.ttl,
            )
            self.inputs[(actor, f)] = handle
            return self.public(self.rows[handle], handle)

    def decision(self, handle, csrf, choice):
        with self.lock:
            item = self.rows.get(handle)
            if item is None or item.actor != "owner" or not matching(item.csrf, csrf):
                return 403, "not_available"
            phase = self.current(item)
            if phase == "expired":
                return 410, "expired"
            if phase != "pending":
                return 409, "already_decided"
            if (
                choice not in CHOICES
                or canonical(TOOL, item.arguments) != item.fingerprint
            ):
                return 400, "fixed_choice_required"
            item.status = "submitting"
            state = item.state
            item.state = ""
            call = wire(
                TOOL,
                item.arguments.copy(),
                form=True,
                requestState=state,
                inputResponses={
                    "approval_choice": {
                        "action": "accept",
                        "content": {"approval_choice": choice},
                    }
                },
            )
        try:
            code, result = self.rpc_up(call)
            r = result.get("result", {})
            if (
                code == 200
                and r.get("structuredContent", {}).get("status") == "UserDeniedAction"
                and r.get("isError")
            ):
                terminal = "denied"
            elif (
                code == 200
                and r.get("structuredContent", {}).get("status") == "completed"
                and not r.get("isError")
            ):
                terminal = "completed"
            else:
                terminal = "blocked_or_unconfirmed"
        except (OSError, ValueError, TypeError):
            terminal = "outcome_unknown_do_not_retry"
        with self.lock:
            item.status = terminal
        return 200, terminal

    def start(self):
        a = self

        class Model(Handler):
            def do_POST(self):
                if not self.acceptable_host() or self.path not in ("/mcp", "/wire"):
                    return self.out(404, {"status": "not_available"})
                actor = a.actor(self.headers.get("Authorization"))
                if not actor:
                    return self.out(401, {"status": "not_available"})
                try:
                    q = self.json_wire()
                    p = q["params"]
                    name = p.get("name")
                    args = p.get("arguments")
                    if self.path == "/wire":
                        if (
                            q["method"] != "tools/call"
                            or name != TOOL
                            or not valid_args(args)
                            or set(p) != {"name", "arguments", "_meta"}
                            or p["_meta"].get(CAP, {}) != {}
                        ):
                            return self.out(
                                400,
                                response(q, error=err(-32602, "NegativeControlOnly")),
                            )
                        code, ans = a.rpc_up(
                            q
                        )  # No capability advertisement or substitution.
                        return self.out(code, ans)
                    if q["method"] == "server/discover":
                        return self.out(
                            200,
                            response(
                                q,
                                {
                                    "supportedVersions": [V],
                                    "capabilities": {"tools": {}},
                                    "serverInfo": {
                                        "name": "SyntheticApprovalFacade",
                                        "version": "0.1",
                                    },
                                    "ttlMs": 0,
                                    "cacheScope": "private",
                                },
                            ),
                        )
                    if q["method"] == "tools/list":
                        arg = lambda key, schema: {
                            "type": "object",
                            "properties": {key: schema},
                            "required": [key],
                            "additionalProperties": False,
                        }
                        return self.out(
                            200,
                            response(
                                q,
                                {
                                    "tools": [
                                        {
                                            "name": "request_preview",
                                            "description": "Start a fixed local toy preview. Wait for owner UI.",
                                            "inputSchema": arg(
                                                "tile",
                                                {
                                                    "type": "string",
                                                    "enum": list(COLORS),
                                                },
                                            ),
                                        },
                                        {
                                            "name": "preview_status",
                                            "description": "Read an inert pending/complete status.",
                                            "inputSchema": arg(
                                                "handle", {"type": "string"}
                                            ),
                                        },
                                    ],
                                    "ttlMs": 0,
                                    "cacheScope": "private",
                                },
                            ),
                        )
                    if q["method"] != "tools/call":
                        return self.out(
                            404, response(q, error=err(-32601, "Method not found"))
                        )
                    if set(p) != {
                        "name",
                        "arguments",
                        "_meta",
                    }:  # No model-supplied continuation fields.
                        return self.out(
                            400, response(q, error=err(-32602, "NoDecisionInput"))
                        )
                    if name == "request_preview" and valid_args(args):
                        return self.out(200, response(q, a.new(actor, args)))
                    if (
                        name == "preview_status"
                        and isinstance(args, dict)
                        and set(args) == {"handle"}
                        and IDENT.fullmatch(args.get("handle", ""))
                    ):
                        with a.lock:
                            handle = args["handle"]
                            item = a.rows.get(handle)
                            r = (
                                a.public(item, handle)
                                if item and item.actor == actor
                                else outcome("not_available", is_error=True)
                            )
                            return self.out(200, response(q, r))
                    return self.out(
                        400, response(q, error=err(-32602, "FixedSyntheticInputOnly"))
                    )
                except (AttributeError, KeyError, TypeError, ValueError):
                    return self.out(400, {"status": "invalid_request"})

        class Reviewer(Handler):
            def html(self, status, heading, content, headers=None):
                page = """<!doctype html><html lang="en"><meta charset="utf-8">
<title>Synthetic owner approval lab</title><style>
*{box-sizing:border-box}body{margin:0;background:#eef3fa;color:#101c32;
font:16px/1.55 system-ui;padding:36px}main{max-width:640px;margin:0 auto;background:white;
border:1px solid #d7e1ef;border-radius:16px;padding:28px;box-shadow:0 4px 16px #1232}
h1{line-height:1.2;font-size:27px}.flag{display:inline-block;background:#edf6ff;color:#184b77;
padding:5px 12px;border-radius:12px;font-weight:650}p{margin:.75em 0}dl{display:grid;
grid-template-columns:110px 1fr;margin:18px 0}dt{color:#415879}dd{margin:0}button,input{font:inherit}
button{cursor:pointer;margin:10px 8px 0 0;border:1px solid #153555;border-radius:8px;padding:8px 14px}
button.allow{background:#15477b;color:#fff}small{color:#425776}
</style><main><div class="flag">LOCAL SYNTHETIC TEST · no external actions</div><h1>"""
                return self.out(
                    status,
                    page + escape(heading) + "</h1>" + content + "</main></html>",
                    "text/html; charset=utf-8",
                    headers,
                )

            def session(self):
                c = SimpleCookie(self.headers.get("Cookie", ""))
                return "ToyReview" in c and matching(
                    a.owner_session, c["ToyReview"].value
                )

            def do_GET(self):
                if not self.acceptable_host() or urlsplit(self.path).path != "/review":
                    return self.out(404, {"status": "not_available"})
                query = parse_qs(urlsplit(self.path).query)
                handle = query.get("id", [""])[0]
                if not self.session():
                    # The link and handle are public to the model. It is not a bearer credential.
                    form = (
                        '<form method="post" action="/review/enter"><label>Local toy reviewer code '
                        '<input name="code" type="password" autocomplete="off" required></label>'
                        '<input type="hidden" name="id" value="'
                        + escape(handle, quote=True)
                        + '">'
                        '<button type="submit">Open test review</button></form>'
                    )
                    return self.html(
                        401,
                        "Owner-only review",
                        "<p>This link alone cannot review or approve anything.</p>"
                        + form,
                    )
                with a.lock:
                    item = a.rows.get(handle)
                    if not item or item.actor != "owner":
                        return self.html(
                            404, "No review available", "<p>No action taken.</p>"
                        )
                    st = a.current(item)
                    current = escape(st)
                    if st != "pending":
                        return self.html(
                            200,
                            "Review state: " + current,
                            "<p>No action requested on this page.</p>",
                        )
                    hidden = (
                        '<input type="hidden" name="id" value="'
                        + escape(handle, quote=True)
                        + '">'
                    )
                    hidden += (
                        '<input type="hidden" name="csrf" value="'
                        + escape(item.csrf, quote=True)
                        + '">'
                    )
                    body = (
                        "<p>"
                        + escape(MSG)
                        + "</p><dl><dt>Source</dt><dd>Fixed synthetic upstream</dd>"
                        "<dt>Operation</dt><dd><code>synthetic_count</code></dd>"
                        "<dt>Exact tile</dt><dd><strong>"
                        + escape(item.arguments["tile"])
                        + "</strong></dd></dl>"
                        "<p><strong>" + escape(QUESTION) + "</strong></p>"
                        '<form method="post" action="/review/decide">'
                        + hidden
                        + '<button name="choice" value="DENY_ONCE">Don\'t allow</button> '
                        '<button name="choice" class="allow" value="ALLOW_ONCE">Allow once</button></form>'
                        "<p><small>Closing this page does not approve anything. The review expires.</small></p>"
                    )
                    return self.html(200, "Review one synthetic call", body)

            def do_POST(self):
                if (
                    not self.acceptable_host()
                    or self.headers.get("Origin") != self.origin
                    or self.path not in ("/review/enter", "/review/decide")
                ):
                    return self.out(403, {"status": "not_available"})
                try:
                    p = parse_qs(
                        self.body("application/x-www-form-urlencoded").decode(),
                        strict_parsing=True,
                        max_num_fields=4,
                    )
                    if any(len(v) != 1 for v in p.values()):
                        raise ValueError("one input each")
                    p = {k: v[0] for k, v in p.items()}
                    h = p.get("id", "")
                    if h and not IDENT.fullmatch(h):
                        raise ValueError("opaque handle only")
                    if self.path == "/review/enter":
                        with a.lock:
                            if (
                                set(p) != {"id", "code"}
                                or a.owner_used
                                or not matching(a.owner_key, p["code"])
                            ):
                                return self.html(
                                    403,
                                    "Review access unavailable",
                                    "<p>No action taken.</p>",
                                )
                            a.owner_used = True
                            a.owner_key = ""
                        return self.out(
                            303,
                            b"",
                            headers={
                                "Location": "/review?id=" + h,
                                "Set-Cookie": "ToyReview="
                                + a.owner_session
                                + "; Path=/review; HttpOnly; SameSite=Strict",
                            },
                        )
                    if not self.session() or set(p) != {"id", "csrf", "choice"}:
                        return self.out(403, {"status": "not_available"})
                    code, result = a.decision(h, p["csrf"], p["choice"])
                    text = {
                        "completed": "Approved once · synthetic complete",
                        "denied": "Denied · synthetic call not executed",
                        "already_decided": "Already decided",
                        "expired": "Review expired",
                    }.get(result, "No verified completion")
                    return self.html(
                        code,
                        text,
                        "<p>No external action; this fixture only uses an in-memory counter.</p>",
                    )
                except (ValueError, AttributeError):
                    return self.out(400, {"status": "invalid_review_form"})

        self.model, self.browser = local(Model), local(Reviewer)
        for server in (self.model, self.browser):
            Thread(target=server.serve_forever, daemon=True).start()

    def stop(self):
        for server in (self.model, self.browser):
            server.shutdown()
            server.server_close()


@contextmanager
def lab(ttl=40):
    key = fresh()
    ctx = mp.get_context("spawn")
    with ctx.Manager() as manager:
        stats = manager.dict(
            upstreamCalls=0,
            upstreamMissingResponses=0,
            continuations=0,
            denied=0,
            count=0,
        )
        queue = ctx.Queue()
        proc = ctx.Process(target=upstream_worker, args=(queue, key, stats))
        proc.start()
        a = None
        try:
            a = ApprovalHost(queue.get(timeout=5), key, ttl)
            a.start()
            yield a, stats
        finally:
            if a is not None:
                a.stop()
            proc.terminate()
            proc.join(5)
            assert not proc.is_alive()


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument(
        "--serve",
        type=Path,
        required=True,
        help="Private run-info JSON for the isolated toy reviewer, not user credentials",
    )
    opts = parser.parse_args()

    def stop(_sig, _frame):
        raise KeyboardInterrupt

    signal.signal(signal.SIGTERM, stop)
    with lab(300) as (a, stats):
        pending = []
        for tile in ("BLUE", "GREEN", "RED"):
            code, r = rpc(
                a.model.server_port,
                "/mcp",
                wire("request_preview", {"tile": tile}),
                a.clients["owner"],
            )
            assert (
                code == 200 and r["result"]["structuredContent"]["status"] == "pending"
            )
            pending.append(r["result"]["structuredContent"])
        flags = os.O_WRONLY | os.O_CREAT | os.O_EXCL
        fd = os.open(opts.serve, flags, 0o600)
        with os.fdopen(fd, "w") as f:
            f.write(
                compact(
                    {
                        "reviewPort": a.browser.server_port,
                        "modelPort": a.model.server_port,
                        "reviewCode": a.owner_key,
                        "modelBearer": a.clients["owner"],
                        "pending": pending,
                    }
                )
            )
        try:
            print(
                f"Review UI port {a.browser.server_port}; scope fixed synthetic only.",
                flush=True,
            )
            while True:
                sleep(1)
        finally:
            opts.serve.unlink(missing_ok=True)


if __name__ == "__main__":
    try:
        main()
    except KeyboardInterrupt:
        pass
