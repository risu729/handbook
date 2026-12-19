import itertools
import json
from importlib.metadata import version
from datetime import datetime, timezone

import anyio
import httpx2
from mcp import Client
from mcp.server.mcpserver import MCPServer
from mcp.server.subscriptions import InMemorySubscriptionBus
from mcp.shared.exceptions import MCPError
from mcp.shared.subscriptions import ResourceUpdated
from mcp_ext_filesystems import (
    AlreadyExists,
    InMemoryStore,
    OperationNotSupported,
    ResourceNotFound,
    ResourceOperations,
    ResourceOperationsClient,
    RevisionMismatch,
    TextContents,
)
from mcp_ext_filesystems.wire import StatParams, StatRequest, StatResult

VER = "2026-07-28"
EXT = "io.modelcontextprotocol/resource-operations"
ROOT = "mem://isolated-261217"
A = ROOT + "/synthetic.txt"
B = ROOT + "/tiny.txt"
OUTSIDE = "mem://another-synthetic-root/dummy.txt"
FIXED = "SYNTHETIC_MCP_FILE_261217\n"
UPDATED = "SYNTHETIC_MCP_FILE_261217_B\n"


class ConfinedStore(InMemoryStore):
    """Exact synthetic allowlist in the test harness, not an assertion about SDK defaults."""

    def __init__(self):
        super().__init__(page_size=1)

    def checked(self, uri, allowed):
        if uri not in allowed:
            raise OperationNotSupported(uri, "Outside fixture allowlist")

    async def stat(self, uri):
        self.checked(uri, {ROOT, A, B})
        return await super().stat(uri)

    async def write(self, uri, contents, if_match):
        self.checked(uri, {A, B})
        if not isinstance(contents, TextContents) or contents.text not in {
            FIXED,
            UPDATED,
        }:
            raise OperationNotSupported(uri, "Only fixed synthetic fixture bytes")
        return await super().write(uri, contents, if_match)

    async def delete(self, uri, if_match):
        self.checked(uri, {A, B})
        return await super().delete(uri, if_match)

    async def read_directory(self, uri, cursor):
        self.checked(uri, {ROOT})
        return await super().read_directory(uri, cursor)

    async def content(self, uri):
        self.checked(uri, {A, B})
        return self._file(uri).contents.text


def instance():
    store = ConfinedStore()
    bus = InMemorySubscriptionBus()
    server = MCPServer(
        "synthetic-filesystems-strict",
        version="1",
        subscriptions=bus,
        extensions=[ResourceOperations(store, subscriptions=bus, directory_read=True)],
        log_level="ERROR",
    )

    @server.resource(A, mime_type="text/plain")
    async def fixed_core_resource() -> str:
        return await store.content(A)

    return server


def require_error(response, code, reason=None):
    status, packet = response
    err = packet["error"]
    assert err["code"] == code, (status, err)
    if reason is not None:
        assert err.get("data", {}).get("reason") == reason, err
    return err


