"""Check transport startup and one discovery request for each local server."""

from contextlib import contextmanager
from http.client import HTTPConnection
import json
from pathlib import Path
from secrets import token_urlsafe
from subprocess import Popen, DEVNULL, run
import sys
from tempfile import TemporaryDirectory
from time import sleep

ROOT = Path(__file__).resolve().parent
VERSION = "2026-07-28"
KEY = token_urlsafe(40)


@contextmanager
def serve(filename, port, *args):
    with TemporaryDirectory() as workspace:
        node = filename.endswith(".mjs")
        command = ["node"] if node else [sys.executable, "-B"]
        with Popen(
            [*command, ROOT / filename, *args],
            cwd=workspace,
            stdout=DEVNULL,
            env={"SYNTHETIC_EVENT_KEY": KEY} if not node else None,
        ) as process:
            try:
                for _ in range(150):
                    if process.poll() is not None:
                        raise RuntimeError(f"Failed to start {filename}")
                    try:
                        number = (
                            int((Path(workspace) / port).read_text())
                            if isinstance(port, str)
                            else port
                        )
                        connection = HTTPConnection("127.0.0.1", number, timeout=2)
                        connection.connect()
                        connection.close()
                        break
                    except (OSError, ValueError):
                        sleep(0.03)
                else:
                    raise TimeoutError(filename)
                yield number
            finally:
                process.terminate()


def discover(port, path):
    method = "server/discover"
    conn = HTTPConnection("127.0.0.1", port, timeout=3)
    headers = {
        "Content-Type": "application/json",
        "Accept": "application/json, text/event-stream",
        "Mcp-Method": method,
        "Mcp-Protocol-Version": VERSION,
    }
    if port == 13372:
        headers["Authorization"] = "Bearer " + KEY
    params = {
        "_meta": {
            "io.modelcontextprotocol/protocolVersion": VERSION,
            "io.modelcontextprotocol/clientCapabilities": {},
        }
    }
    try:
        conn.request(
            "POST",
            path,
            json.dumps(dict(jsonrpc="2.0", id=1, method=method, params=params)),
            headers,
        )
        data = conn.getresponse()
        response = json.load(data)
        assert data.status == 200 and "result" in response, (
            port,
            path,
            data.status,
            response.get("error", {}).get("code"),
        )
    finally:
        conn.close()


for name, port, paths, args in [
    ("core/inspector.py", "port", ["/mcp"], ["port"]),
    ("core/catalog.py", "port", ["/mcp"], ["port"]),
    ("core/progress.py", 13504, ["/mcp/modern"], []),
    ("cards/inspector.py", 43853, ["/mcp"], []),
    ("events/sse.py", "sse-port.txt", ["/mcp"], []),
    (
        "events/wake.py",
        "fast-wake-port.txt",
        ["/pollon/mcp", "/polloff/mcp", "/pushon/mcp"],
        [],
    ),
    ("events/catalog.py", 13484, ["/mcp/on", "/mcp/off"], []),
    ("events/draft.py", 13372, ["/mcp"], []),
    ("events/stock.py", 13267, ["/mcp"], []),
    (
        "files/inspector_upload.py",
        39872,
        ["/inline/mcp", "/oob/mcp"],
        ["--port", "39872"],
    ),
    ("files/native.py", 39871, ["/files/mcp", "/fs/mcp"], []),
]:
    with serve(name, port, *args) as number:
        for path in paths:
            discover(number, path)
    print(name, "discovery passed")
with serve("tasks/form.mjs", 46457):
    run(["node", ROOT / "tasks/form-control.mjs"], check=True, timeout=15)
