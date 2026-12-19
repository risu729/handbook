import itertools
import json
import sys
import subprocess
import time
from datetime import datetime, timezone
from urllib.parse import urlparse

from jsonschema import Draft202012Validator, FormatChecker

BASE = "http://127.0.0.1:18865"
VER = "2026-07-28"
EXT = "io.modelcontextprotocol/tasks"
CARD = "application/mcp-server-card+json"
CAT = "application/ai-catalog+json"
IDS = itertools.count(1)
SCHEMA = json.load(open("tasks-schema.json"))
CARD_SCHEMA = json.load(open("card-schema.json"))


def validate(schema, payload, definition=None):
    if definition:
        schema = {**schema, "$ref": f"#/$defs/{definition}"}
    Draft202012Validator(schema, format_checker=FormatChecker()).validate(payload)


def request(url, *, body=None, headers=None, method=None):
    if url != BASE and not url.startswith(BASE + "/"):
        raise ValueError("Unexpected origin")
    cmd = [
        "curl",
        "--disable",
        "--noproxy",
        "*",
        "--globoff",
        "--silent",
        "--show-error",
        "--max-time",
        "8",
        "--write-out",
        "\n%{http_code}\t%{content_type}\t%header{etag}\t%header{access-control-allow-origin}\t%header{access-control-allow-methods}\t%header{access-control-allow-headers}\t%header{access-control-expose-headers}",
        url,
    ]
    if method is not None:
        cmd += ["--request", method]
    for k, v in (headers or {}).items():
        cmd += ["-H", k + ": " + v]
    if body is not None:
        cmd += ["--data-binary", "@-"]
    raw = subprocess.run(cmd, input=body, capture_output=True, check=True).stdout
    body, meta = raw.rsplit(b"\n", 1)
    status, mime, etag, origin, cors_methods, cors_headers, cors_expose = (
        meta.decode().split("\t")
    )
    return (
        int(status),
        mime.split(";", 1)[0],
        body,
        (etag, origin, cors_methods, cors_headers, cors_expose),
    )


def get(url, mime):
    (
        status,
        received_mime,
        payload,
        (etag, origin, cors_methods, cors_headers, cors_expose),
    ) = request(url, headers={"Accept": mime, "Origin": "https://example.com"})
    assert (
        origin == "*"
        and cors_methods == "GET"
        and {x.strip().lower() for x in cors_headers.split(",")}
        == {"content-type", "if-none-match"}
        and cors_expose.lower() == "etag"
    )
    conditional = request(
        url,
        headers={
            "Accept": mime,
            "Origin": "https://example.com",
            "If-None-Match": etag,
        },
    )
    assert (
        conditional[0] == 304
        and conditional[2] == b""
        and conditional[3][0] == etag
        and conditional[3][1] == "*"
    )
    preflight = request(
        url,
        method="OPTIONS",
        headers={
            "Origin": "https://example.com",
            "Access-Control-Request-Method": "GET",
            "Access-Control-Request-Headers": "if-none-match",
        },
    )
    assert preflight[0] == 204 and preflight[3][1:3] == ("*", "GET")
    assert (status, received_mime) == (200, mime), (
        status,
        received_mime,
        payload[:100],
    )
    return json.loads(payload)


def rpc(url, method, params=None, *, capabilities=True, form=False, forced_name=None):
    p = dict(params or {})
    caps = {"extensions": {EXT: {}}} if capabilities else {}
    if form:
        caps["elicitation"] = {"form": {}}
    p["_meta"] = {
        "io.modelcontextprotocol/protocolVersion": VER,
        "io.modelcontextprotocol/clientInfo": {
            "name": "synthetic-probe",
            "version": "1.0.0",
        },
        "io.modelcontextprotocol/clientCapabilities": caps,
    }
    ident = next(IDS)
    h = {
        "Accept": "application/json, text/event-stream",
        "Content-Type": "application/json",
        "MCP-Protocol-Version": VER,
        "Mcp-Method": method,
    }
    if forced_name is not None:
        h["Mcp-Name"] = forced_name
    elif method == "tools/call":
        h["Mcp-Name"] = p["name"]
    elif method.startswith("tasks/"):
        h["Mcp-Name"] = p["taskId"]
    status, mime, payload, _ = request(
        url,
        body=json.dumps(
            {"jsonrpc": "2.0", "id": ident, "method": method, "params": p}
        ).encode(),
        headers=h,
    )
    assert mime == "application/json", (status, mime, payload[:100])
    message = json.loads(payload)
    assert message["jsonrpc"] == "2.0" and message["id"] == ident, message
    return status, message


