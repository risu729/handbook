import base64
import hashlib
import itertools
import json
import pathlib
import re
import subprocess
import time
from datetime import datetime, timezone

BASE = "http://127.0.0.1:18862"
MCP = BASE + "/mcp"
EXT = "io.modelcontextprotocol/files"
VER = "2026-07-28"
NAME = "synthetic_verify_file"
DL = "synthetic_download_file"
MIME = "text/plain"
FIXED = b"SYNTHETIC_MCP_FILE_261217\n"
seq = itertools.count(1)
import os

key = os.environ["SYNTHETIC_UPLOAD_KEY"]
assert len(key) == 48
fixture = pathlib.Path("synthetic.txt")
with fixture.open("xb") as f:
    f.write(FIXED)
fixture.chmod(0o600)


def b64url(data):
    return base64.urlsafe_b64encode(data).decode().rstrip("=")


def digest(data):
    return {"algorithm": "sha-256", "value": b64url(hashlib.sha256(data).digest())}


def http(url, *, method="GET", headers=None, body=None, bodyfile=None):
    assert url == MCP or re.fullmatch(
        re.escape(MCP) + "/synthetic-(upload|download)/[0-9a-f]{36}", url
    )
    h = dict(headers or {})
    if url != MCP:
        assert not ({"Authorization", "Cookie"} & set(h))
    cfg = "".join("header = " + json.dumps(k + ": " + v) + "\n" for k, v in h.items())
    if bodyfile is not None:
        assert bodyfile == fixture and method == "PUT" and fixture.read_bytes() == FIXED
        cfg += "data-binary = " + json.dumps("@" + str(bodyfile)) + "\n"
    if body is not None:
        cfg += "data-binary = " + json.dumps(body) + "\n"
    p = subprocess.run(
        [
            "curl",
            "--disable",
            "--noproxy",
            "*",
            "--globoff",
            "--silent",
            "--show-error",
            "--max-time",
            "8",
            "--config",
            "-",
            "--request",
            method,
            "--write-out",
            "\n%{http_code}\t%{content_type}",
            url,
        ],
        input=cfg.encode(),
        capture_output=True,
    )
    if p.returncode:
        raise RuntimeError("fixed-origin curl failed without logging secrets")
    content, meta = p.stdout.rsplit(b"\n", 1)
    status, mime = meta.decode().split("\t", 1)
    return int(status), mime, content


def request(method, params=None, *, cap=True, authorized=True):
    caps = {EXT: {"upload": {}, "download": {}}} if cap else {}
    p = {
        **(params or {}),
        "_meta": {
            "io.modelcontextprotocol/clientCapabilities": {"extensions": caps},
            "io.modelcontextprotocol/protocolVersion": VER,
        },
    }
    h = {
        "Mcp-Method": method,
        "MCP-Protocol-Version": VER,
        "Content-Type": "application/json",
        "Accept": "application/json, text/event-stream",
    }
    if authorized:
        h["Authorization"] = "Bearer " + key
    if method == "tools/call":
        h["Mcp-Name"] = p["name"]
    rid = next(seq)
    status, _, data = http(
        MCP,
        method="POST",
        headers=h,
        body=json.dumps({"jsonrpc": "2.0", "id": rid, "method": method, "params": p}),
    )
    if status != 200:
        return status, {}
    obj = json.loads(data)
    assert obj.get("id") == rid and obj.get("jsonrpc") == "2.0"
    return status, obj


def result(response, *, complete=True):
    status, obj = response
    assert status == 200 and "result" in obj
    r = obj["result"]
    if complete:
        assert r.get("resultType") == "complete"
    return r


def rpc_error(response, code):
    assert response[0] == 200 and response[1]["error"]["code"] == code
    return response[1]["error"]


def call(args, *, state=None, cap=True, name=NAME):
    p = {"name": name, "arguments": args}
    if state is not None:
        p["requestState"] = state
    return request("tools/call", p, cap=cap)


def file_input(data=FIXED, inline=False):
    f = {
        "id": "file-1",
        "name": "synthetic.txt",
        "mimeType": MIME,
        "size": len(data),
        "digest": digest(data),
    }
    if inline:
        f["data"] = base64.b64encode(data).decode()
    return {"file": f}


def marker(response, value, iserror=False):
    r = result(response)
    assert r.get("isError", False) is iserror and r["content"] == [
        {"type": "text", "text": value}
    ]
    assert "requestState" not in r
    return r


def allocate(args):
    r = result(call(args), complete=False)
    assert r["resultType"] == "input_required" and "inputRequests" not in r
    assert (
        "content" not in r
        and "structuredContent" not in r
        and isinstance(r["requestState"], str)
    )
    (target,) = r["_meta"][EXT]["uploads"]
    assert set(target) == {
        "path",
        "credentials",
        "expiresAt",
        "fileId",
        "method",
        "headers",
    }
    assert (
        target["credentials"] == "omit"
        and target["fileId"] == args["file"]["id"]
        and target["method"] == "PUT"
    )
    assert target["headers"] == {"Content-Type": MIME} and re.fullmatch(
        "/synthetic-upload/[0-9a-f]{36}", target["path"]
    )
    return r["requestState"], target


