const TARGET = "https://mapstools.googleapis.com/mcp";
const RPC_VERSION = "2025-06-18";

function summarizeResolution(response) {
  const outer = response?.result;
  let data = outer?.structuredContent;
  if (!Array.isArray(data?.results)) {
    for (const item of (outer?.content ?? []).slice(0, 3)) {
      if (item?.type !== "text" || typeof item.text !== "string") continue;
      try {
        const candidate = JSON.parse(item.text);
        if (Array.isArray(candidate?.results)) {
          data = candidate;
          break;
        }
      } catch {
        // An ordinary user-facing tool error is not a successful result.
      }
    }
  }
  const first = data?.results?.[0];
  const failures = data?.failedRequests ?? data?.failed_requests ?? {};
  return {
    toolError: outer?.isError === true,
    rpcError: Number.isInteger(response?.error?.code) ? response.error.code : null,
    matchCount: (data?.results ?? []).filter((x) => typeof x?.entity?.place === "string").length,
    firstPlaceIdPresent: /^places\/[A-Za-z0-9_-]+$/.test(first?.entity?.place ?? ""),
    firstConfidence: ["MEDIUM", "HIGH"].includes(first?.confidence) ? first.confidence : null,
    failedRequestedPlace: Object.hasOwn(failures, "0"),
    permissionDenied:
      outer?.content?.some((item) => item?.text === "Permission denied on the service.") ?? false,
  };
}

async function permitted(req, env) {
  const expires = Date.parse(env.PROBE_EXPIRES_UTC);
  if (
    req.method !== "POST" ||
    new URL(req.url).pathname !== "/control" ||
    !Number.isFinite(expires) ||
    Date.now() >= expires ||
    !/^X-[A-Za-z0-9-]{8,60}$/i.test(env.PROBE_HEADER_NAME ?? "")
  ) {
    return false;
  }
  const provided = req.headers.get(env.PROBE_HEADER_NAME) ?? "";
  const expected = env.PROBE_SHA256;
  if (!/^[0-9a-f]{64}$/.test(provided) || !/^[0-9a-f]{64}$/.test(expected)) {
    return false;
  }
  const digest = new Uint8Array(
    await crypto.subtle.digest("SHA-256", new TextEncoder().encode(provided)),
  );
  const expectedBytes = new Uint8Array(expected.match(/../g).map((byte) => parseInt(byte, 16)));
  let difference = 0;
  for (let i = 0; i < digest.length; i++) difference |= digest[i] ^ expectedBytes[i];
  return difference === 0;
}

const RPCS = Object.freeze({
  catalog: { method: "tools/list", params: {} },
  resolveTokyo: {
    method: "tools/call",
    params: {
      name: "resolve_names",
      arguments: { queries: [{ text: "Tokyo Station" }], regionCode: "JP" },
    },
  },
});

async function request(binding, fixture) {
  if (!Object.hasOwn(RPCS, fixture)) throw new Error("Unknown fixed probe");
  const rpc = RPCS[fixture];
  const response = await binding.fetch(TARGET, {
    method: "POST",
    redirect: "manual",
    headers: {
      "Content-Type": "application/json",
      Accept: "application/json, text/event-stream",
      "MCP-Protocol-Version": RPC_VERSION,
    },
    body: JSON.stringify({ jsonrpc: "2.0", id: 1, ...rpc }),
  });
  if (!response.headers.get("Content-Type")?.startsWith("application/json")) {
    await response.body?.cancel();
    return { http: response.status, result: { unknownContentType: true } };
  }
  return { http: response.status, result: await response.json() };
}

export default {
  async fetch(req, env) {
    if (!(await permitted(req, env))) return new Response(null, { status: 404 });
    const headers = { "Cache-Control": "no-store" };
    try {
      const list = await request(env.MAPS, "catalog");
      if (
        list.http !== 200 ||
        !list.result?.result?.tools?.some((t) => t?.name === "resolve_names")
      ) {
        return Response.json(
          { phase: "tools/list", http: list.http, hasResolveNames: false },
          { headers },
        );
      }
      const call = await request(env.MAPS, "resolveTokyo");
      return Response.json(
        {
          phase: "tools/call",
          listHttp: list.http,
          callHttp: call.http,
          ...summarizeResolution(call.result),
        },
        { headers },
      );
    } catch (e) {
      return Response.json(
        {
          phase: "binding",
          error: String(e?.message ?? "").match(/gcp_[a-z_]+/)?.[0] ?? "binding_failed",
        },
        { headers },
      );
    }
  },
};
