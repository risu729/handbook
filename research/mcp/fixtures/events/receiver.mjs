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
    const p = new URL(req.url).pathname;
    if (p !== "/callback" && p !== "/observed") return new Response(null, { status: 404 });
    return env.TEST_STATE.get(env.TEST_STATE.idFromName("isolated-fixture")).fetch(req);
  },
};
export class State {
  constructor(ctx, env) {
    this.ctx = ctx;
    this.env = env;
  }
  async fetch(req) {
    const p = new URL(req.url).pathname;
    const stat = (await this.ctx.storage.get("stat")) || {
      verification: 0,
      attempts: 0,
      events: 0,
      terminated: 0,
    };
    if (p === "/observed") {
      if (
        req.method !== "GET" ||
        !same(req.headers.get("Authorization"), "Bearer " + this.env.FIXTURE_ACCESS)
      )
        return new Response(null, { status: 401 });
      return json(stat);
    }
    if (req.method !== "POST" || req.headers.get("Content-Type") !== "application/json")
      return new Response(null, { status: 405 });
    const id = req.headers.get("webhook-id"),
      ts = req.headers.get("webhook-timestamp"),
      sid = req.headers.get("x-mcp-subscription-id"),
      signature = req.headers.get("webhook-signature");
    if (
      !id ||
      id.length > 120 ||
      !sid ||
      sid.length > 120 ||
      !ts ||
      !/^\d{10}$/.test(ts) ||
      Math.abs(Date.now() / 1000 - Number(ts)) > 300 ||
      !signature?.startsWith("v1,")
    )
      return new Response(null, { status: 401 });
    const raw = await req.text();
    if (raw.length > 1024) return new Response(null, { status: 413 });
    try {
      if (
        !(await crypto.subtle.verify(
          "HMAC",
          await signKey(this.env.FIXTURE_SIGNING),
          bytes64(signature.slice(3)),
          bytes(id + "." + ts + "." + raw),
        ))
      )
        return new Response(null, { status: 401 });
    } catch {
      return new Response(null, { status: 401 });
    }
    const body = JSON.parse(raw);
    if (
      body.type === "verification" &&
      typeof body.challenge === "string" &&
      id.startsWith("msg_verification_")
    ) {
      stat.verification++;
      await this.ctx.storage.put("stat", stat);
      await this.ctx.storage.setAlarm(Date.now() + 600000);
      return json({ challenge: body.challenge });
    }
    if (body.type === "terminated" && id.startsWith("msg_terminated_")) {
      stat.terminated++;
      await this.ctx.storage.put("stat", stat);
      return new Response(null, { status: 204 });
    }
    if (body.eventId !== id || body.name !== name || body.data?.marker !== marker)
      return new Response(null, { status: 400 });
    stat.attempts++;
    let prior = await this.ctx.storage.get("one_id");
    if (prior?.id !== id) {
      await this.ctx.storage.put("one_id", { id, accepted: false });
      await this.ctx.storage.put("stat", stat);
      return new Response(null, { status: 503 });
    }
    if (!prior.accepted) {
      stat.events++;
      await this.ctx.storage.put("one_id", { id, accepted: true });
    }
    await this.ctx.storage.put("stat", stat);
    return new Response(null, { status: 204 });
  }
  async alarm() {
    await this.ctx.storage.deleteAll();
  }
}
