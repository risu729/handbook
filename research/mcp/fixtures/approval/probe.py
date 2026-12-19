"""Synthetic QA driver: does not connect to Google or any user account."""

from approval_host import *
from threading import Barrier
from urllib.parse import urlencode


def emit(label, data):
    print(label, compact(data))


def fields(html):
    h = re.search(rb'name="id" value="([A-Za-z0-9_-]+)"', html).group(1).decode()
    c = re.search(rb'name="csrf" value="([A-Za-z0-9_-]+)"', html).group(1).decode()
    return h, c


def form(port, path, p, *, origin=None, cookie=None):
    hdr = {
        "Content-Type": "application/x-www-form-urlencoded",
        "Origin": origin or f"http://127.0.0.1:{port}",
    }
    if cookie:
        hdr["Cookie"] = cookie
    return http_local(port, path, headers=hdr, data=urlencode(p).encode())


def pose(client, server, method, args, **extra):
    return rpc(server, "/mcp", wire(method, args, **extra), client)


def result(ans):
    code, res = ans
    assert code == 200 and set(res) == {"jsonrpc", "result", "id"}
    r = res["result"]
    assert r["resultType"] == "complete" and set(r) == {
        "resultType",
        "isError",
        "content",
        "structuredContent",
    }
    assert set(r["structuredContent"]) <= {
        "status",
        "handle",
        "approvalUrl",
        "safeCount",
    }
    for forbidden in (
        "requestState",
        "inputResponses",
        "approval_choice",
        "ALLOW_ONCE",
        "DENY_ONCE",
        "csrf",
        "ToyReview",
    ):
        assert forbidden not in compact(res)
    return r["structuredContent"]


