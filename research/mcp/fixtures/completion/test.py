import json
from http.client import HTTPConnection
from threading import Thread
from fixture import PROMPT, URI, V, Toy, ThreadingHTTPServer


def rpc(method, **params):
    body = json.dumps(dict(jsonrpc="2.0", id=1, method=method, params=params))
    conn = HTTPConnection(*server.server_address, timeout=3)
    try:
        conn.request(
            "POST",
            "/mcp",
            body,
            {"Mcp-Protocol-Version": V, "Content-Type": "application/json"},
        )
        return json.load(conn.getresponse())
    finally:
        conn.close()


with ThreadingHTTPServer(("127.0.0.1", 0), Toy) as server:
    thread = Thread(target=server.serve_forever)
    thread.start()
    try:
        cursor = rpc("prompts/list")["result"]["nextCursor"]
        second = rpc("prompts/list", cursor=cursor)["result"]["prompts"][0]
        assert rpc("prompts/get", name=second["name"])["result"]["messages"]
        assert rpc("prompts/list", cursor="unknown")["error"]["code"] == -32602
        for ref, key, prefix, expected in [
            (dict(type="ref/prompt", name=PROMPT["name"]), "audience", "c", ["ci"]),
            (dict(type="ref/resource", uri=URI), "color", "b", ["blue"]),
            (dict(type="ref/resource", uri=URI), "color", "x", []),
        ]:
            result = rpc(
                "completion/complete", ref=ref, argument=dict(name=key, value=prefix)
            )
            assert result["result"]["completion"]["values"] == expected
        print("Pagination, invalid cursor and both completion paths passed")
    finally:
        server.shutdown()
        thread.join()
