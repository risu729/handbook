import itertools
import json
import os
import subprocess
import time
from datetime import datetime, timezone

BASE = "http://127.0.0.1:18863"
UP = "http://127.0.0.1:18864"
VER = "2026-07-28"
EXT = "io.modelcontextprotocol/tasks"
FORM_CAP = {"form": {}}
IDS = itertools.count(1)
# Synthetic local proxy credentials only. No external origin is contacted.
service = {
    "CF-Access-Client-Id": "synthetic-test",
    "CF-Access-Client-Secret": os.environ["SYNTHETIC_PROXY_KEY"],
}
observer = {"x-synthetic-observer-key": os.environ["SYNTHETIC_OBSERVER_KEY"]}


def call(url, *, hdr=None, body=None):
    if hdr is service:
        assert url.startswith(BASE + "/")
    headers = {**(hdr or {})}
    cfg = "".join(
        "header = " + json.dumps(k + ": " + v) + "\n" for k, v in headers.items()
    )
    if body is not None:
        cfg += "data-binary = " + json.dumps(json.dumps(body)) + "\n"
    out = subprocess.run(
        [
            "curl",
            "--disable",
            "--noproxy",
            "*",
            "--globoff",
            "--silent",
            "--show-error",
            "--max-time",
            "10",
            "--config",
            "-",
            "--write-out",
            "\n%{http_code}\t%{content_type}",
            url,
        ],
        input=cfg,
        capture_output=True,
        text=True,
        check=True,
    )
    payload, tail = out.stdout.rsplit("\n", 1)
    status, media = tail.split("\t", 1)
    try:
        if media.startswith("text/event-stream"):
            messages = [
                json.loads(line.removeprefix("data: ").strip())
                for line in payload.splitlines()
                if line.startswith("data: ")
            ]
            obj = next((x for x in reversed(messages) if "id" in x), {})
        else:
            obj = json.loads(payload)
    except (ValueError, StopIteration):
        obj = {}
    return int(status), media, obj


def rpc(origin, name, params=None, *, cap=True, form=True, auth=True):
    p = dict(params or {})
    caps = {}
    if cap:
        caps["extensions"] = {EXT: {}}
    if form:
        caps["elicitation"] = FORM_CAP
    p["_meta"] = {
        "io.modelcontextprotocol/protocolVersion": VER,
        "io.modelcontextprotocol/clientCapabilities": caps,
        "io.modelcontextprotocol/clientInfo": {
            "name": "synthetic-task-test",
            "version": "1",
        },
    }
    h = {
        "MCP-Protocol-Version": VER,
        "Mcp-Method": name,
        "Accept": "application/json, text/event-stream",
        "Content-Type": "application/json",
    }
    if name == "tools/call":
        h["Mcp-Name"] = p["name"]
    if name.startswith("tasks/"):
        h["Mcp-Name"] = p["taskId"]
    if auth and origin == BASE:
        h.update(service)
    return call(
        origin + "/mcp",
        hdr=h,
        body={"jsonrpc": "2.0", "id": next(IDS), "method": name, "params": p},
    )


def summarize(x):
    status, media, obj = x
    obj = obj if isinstance(obj, dict) else {}
    res = obj.get("result")
    error = obj.get("error") or {}
    error = error if isinstance(error, dict) else {}
    text = ""
    if isinstance(res, dict):
        text = next(
            (
                m.get("text", "")
                for m in res.get("content", [])
                if m.get("type") == "text"
            ),
            "",
        )
    return {
        "status": status,
        "media": media,
        "rpc_code": error.get("code"),
        "resultType": res.get("resultType") if isinstance(res, dict) else None,
        "has_task_id": bool(res.get("taskId")) if isinstance(res, dict) else False,
        "task_status": res.get("status") if isinstance(res, dict) else None,
        "synthetic_marker": text
        if text in {"SYNTHETIC_TASK_SYNC", "SYNTHETIC_TASK_BLUE", "SYNTHETIC_TASK_DONE"}
        else None,
        "auth_metadata": ("authorization_servers" in obj),
        "listing": bool({"tools", "entries", "remotes", "servers"} & obj.keys()),
        "is_card": "$schema" in obj and "remotes" in obj,
    }


def pr(phase, data):
    print(phase, json.dumps(data, sort_keys=True), flush=True)


def metadata_headers(path):
    if path == "/.well-known/ai-catalog.json":
        return {"Accept": "application/ai-catalog+json"}
    if path == "/mcp/server-card":
        return {"Accept": "application/mcp-server-card+json"}
    return {"Accept": "application/json"}


def counts():
    st, _, body = call(UP + "/synthetic-observation", hdr=observer)
    assert st == 200 and isinstance(body, dict), st
    return body


def dist(a, b):
    return {k: b[k] - a.get(k, 0) for k in sorted(b) if b[k] != a.get(k, 0)}