def driver():
    with lab(ttl=2) as (a, stats):
        m, p, actor, other = (
            a.model.server_port,
            a.browser.server_port,
            a.clients["owner"],
            a.clients["other"],
        )
        base = {"tile": "BLUE"}
        get = lambda h, c=None: http_local(
            p, "/review?id=" + h, headers={"Cookie": c} if c else {}
        )
        poll = lambda h, who=actor: result(
            pose(who, m, "preview_status", {"handle": h})
        )["status"]
        start = lambda tile, who=actor: result(
            pose(who, m, "request_preview", {"tile": tile})
        )
        code, raw = rpc(m, "/wire", wire(TOOL, base), actor)
        assert code == 400 and raw["error"]["code"] == -32021 and stats["count"] == 0
        emit(
            "TRANSPARENT_NEGATIVE",
            {"http": code, "rpc": raw["error"]["code"], "sideEffects": 0},
        )
        b = start("BLUE")
        h = b["handle"]
        assert b["approvalUrl"] == f"http://127.0.0.1:{p}/review?id=" + h
        assert b["status"] == poll(h) == "pending" and poll(h, other) == "not_available"
        assert stats["continuations"] == 0 and get(h)[0] == 401
        code, resp = pose(
            actor,
            m,
            "request_preview",
            base,
            requestState="MODEL_FORGED",
            inputResponses={},
        )
        assert code == 400 and resp["error"]["message"] == "NoDecisionInput"
        unlisted = form(
            p, "/review/decide", {"id": h, "choice": "ALLOW_ONCE", "csrf": "TOY"}
        )
        assert (
            unlisted[0] == 403 and stats["continuations"] == 0 and poll(h) == "pending"
        )
        assert start("BLUE")["handle"] == h and stats["continuations"] == 0
        emit(
            "PENDING_CONTROL",
            {
                "visibleToModel": ["status", "handle", "approvalUrl"],
                "unauthReview": 401,
                "forgedMcpResponse": "rejected",
                "actorlessDecision": 403,
                "otherModel": "not_available",
                "sideEffects": 0,
            },
        )
        code, headers, _ = form(p, "/review/enter", {"id": h, "code": a.owner_key})
        assert code == 303 and a.owner_used
        assert headers["Location"] == "/review?id=" + h
        cookie = headers["Set-Cookie"].split(";")[0]
        assert (
            "HttpOnly" in headers["Set-Cookie"]
            and "SameSite=Strict" in headers["Set-Cookie"]
        )
        assert form(p, "/review/enter", {"id": h, "code": "REPLAY"})[0] == 403
        status, _, body = get(h, cookie)
        assert (
            status == 200
            and b"Exact tile" in body
            and b"BLUE" in body
            and b"Don't allow" in body
        )
        i, csrf = fields(body)
        assert i == h

        def vote(choice="ALLOW_ONCE", *, h=i, c=csrf, origin=None):
            return form(
                p,
                "/review/decide",
                {"id": h, "csrf": c, "choice": choice},
                origin=origin,
                cookie=cookie,
            )

        assert vote(origin="http://127.0.0.1:9")[0] == 403
        assert vote(c="TOY_WRONG")[0] == 403
        assert vote(choice="ALWAYS_ALLOW")[0] == 400
        assert poll(h) == "pending" and stats["count"] == 0
        status, _, doc = vote()
        assert status == 200 and b"synthetic complete" in doc
        assert stats["count"] == 1 and poll(h) == "completed"
        assert vote()[0] == 409 and stats["count"] == 1 and poll(h) == "completed"
        assert start("BLUE")["status"] == "completed" and stats["count"] == 1
        emit(
            "APPROVE_AND_REPLAY",
            {
                "actorButton": 200,
                "status": "completed",
                "count": 1,
                "replay": 409,
                "csrfWrong": 403,
                "wrongOrigin": 403,
                "persistentChoice": 400,
            },
        )
        deny = start("GREEN")["handle"]
        _, nonce = fields(get(deny, cookie)[2])
        assert vote("DENY_ONCE", h=deny, c=nonce)[0] == 200
        assert poll(deny) == "denied" and stats["denied"] == 1 and stats["count"] == 1
        assert vote("ALLOW_ONCE", h=deny, c=nonce)[0] == 409
        assert start("GREEN")["status"] == "denied"
        emit(
            "DENY",
            {
                "status": "denied",
                "increment": 0,
                "laterAllow": 409,
                "sameModelRequest": "denied",
            },
        )

        expire = start("VIOLET")["handle"]
        _, ex = fields(get(expire, cookie)[2])
        sleep(2.15)
        assert (
            poll(expire) == "expired"
            and vote(h=expire, c=ex)[0] == 410
            and stats["count"] == 1
        )
        emit("EXPIRED", {"status": "expired", "lateDecision": 410, "increment": 0})

        race = start("RED")["handle"]
        _, rc = fields(get(race, cookie)[2])
        gate = Barrier(2)

        def contest(_):
            gate.wait()
            return vote(h=race, c=rc)[0]

        with ThreadPoolExecutor(2) as pool:
            statuses = sorted(pool.map(contest, range(2)))
        assert (
            statuses == [200, 409] and poll(race) == "completed" and stats["count"] == 2
        )
        emit("RACE", {"httpStatuses": statuses, "increments": 1})
        block = start("ORANGE")
        assert block == {"status": "policy_block"} and stats["count"] == 2
        assert pose(actor, m, "unlisted_alternative", {})[0] == 400
        emit(
            "POLICY",
            {
                "upstreamBlock": "terminal_without_form_or_approval_link",
                "facadeUnknownTool": "rejected",
                "increment": 0,
            },
        )

        # Trusted harness exercises the synthetic partner's parameter binding only.
        # The model surface cannot receive a state or reach the broker credential.
        code, c = a.rpc_up(wire(TOOL, base, form=True))
        up_state = c["result"]["requestState"]
        before = stats["count"]
        code, r = a.rpc_up(
            wire(
                TOOL,
                {"tile": "GREEN"},
                form=True,
                requestState=up_state,
                inputResponses={
                    "approval_choice": {
                        "action": "accept",
                        "content": {"approval_choice": "DENY_ONCE"},
                    }
                },
            )
        )
        assert code == 400 and r["error"]["code"] == -32602 and stats["count"] == before
        # Keep the test state separate; no retry or positive decision is injected here.
        emit(
            "ALTERED_ARGUMENTS",
            {"upstreamHttp": code, "rpc": r["error"]["code"], "increment": 0},
        )
        emit(
            "SUMMARY",
            {
                "modelSawFormResponse": False,
                "approverOnly": True,
                "externalRequests": 0,
                "syntheticCount": stats["count"],
                "generatedChallenges": stats["upstreamMissingResponses"],
                "deniedUpstream": stats["denied"],
            },
        )


if __name__ == "__main__":
    driver()