def task_args(task):
    return {"taskId": task["taskId"]}


def result(reply, definition=None):
    status, message = reply
    assert status == 200 and "result" in message, reply
    data = message["result"]
    if definition:
        validate(SCHEMA, data, definition)
    return data


def assert_error(reply, error_code, http_status=200):
    assert reply[0] == http_status and reply[1]["error"]["code"] == error_code, reply
    return reply[1]["error"].get("data")


def wait_poll(task):
    time.sleep(task["pollIntervalMs"] / 1000)


def poll(task):
    wait_poll(task)
    data = result(rpc(endpoint, "tasks/get", task_args(task)), "GetTaskResult")
    assert data["taskId"] == task["taskId"]
    assert datetime.fromisoformat(data["lastUpdatedAt"]) >= datetime.fromisoformat(
        data["createdAt"]
    )
    return data


def until(task, goal):
    for _ in range(12):
        task = poll(task)
        if task["status"] == goal:
            return task
        assert task["status"] not in {"cancelled", "failed", "completed"}, task
    raise AssertionError(("never reached", goal, task))


def call(mode, **k):
    return rpc(
        endpoint, "tools/call", {"name": "task_probe", "arguments": {"mode": mode}}, **k
    )


def create(mode, **k):
    task = result(call(mode, **k), "CreateTaskResult")
    assert (
        task["status"] == "working" and task["pollIntervalMs"] > 0 and task["ttlMs"] > 0
    )
    return task


print(datetime.now(timezone.utc).isoformat(timespec="seconds"), BASE, flush=True)
catalog = get(BASE + "/.well-known/ai-catalog.json", CAT)
(entry,) = (e for e in catalog["entries"] if e["type"] == CARD)
assert (
    catalog["specVersion"] == "1.0"
    and entry["identifier"]
    == f"urn:air:{urlparse(BASE).hostname}:mcp:synthetic-tasks-card"
    and "data" not in entry
)
assert entry["url"] == BASE + "/mcp/server-card"
card = get(entry["url"], CARD)
validate(CARD_SCHEMA, card)
assert not ({"tools", "resources", "prompts", "capabilities", "oauth"} & card.keys())
(remote,) = card["remotes"]
assert (
    remote["type"] == "streamable-http" and VER in remote["supportedProtocolVersions"]
)
endpoint = remote["url"]
assert endpoint == BASE + "/mcp"
assert request(BASE + "/.well-known/mcp/server-card")[0] == 404
print(
    "PASS Card pre-MCP (catalog + card GET HTTP 200, exact media types, pinned Card JSON schema, CORS preflight 204 and ETag 304; old path 404)"
)
discovered = result(rpc(endpoint, "server/discover", capabilities=False))
assert all(
    discovered["_meta"]["io.modelcontextprotocol/serverInfo"][k] == card[k]
    for k in ("name", "title", "version", "description")
)
assert discovered["supportedVersions"] == remote["supportedProtocolVersions"]
assert discovered["capabilities"]["extensions"] == {EXT: {}}
assert [x["name"] for x in result(rpc(endpoint, "tools/list"))["tools"]] == [
    "task_probe"
]
print(
    "PASS Card -> advertised endpoint; server/discover metadata agrees; capabilities and tools retrieved only at runtime"
)
assert (
    result(call("done", capabilities=False))["content"][0]["text"]
    == "SYNTHETIC_TASK_SYNC"
)
assert assert_error(call("task-only", capabilities=False), -32021) == {
    "requiredCapabilities": {"extensions": {EXT: {}}}
}
assert assert_error(call("input"), -32021) == {
    "requiredCapabilities": {"elicitation": {"form": {}}}
}
print(
    "PASS per-request capabilities: no Tasks -> synchronous marker or -32021; no form -> -32021 for input mode"
)
done = create("done")
working = poll(done)
assert working["status"] == "working", working
success = until(working, "completed")
assert success["result"]["content"][0]["text"] == "SYNTHETIC_TASK_DONE"
assert result(rpc(endpoint, "tasks/get", task_args(done)), "GetTaskResult") == success
assert_error(rpc(endpoint, "tasks/result", task_args(done)), -32601)
assert_error(rpc(endpoint, "tasks/list", task_args(done)), -32601)
assert_error(rpc(endpoint, "tasks/get", task_args(done), capabilities=False), -32021)
assert_error(
    rpc(endpoint, "tasks/get", task_args(done), forced_name="incorrect"), -32020, 400
)
print(
    "PASS Tasks asynchronous handle -> working -> completed nested result, stable repeated GET; legacy tasks/result and tasks/list -32601; per-request capability/header negatives"
)
x = create("input", form=True)
pending = until(x, "input_required")
assert poll(pending)["inputRequests"] == pending["inputRequests"]
(key,) = pending["inputRequests"]
assert pending["inputRequests"][key]["method"] == "elicitation/create"
assert pending["inputRequests"][key]["params"]["mode"] == "form"