pr("timestamp", datetime.now(timezone.utc).isoformat(timespec="seconds"))
try:
    discover = None
    for i in range(10):
        response = rpc(BASE, "server/discover")
        if response[0] == 200 and "result" in response[2]:
            discover = response[2]["result"]
            break
        pr("waiting for Access propagation", summarize(response))
        time.sleep(2)
    assert discover is not None, "No authenticated protocol control"
    after_admin = counts()
    pr("observer cumulative after setup + discover", after_admin)
    anon = rpc(BASE, "server/discover", auth=False)
    pr("anonymous server/discover", summarize(anon))
    assert anon[0] in (302, 303, 401, 403, 404) and "result" not in anon[2], (
        "Unprotected Portal"
    )
    for path in (
        "/.well-known/ai-catalog.json",
        "/mcp/server-card",
        "/.well-known/oauth-protected-resource/mcp",
    ):
        pr(
            "anonymous GET " + path,
            summarize(call(BASE + path, hdr=metadata_headers(path))),
        )
    after_anon = counts()
    pr("upstream delta anonymous", dist(after_admin, after_anon))
    pr(
        "Portal advertised extensions",
        sorted(discover.get("capabilities", {}).get("extensions", {})),
    )
    tools = rpc(BASE, "tools/list")
    assert tools[0] == 200 and "result" in tools[2], summarize(tools)
    names = [t["name"] for t in tools[2]["result"].get("tools", [])]
    (name,) = [n for n in names if n.endswith("task_probe")]
    pr(
        "Portal tools/list control",
        {"fixture_tool": name, "other_tool_count": len(names) - 1},
    )

    def portal_call(mode, cap=True):
        return rpc(
            BASE, "tools/call", {"name": name, "arguments": {"mode": mode}}, cap=cap
        )

    sync = portal_call("done", False)
    assert summarize(sync)["synthetic_marker"] == "SYNTHETIC_TASK_SYNC", summarize(sync)
    pr("Portal ordinary tool control with Tasks off", summarize(sync))
    trial = portal_call("done", True)
    pr("Portal task probe with capability", summarize(trial))
    force = portal_call("task-only")
    pr("Portal task-only probe with capability", summarize(force))
    after_calls = counts()
    pr("upstream delta positive and Task tool calls", dist(after_anon, after_calls))

    def named_task(resp):
        return (resp[2].get("result") or {}).get("taskId")

    def until(task_id, desired, origin=BASE):
        for _ in range(18):
            time.sleep(0.3)
            packet = rpc(origin, "tasks/get", {"taskId": task_id})
            if packet[0] != 200 or packet[2].get("error"):
                return packet
            if packet[2].get("result", {}).get("status") == desired:
                return packet
        return packet

    if named_task(trial) and named_task(force):
        packet = until(named_task(trial), "completed")
        pr("Portal tasks/get actual handle", summarize(packet))
        assert (packet[2].get("result") or {}).get("result", {}).get("content", [{}])[
            0
        ].get("text") == "SYNTHETIC_TASK_DONE"
        ti = named_task(portal_call("input"))
        assert ti
        waiting = until(ti, "input_required")
        pending = waiting[2]["result"]["inputRequests"]
        (k,) = pending.keys()
        ack = rpc(
            BASE,
            "tasks/update",
            {
                "taskId": ti,
                "inputResponses": {
                    k: {"action": "accept", "content": {"choice": "BLUE"}}
                },
            },
        )
        pr("Portal tasks/update actual handle", summarize(ack))
        done = until(ti, "completed")
        assert (
            done[2]["result"]["result"]["content"][0]["text"] == "SYNTHETIC_TASK_BLUE"
        )
        tc = named_task(portal_call("cancel"))
        ack = rpc(BASE, "tasks/cancel", {"taskId": tc})
        pr("Portal tasks/cancel actual handle", summarize(ack))
        assert until(tc, "cancelled")[2]["result"]["status"] == "cancelled"
    else:
        direct = rpc(
            UP, "tools/call", {"name": "task_probe", "arguments": {"mode": "input"}}
        )
        taskid = named_task(direct)
        assert taskid and direct[0] == 200, summarize(direct)
        pr("Observer Worker direct Task handle control", summarize(direct))
        pending = until(taskid, "input_required", UP)
        (input_key,) = pending[2]["result"]["inputRequests"]
        before_neg = counts()
        for meth, extra in [
            ("tasks/get", {}),
            (
                "tasks/update",
                {
                    "inputResponses": {
                        input_key: {"action": "accept", "content": {"choice": "BLUE"}}
                    }
                },
            ),
            ("tasks/cancel", {}),
        ]:
            packet = rpc(BASE, meth, {"taskId": taskid, **extra})
            pr(
                "Portal " + meth + " explicit negative with direct synthetic ID",
                summarize(packet),
            )
        pr(
            "upstream delta three Portal Tasks method probes",
            dist(before_neg, counts()),
        )
        ack = rpc(
            UP,
            "tasks/update",
            {
                "taskId": taskid,
                "inputResponses": {
                    input_key: {"action": "accept", "content": {"choice": "BLUE"}}
                },
            },
        )
        assert ack[0] == 200 and "result" in ack[2], summarize(ack)
        done = until(taskid, "completed", UP)
        assert (
            done[2]["result"]["result"]["content"][0]["text"] == "SYNTHETIC_TASK_BLUE"
        )
        pr("Observer Worker direct input and result control", "SYNTHETIC_TASK_BLUE")

    before_proxy = counts()
    for path in (
        "/.well-known/ai-catalog.json",
        "/mcp/server-card",
        "/.well-known/oauth-protected-resource/mcp",
    ):
        pr(
            "Service Auth GET " + path,
            summarize(call(BASE + path, hdr={**service, **metadata_headers(path)})),
        )
    pr("upstream delta three authenticated metadata GETs", dist(before_proxy, counts()))
    pr("observer cumulative all phases", counts())
except Exception as exc:
    # Pinned synthetic outputs only; never include a request config or credentials.
    pr("probe stopped", type(exc).__name__)
    raise