if __name__ == "__main__":
    print(
        datetime.now(timezone.utc).isoformat(timespec="seconds"),
        "fixed synthetic source",
        len(FIXED),
        "bytes",
        flush=True,
    )
    for attempt in range(5):
        discovery = request("server/discover")
        if discovery[0] == 200:
            break
        time.sleep(1)
    assert request("server/discover", authorized=False)[0] == 401
    disc = result(discovery)
    assert disc["capabilities"]["extensions"][EXT] == {
        "upload": {},
        "maxInlineBytes": 32,
    }
    tools = result(request("tools/list"))["tools"]
    desc = next(x for x in tools if x["name"] == NAME)
    assert desc["inputSchema"]["properties"]["file"]["x-mcp-file"] == {
        "accept": [MIME],
        "maxSize": 32,
    }
    assert NAME not in [
        x["name"] for x in result(request("tools/list", cap=False))["tools"]
    ]
    print(
        "PASS auth required; discover/list advertise draft and schema marker; upload tool omitted without extension capability"
    )
    marker(call(file_input(inline=True), cap=False), "SYNTHETIC_FILE_INLINE_OK")
    marker(call(file_input(b"")), "SYNTHETIC_EMPTY_WITHOUT_TARGET")
    f = file_input(inline=True)
    f["file"]["digest"] = digest(b"mismatch")
    marker(call(f), "SYNTHETIC_INLINE_REJECTED", True)
    f = file_input(inline=True)
    f["file"]["mimeType"] = "application/octet-stream"
    marker(call(f), "SYNTHETIC_FILE_METADATA_REJECTED", True)
    f = file_input(inline=True)
    f["file"]["data"] = base64.b64encode(b"x" * 33).decode()
    marker(call(f), "SYNTHETIC_INLINE_REJECTED", True)
    rpc_error(call(file_input(), cap=False), -32021)
    print(
        "PASS inline and empty positive; digest/MIME/inline-budget mismatch declined; out-of-band absent-capability -32021"
    )
    a = file_input()
    state, target = allocate(a)
    marker(call(a, state=state), "SYNTHETIC_FILE_NOT_CONFIRMED", True)
    target_url = MCP + target["path"]
    assert (
        http(
            target_url,
            method="PUT",
            headers=target["headers"],
            body="wrong-synthetic-bytes",
        )[0]
        == 422
    )
    assert (
        http(target_url, method="PUT", headers=target["headers"], bodyfile=fixture)[0]
        == 204
    )
    assert (
        http(target_url, method="PUT", headers=target["headers"], bodyfile=fixture)[0]
        == 409
    )
    assert http(target_url)[0] == 405
    modified = file_input()
    modified["file"]["id"] = "other-synthetic-file"
    rpc_error(call(modified, state=state), -32602)
    marker(call(a, state=state), "SYNTHETIC_FILE_OUT_OF_BAND_OK")
    rpc_error(call(a, state=state), -32602)
    print(
        "PASS metadata-only tools/call -> MRTR upload target -> separate exact-byte PUT with no MCP credential -> unchanged retry marker; missing staged bytes, bad bytes, changed metadata, duplicate PUT and replay refused"
    )
    a = {**file_input(), "mode": "short"}
    short_state, short_target = allocate(a)
    expires = datetime.fromisoformat(short_target["expiresAt"])
    assert 0 < (expires - datetime.now(timezone.utc)).total_seconds() < 4
    time.sleep(max(0, (expires - datetime.now(timezone.utc)).total_seconds()) + 0.3)
    assert (
        http(
            MCP + short_target["path"],
            method="PUT",
            headers=short_target["headers"],
            bodyfile=fixture,
        )[0]
        == 404
    )
    rpc_error(call(a, state=short_state), -32602)
    print("PASS short expiry closes both target and requestState")
    rpc_error(call({}, cap=False, name=DL), -32021)
    d = marker(call({}, name=DL), "SYNTHETIC_DOWNLOAD_READY")
    (download,) = d["_meta"][EXT]["downloads"]
    assert "url" not in download and re.fullmatch(
        "/synthetic-download/[0-9a-f]{36}", download["path"]
    )
    assert download["credentials"] == "omit" and download["name"] == "synthetic.txt"
    status, mime, body = http(MCP + download["path"])
    assert status == 200 and mime.split(";")[0] == MIME
    assert (
        len(body) == download["size"]
        and digest(body) == download["digest"]
        and body == FIXED
    )
    print(
        "PASS draft download metadata only; GET 200, independent SHA-256 and exact size/bytes match (WG has not reviewed download shape)"
    )