def update(key, response):
    params = {**task_args(x), "inputResponses": {key: response}}
    return rpc(endpoint, "tasks/update", params)


assert result(
    update("unissued_key", {"action": "accept", "content": {"choice": "GREEN"}}),
    "UpdateTaskResult",
) == {
    "resultType": "complete",
    "_meta": {
        "io.modelcontextprotocol/serverInfo": discovered["_meta"][
            "io.modelcontextprotocol/serverInfo"
        ]
    },
}
assert poll(x)["status"] == "input_required"
assert_error(
    update(key, {"action": "accept", "content": {"choice": "not-a-fixture-choice"}}),
    -32602,
)
assert result(
    update(key, {"action": "accept", "content": {"choice": "BLUE"}}), "UpdateTaskResult"
) == {
    "resultType": "complete",
    "_meta": {
        "io.modelcontextprotocol/serverInfo": discovered["_meta"][
            "io.modelcontextprotocol/serverInfo"
        ]
    },
}
assert result(
    update(key, {"action": "accept", "content": {"choice": "GREEN"}}),
    "UpdateTaskResult",
) == {
    "resultType": "complete",
    "_meta": {
        "io.modelcontextprotocol/serverInfo": discovered["_meta"][
            "io.modelcontextprotocol/serverInfo"
        ]
    },
}
assert until(x, "completed")["result"]["content"][0]["text"] == "SYNTHETIC_TASK_BLUE"
print(
    "PASS input_required -> tasks/update -> completed BLUE; unissued and replayed input key ignored, invalid choice rejected"
)
cancel = create("cancel")
assert result(rpc(endpoint, "tasks/cancel", task_args(cancel)), "CancelTaskResult") == {
    "resultType": "complete",
    "_meta": {
        "io.modelcontextprotocol/serverInfo": discovered["_meta"][
            "io.modelcontextprotocol/serverInfo"
        ]
    },
}
assert until(cancel, "cancelled")["status"] == "cancelled"
assert result(rpc(endpoint, "tasks/cancel", task_args(cancel)), "CancelTaskResult") == {
    "resultType": "complete",
    "_meta": {
        "io.modelcontextprotocol/serverInfo": discovered["_meta"][
            "io.modelcontextprotocol/serverInfo"
        ]
    },
}
assert until(cancel, "cancelled")["status"] == "cancelled"
print(
    "PASS cooperative tasks/cancel -> cancelled and idempotent repeated cancellation for this fixture"
)
failed = create("failed")
toolerr = create("tool-error")
assert until(failed, "failed")["error"]["code"] == -32603
assert until(toolerr, "completed")["result"]["isError"] is True
print("PASS JSON-RPC execution error -> failed; tool-level isError -> completed")
short = create("short")
assert (
    result(rpc(endpoint, "tasks/get", task_args(short)), "GetTaskResult")["taskId"]
    == short["taskId"]
)
time.sleep(short["ttlMs"] / 1000 + 0.1)
assert_error(rpc(endpoint, "tasks/get", task_args(short)), -32602)
assert_error(rpc(endpoint, "tasks/cancel", task_args(short)), -32602)
assert_error(
    rpc(endpoint, "tasks/update", {**task_args(short), "inputResponses": {}}), -32602
)
print("PASS fixture TTL expiration -32602; expired state does not resurrect")
