const ns = "io.modelcontextprotocol/";
const v = "2026-07-28",
  name = "synthetic.webhook",
  marker = "SYNTHETIC_MCP_SIGNED_EVENT";
const callback = "https://events.example.invalid/callback";
const empty = { type: "object", properties: {}, additionalProperties: false };
const bytes = (s) => new TextEncoder().encode(s);
const bytes64 = (s) => Uint8Array.from(atob(s), (c) => c.charCodeAt(0));
const b64 = (a) => btoa(String.fromCharCode(...new Uint8Array(a)));
function same(a, b) {
  if (typeof a !== "string" || typeof b !== "string" || a.length !== b.length) return false;
  let x = 0;
  for (let i = 0; i < a.length; i++) x |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return x === 0;
}
const signKey = (secret) =>
  crypto.subtle.importKey(
    "raw",
    bytes64(secret.slice(6)),
    { name: "HMAC", hash: "SHA-256" },
    false,
    ["sign", "verify"],
  );
function json(obj, status = 200) {
  return Response.json(obj, {
    status,
    headers: { "Cache-Control": "no-store", "Mcp-Protocol-Version": v },
  });
}

export default {
  fetch(req, env) {
    if (!env.FIXTURE_ACCESS || !env.FIXTURE_SIGNING) return new Response(null, { status: 404 });
    let p = new URL(req.url).pathname;
    if (p !== "/mcp" && p !== "/emit" && p !== "/terminate")
      return new Response(null, { status: 404 });
    if (
      !same(req.headers.get("Authorization"), "Bearer " + env.FIXTURE_ACCESS) &&
      !(
        p === "/mcp" &&
        env.PORTAL_ACCESS &&
        same(req.headers.get("Authorization"), "Bearer " + env.PORTAL_ACCESS)
      )
    )
      return new Response(null, { status: 401 });
    if (req.method !== "POST") return new Response(null, { status: 405 });
    return env.TEST_STATE.get(env.TEST_STATE.idFromName("isolated-fixture")).fetch(req);
  },
};
export class State {
  constructor(ctx, env) {
    this.ctx = ctx;
    this.env = env;
  }
  async delivery(id, body, webhookId) {
    const raw = JSON.stringify(body),
      now = String(Math.floor(Date.now() / 1000));
    const signature = b64(
      await crypto.subtle.sign(
        "HMAC",
        await signKey(this.env.FIXTURE_SIGNING),
        bytes(webhookId + "." + now + "." + raw),
      ),
    );
    return this.env.RECEIVER.fetch(callback, {
      method: "POST",
      redirect: "error",
      signal: AbortSignal.timeout(6000),
      headers: {
        "User-Agent": "Example-Synthetic-Events-Worker/1.0",
        "Content-Type": "application/json",
        "webhook-id": webhookId,
        "webhook-timestamp": now,
        "webhook-signature": "v1," + signature,
        "X-MCP-Subscription-Id": id,
      },
      body: raw,
    });
  }
  async fetch(req) {
    const p = new URL(req.url).pathname;
    if (p === "/emit" || p === "/terminate") {
      const sub = await this.ctx.storage.get("sub");
      if (!sub || Date.now() >= sub.expires) return json({ delivered: false });
      if (p === "/terminate") {
        await this.ctx.storage.delete("sub");
        const r = await this.delivery(
          sub.id,
          {
            type: "terminated",
            error: {
              code: -32024,
              message: "Synthetic termination",
              data: { reason: "test-fixture" },
            },
          },
          "msg_terminated_" + crypto.randomUUID(),
        );
        return json({ delivered: r.ok });
      }
      const eventId = "synthetic-" + crypto.randomUUID();
      const payload = {
        eventId,
        name,
        timestamp: new Date().toISOString(),
        data: { marker },
        cursor: null,
      };
      let r = await this.delivery(sub.id, payload, eventId),
        retried = false;
      if (r.status === 503 || r.status === 425) {
        await new Promise((resolve) => setTimeout(resolve, 1100));
        r = await this.delivery(sub.id, payload, eventId);
        retried = true;
      }
      return json({ delivered: r.ok, retried, eventId });
    }
    const body = await req.json(),
      id = body.id,
      m = body.method,
      pa = body.params || {},
      mt = pa._meta || {};
    const ok = (o) => json({ jsonrpc: "2.0", id, result: { resultType: "complete", ...o } });
    const err = (code, message, status = 400, data) =>
      json({ jsonrpc: "2.0", id, error: { code, message, ...(data ? { data } : {}) } }, status);
    const wire = req.headers.get("mcp-protocol-version"),
      modern = mt[ns + "protocolVersion"];
    if ((wire && wire !== v) || (modern && modern !== v) || m === "initialize")
      return err(-32022, "Unsupported protocol version", 400, {
        supported: [v],
        requested: wire || modern || body.params?.protocolVersion || null,
      });
    if (
      (m !== "server/discover" && (!wire || !modern)) ||
      (req.headers.get("mcp-method") && req.headers.get("mcp-method") !== m)
    )
      return err(-32020, "Protocol/header mismatch");
    if (m === "server/discover")
      return ok({
        supportedVersions: [v],
        protocolVersion: v,
        ttlMs: 0,
        cacheScope: "private",
        _meta: {
          [ns + "serverInfo"]: { name: "synthetic-events-webhook-fixture", version: "1.0" },
        },
        capabilities: {
          tools: { listChanged: false },
          extensions: { [ns + "events"]: { listChanged: true } },
        },
      });
    if (m === "tools/list")
      return ok({
        ttlMs: 0,
        cacheScope: "private",
        tools: [
          {
            name: "read_marker",
            description: "Return an inert marker for connectivity.",
            inputSchema: empty,
          },
        ],
      });
    if (m === "tools/call" && pa.name === "read_marker")
      return ok({ content: [{ type: "text", text: "SYNTHETIC_WEBHOOK_CONNECTIVITY_OK" }] });
    if (m === "prompts/list") return ok({ ttlMs: 0, cacheScope: "private", prompts: [] });
    if (m === "resources/list") return ok({ ttlMs: 0, cacheScope: "private", resources: [] });
    if (m === "subscriptions/listen") {
      const honor = pa.notifications?.eventsListChanged === true;
      const meta = { [ns + "subscriptionId"]: id };
      const frame = (q) => "data: " + JSON.stringify(q) + "\n\n";
      const acknowledgement = {
        jsonrpc: "2.0",
        method: "notifications/subscriptions/acknowledged",
        params: { notifications: honor ? { eventsListChanged: true } : {}, _meta: meta },
      };
      const occurrence = {
        jsonrpc: "2.0",
        method: "notifications/events/list_changed",
        params: { _meta: meta },
      };
      const final = { jsonrpc: "2.0", id, result: { resultType: "complete", _meta: meta } };
      if (honor) {
        const rev = (await this.ctx.storage.get("revision")) || 0;
        await this.ctx.storage.put("revision", rev + 1);
      }
      return new Response(
        frame(acknowledgement) + (honor ? frame(occurrence) : "") + frame(final),
        {
          headers: {
            "Content-Type": "text/event-stream",
            "Cache-Control": "no-store",
            "Mcp-Protocol-Version": v,
          },
        },
      );
    }
    const revision = (await this.ctx.storage.get("revision")) || 0;
    if (m === "events/list")
      return ok({
        ttlMs: 0,
        cacheScope: "private",
        events: [
          {
            name,
            title: "Synthetic signed event",
            description: "Fixed marker; synthetic catalog revision " + revision,
            inputSchema: empty,
            payloadSchema: {
              type: "object",
              properties: { marker: { const: marker } },
              required: ["marker"],
              additionalProperties: false,
            },
            delivery: ["webhook"],
          },
        ],
      });
    if (m !== "events/subscribe" && m !== "events/unsubscribe")
      return err(-32601, "Method not offered", 404);
    if (req.headers.get("mcp-name") !== pa.name) return err(-32020, "Event name header mismatch");
    if (pa.name !== name) return err(-32023, "Unknown synthetic event");
    if (
      pa.delivery?.url !== callback ||
      !pa.arguments ||
      typeof pa.arguments !== "object" ||
      Array.isArray(pa.arguments) ||
      Object.keys(pa.arguments).length !== 0
    )
      return err(-32602, "Fixture accepts one fixed own callback and empty filter only");
    if (m === "events/unsubscribe") {
      await this.ctx.storage.delete("sub");
      return ok({});
    }
    const sub = await this.ctx.storage.get("sub"),
      active = sub && sub.expires > Date.now(),
      ttl = Number(pa.ttlMs ?? 60000);
    if (
      !same(pa.delivery.secret, this.env.FIXTURE_SIGNING) ||
      pa.delivery.mode !== "webhook" ||
      !Number.isInteger(ttl) ||
      ttl < 5000 ||
      ttl > 120000
    )
      return err(-32602, "Invalid webhook fixture grant");
    const internalId =
      "sub_" +
      b64(
        await crypto.subtle.digest(
          "SHA-256",
          bytes("synthetic-fixture-principal|" + callback + "|" + name + "|{}"),
        ),
      )
        .replace(/[+/=]/g, "")
        .slice(0, 24);
    if (!active) {
      const challenge = crypto.randomUUID();
      let response;
      try {
        response = await this.delivery(
          internalId,
          { type: "verification", challenge },
          "msg_verification_" + crypto.randomUUID(),
        );
      } catch {
        return err(-32027, "Synthetic receiver not reached", 400, { reason: "timeout" });
      }
      let ans;
      try {
        ans = await response.json();
      } catch {}
      if (!response.ok || !same(ans?.challenge, challenge))
        return err(-32027, "Synthetic receiver did not echo challenge", 400, {
          reason: "challenge_failed",
        });
    }
    const expires = Date.now() + ttl;
    await this.ctx.storage.put("sub", { id: internalId, expires });
    await this.ctx.storage.setAlarm(expires);
    return ok({
      id: internalId,
      refreshBefore: new Date(expires).toISOString(),
      cursor: null,
      truncated: false,
      ...(active ? { deliveryStatus: { active: true } } : {}),
    });
  }
  async alarm() {
    const sub = await this.ctx.storage.get("sub");
    if (sub && sub.expires <= Date.now()) await this.ctx.storage.delete("sub");
  }
}
