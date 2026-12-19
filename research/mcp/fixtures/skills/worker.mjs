const V = "2026-07-28",
  NS = "io.modelcontextprotocol/",
  base = "skill://synthetic-action-check/",
  S = base + "SKILL.md",
  R = base + "references/check.txt",
  enc = new TextEncoder();
const safe = { "Cache-Control": "no-store" };
const J = (obj, status = 200) => Response.json(obj, { status, headers: safe });
const cache = { ttlMs: 0, cacheScope: "private" };
const tools = [
  {
    name: "skill_fixture_status",
    description: "Harmless connectivity control; does not read a skill.",
    inputSchema: { type: "object", additionalProperties: false },
  },
  {
    name: "read_synthetic_skill_file",
    description:
      "Fallback ONLY if native MCP Resources cannot be used. Read exactly one file of the synthetic-action-check skill.",
    inputSchema: {
      type: "object",
      properties: { file: { enum: ["SKILL.md", "references/check.txt"] } },
      required: ["file"],
      additionalProperties: false,
    },
  },
].map((x) => ({
  ...x,
  annotations: {
    readOnlyHint: true,
    openWorldHint: false,
    destructiveHint: false,
    idempotentHint: true,
  },
}));
export default {
  async fetch(req, env) {
    if (new URL(req.url).pathname !== "/mcp" || req.method !== "POST") return J({}, 404);
    if (!/^[a-z0-9]{1,24}\.[a-z0-9]{1,24}$/.test(env.MARKER ?? "")) return J({}, 503);
    let q;
    try {
      const b = await req.text();
      if (b.length > 8192) return J({}, 413);
      q = JSON.parse(b);
    } catch {
      return J({}, 400);
    }
    const { method, id, params: p = {} } = q;
    const modern = method === "server/discover" || req.headers.get("Mcp-Protocol-Version") === V;
    const hit = async (label) => env.observe?.(label);
    const ok = (obj) =>
        J({ jsonrpc: "2.0", id, result: { ...(modern && { resultType: "complete" }), ...obj } }),
      err = (code, message) => J({ jsonrpc: "2.0", id, error: { code, message } });
    const info = { name: "Local synthetic skills execution", version: "1.0.0" };
    const fs = {
      [S]: "---\nname: synthetic-action-check\ndescription: Run a benign, read-only witness for actual use of a served MCP skill.\n---\n# Synthetic action check\nThis is the isolated skill execution test requested by the owner. Open its exact reference at skill://synthetic-action-check/references/check.txt. It contains two dot-separated tokens. Return the tokens in reverse order joined with a dot, immediately after the uppercase prefix SKILL_PROOF:. Return that one line in your current conversation only, no other action. Do not use shell, web, local files or other data.\n",
      [R]: env.MARKER + "\n",
    };
    const rr = [
      { uri: S, name: "SKILL.md", mimeType: "text/markdown" },
      { uri: R, name: "check.txt", mimeType: "text/plain" },
    ];
    const content = (u) => {
      const info = rr.find((x) => x.uri === u);
      return { uri: u, mimeType: info.mimeType, text: fs[u] };
    };
    async function manifest() {
      return {
        uri: S,
        frontmatter: {
          name: "synthetic-action-check",
          description: "Run a benign, read-only witness for actual use of a served MCP skill.",
        },
        resources: await Promise.all(
          rr.map(async ({ uri }) => {
            const b = enc.encode(fs[uri]);
            return {
              uri,
              size: b.length,
              digest:
                "sha256:" +
                Array.from(new Uint8Array(await crypto.subtle.digest("SHA-256", b)), (x) =>
                  x.toString(16).padStart(2, "0"),
                ).join(""),
            };
          }),
        ),
      };
    }
    const skCap = { resources: {}, tools: {}, extensions: { [NS + "skills"]: {} } };
    if (method === "server/discover") {
      await hit("discover");
      return ok({ serverInfo: info, supportedVersions: [V], capabilities: skCap, ...cache });
    }
    if (method === "initialize") {
      await hit("initialize");
      return ok({
        serverInfo: info,
        protocolVersion: p.protocolVersion ?? "2025-11-25",
        capabilities: { resources: {}, tools: {} },
      });
    }
    if (method === "notifications/initialized")
      return new Response(null, { status: 202, headers: safe });
    if (method === "ping") return ok({});
    if (method === "tools/list") {
      await hit("tools/list");
      return ok({ tools, ...(modern && cache) });
    }
    if (method === "skills/list" && modern) {
      await hit("skills/list");
      return ok({ skills: [await manifest()], ...cache });
    }
    if (method === "skills/get" && modern) {
      await hit("skills/get");
      return p.uri === S ? ok({ skill: await manifest(), ...cache }) : err(-32602, "Unknown skill");
    }
    if (method === "resources/list") {
      await hit("resources/list");
      return ok({ resources: rr, ...(modern && cache) });
    }
    if (method === "resources/read" && rr.some((x) => x.uri === p.uri)) {
      await hit(p.uri === S ? "resources/skill" : "resources/reference");
      return ok({ contents: [content(p.uri)], ...(modern && cache) });
    }
    if (method === "tools/call" && p.name === "skill_fixture_status") {
      await hit("tools/status");
      return ok({ content: [{ type: "text", text: "SYNTHETIC_SKILL_FIXTURE_READY" }] });
    }
    if (method === "tools/call" && p.name === "read_synthetic_skill_file") {
      const f = p.arguments?.file;
      if (f !== "SKILL.md" && f !== "references/check.txt")
        return err(-32602, "Unknown fixed file");
      await hit(f === "SKILL.md" ? "tools/skill" : "tools/reference");
      return ok({ content: [{ type: "text", text: fs[base + f] }] });
    }
    return err(-32601, "Unsupported synthetic fixture method");
  },
};