async def raw():
    server = instance()
    app = server.streamable_http_app(
        stateless_http=True, json_response=True, max_request_body_size=4096
    )
    seq = itertools.count(1)
    async with (
        app.router.lifespan_context(app),
        httpx2.AsyncClient(
            transport=httpx2.ASGITransport(app=app), base_url="http://127.0.0.1:9431"
        ) as transport,
    ):

        async def request(method, params=None):
            headers = {
                "MCP-Protocol-Version": VER,
                "Mcp-Method": method,
                "Accept": "application/json, text/event-stream",
            }
            if method in (
                "resources/read",
                "resources/directory/read",
                "resources/stat",
                "resources/write",
                "resources/delete",
            ):
                headers["Mcp-Name"] = params["uri"]
            p = {
                **(params or {}),
                "_meta": {
                    "io.modelcontextprotocol/protocolVersion": VER,
                    "io.modelcontextprotocol/clientCapabilities": {
                        "extensions": {EXT: {}}
                    },
                },
            }
            r = await transport.post(
                "/mcp",
                json={"jsonrpc": "2.0", "id": next(seq), "method": method, "params": p},
                headers=headers,
            )
            if r.headers.get("content-type", "").startswith("text/event-stream"):
                return r.status_code, next(
                    json.loads(line[6:])
                    for line in r.text.splitlines()
                    if line.startswith("data: ") and '"id"' in line
                )
            return r.status_code, r.json()

        async def result(method, params=None):
            status, p = await request(method, params)
            assert status == 200 and p.get("result"), (status, p)
            return p["result"]

        cap = await result("server/discover")
        assert cap["capabilities"]["extensions"][EXT] == {"directoryRead": True}
        assert VER in cap["supportedVersions"]
        print(
            "PASS raw ASGI Streamable HTTP server/discover advertises provisional extension and directoryRead"
        )
        a = await result(
            "resources/write",
            {
                "uri": A,
                "contents": {"text": FIXED, "mimeType": "text/plain"},
                "ifNoneMatch": "*",
            },
        )
        first = a["revision"]
        assert a["changes"] == [{"uri": A, "effect": "created", "revision": first}]
        core = await result("resources/read", {"uri": A})
        assert core["contents"][0]["text"] == FIXED
        stats = await result("resources/stat", {"uri": A})
        assert (
            stats["revision"] == first
            and stats["resource"]["size"] == len(FIXED.encode())
            and stats["cacheScope"] == "private"
        )
        print(
            "PASS raw conditional create, Core resource read fixed bytes, extension stat size/private cache hint"
        )
        await result(
            "resources/write",
            {"uri": B, "contents": {"text": FIXED}, "ifNoneMatch": "*"},
        )
        pg = await result("resources/directory/read", {"uri": ROOT})
        pg2 = await result(
            "resources/directory/read", {"uri": ROOT, "cursor": pg["nextCursor"]}
        )
        assert [pg["resources"][0]["uri"], pg2["resources"][0]["uri"]] == [A, B]
        assert not pg2.get("nextCursor")
        print(
            "PASS raw resources/directory/read scoped two pages (fixture page size 1)"
        )
        conflict = require_error(
            await request(
                "resources/write",
                {"uri": A, "contents": {"text": FIXED}, "ifNoneMatch": "*"},
            ),
            -32010,
            "alreadyExists",
        )
        assert conflict["data"]["currentRevision"] == first
        b = await result(
            "resources/write",
            {"uri": A, "contents": {"text": UPDATED}, "ifMatch": first},
        )
        second = b["revision"]
        assert second != first and b["changes"][0]["previousRevision"] == first
        require_error(
            await request(
                "resources/write",
                {"uri": A, "contents": {"text": FIXED}, "ifMatch": first},
            ),
            -32010,
            "revisionMismatch",
        )
        require_error(
            await request("resources/delete", {"uri": A, "ifMatch": first}),
            -32010,
            "revisionMismatch",
        )
        require_error(
            await request("resources/write", {"uri": A, "contents": {"text": FIXED}}),
            -32602,
        )
        require_error(
            await request("resources/stat", {"uri": OUTSIDE}), -32011, "notSupported"
        )
        assert (await result("resources/read", {"uri": A}))["contents"][0][
            "text"
        ] == UPDATED
        print(
            "PASS raw existing create, stale write/delete, unconditional write and other synthetic root rejected; updated bytes intact"
        )
        await result("resources/delete", {"uri": A, "ifMatch": second})
        require_error(await request("resources/stat", {"uri": A}), -32602, "notFound")
        print("PASS raw conditional delete and post-delete notFound")


async def genuine_sdk():
    server = instance()
    async with (
        Client(server, mode="auto") as first,
        Client(server, mode="auto") as second,
    ):
        a, b = (
            ResourceOperationsClient(first.session),
            ResourceOperationsClient(second.session),
        )
        assert a.supported() and b.supported()
        original = await a.write(A, TextContents(text=FIXED), if_none_match="*")
        assert (await b.stat(A)).revision == original.revision
        async with second.listen(resource_subscriptions=[A]) as listen:
            changed = await a.write(
                A, TextContents(text=UPDATED), if_match=original.revision
            )
            with anyio.fail_after(2):
                assert await listen.__anext__() == ResourceUpdated(uri=A)
            try:
                await b.write(A, TextContents(text=FIXED), if_match=original.revision)
            except RevisionMismatch as e:
                assert e.current_revision == changed.revision
            else:
                raise AssertionError("stale write accepted")
            await a.delete(A, if_match=changed.revision)
            with anyio.fail_after(2):
                assert await listen.__anext__() == ResourceUpdated(uri=A)
        try:
            await b.stat(A)
        except ResourceNotFound:
            pass
        else:
            raise AssertionError("deleted item is still present")
    print(
        "PASS existing WG Python prototype client: two sessions, stale writer gets new revision, update/delete notifications"
    )
    async with Client(instance(), mode="legacy") as legacy:
        assert not ResourceOperationsClient(legacy.session).supported()
        try:
            await legacy.session.send_request(
                StatRequest(params=StatParams(uri=A)), StatResult
            )
        except MCPError as e:
            assert e.code == -32601
        else:
            raise AssertionError("legacy hook unexpectedly accepts experimental method")
    print("PASS eventual negative: legacy SDK path does not expose Resource operations")


async def main():
    print(
        datetime.now(timezone.utc).isoformat(timespec="seconds"),
        "mcp",
        version("mcp"),
        "WG",
        version("mcp-ext-filesystems"),
        "all state in local RAM",
    )
    await raw()
    await genuine_sdk()


anyio.run(main)
