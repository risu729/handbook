#!/usr/bin/env python3
"""Loopback-only synthetic compatibility; no browser/model/actions/data."""

import hashlib, json, subprocess, sys, threading
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer

VERSION = "2026-07-28"
LEGACY = "2025-11-25"
CAP_KEY = "io.modelcontextprotocol/clientCapabilities"
PROTO_KEY = "io.modelcontextprotocol/protocolVersion"
ACTION = "io.modelcontextprotocol/action-metadata"
TRUST = "io.modelcontextprotocol/trust-annotations"
INTER = "io.modelcontextprotocol/interceptors"
VAR = "io.modelcontextprotocol/server-variants"
VAR_PARAM = "io.modelcontextprotocol/server-variant"
STD_URI = "ui://synthetic-exp/standard"
VENDOR_URI = "ui://synthetic-exp/vendor"
OLD_VENDOR_URI = "ui://synthetic-exp/vendor-legacy"
EVIDENCE = b'{"classification":"SYNTHETIC_ONLY"}'
DIGEST = hashlib.sha256(EVIDENCE).hexdigest()
HTML = '<html lang="en"><title>MCP synthetic test</title><body>SAFE_UI_MARKER only. No network or script.</body></html>'
OBS = []
COMMAND_LOG = []


class Mini(BaseHTTPRequestHandler):
    def log_message(self, *args):
        pass

    def do_GET(self):
        self.send_error(405)

    def do_POST(self):
        n = int(self.headers.get("Content-Length", 0))
        if (
            self.path not in ("/mcp", "/observed/mcp", "/legacy/mcp")
            or not 0 < n < 16384
        ):
            self.send_error(400)
            return
        q = json.loads(self.rfile.read(n))
        params = q.get("params", {})
        meta = params.get("_meta", {})
        exts = meta.get(CAP_KEY, params.get("capabilities", {})).get("extensions", {})
        force = self.path == "/observed/mcp"
        legacy = self.path == "/legacy/mcp"
        name = params.get("name")
        m = q.get("method")
        obs = {
            "path": self.path,
            "method": m,
            "target": name or params.get("uri"),
            "mockAlwaysReturnsAnnotations": force,
            "headerVersion": self.headers.get("MCP-Protocol-Version"),
            "metaVersion": meta.get(PROTO_KEY),
            "targetHeader": self.headers.get("Mcp-Name"),
            "requestedAction": ACTION in exts,
            "requestedTrust": TRUST in exts,
            "requestedInterceptor": INTER in exts,
            "requestedApps": "io.modelcontextprotocol/ui" in exts,
            "requestedVariant": meta.get(VAR_PARAM),
        }
        caps = {"tools": {}, "resources": {}}
        if legacy:
            caps["experimental"] = {
                VAR: {
                    "availableVariants": [
                        {"id": "alpha", "name": "Alpha"},
                        {"id": "beta", "name": "Beta"},
                    ]
                }
            }
        else:
            caps["extensions"] = {
                INTER: {"supportedEvents": ["tools/call"]},
                ACTION: {},
                TRUST: {},
            }
        advert = {
            "serverInfo": {"name": "strict-synthetic-exp", "version": "0.0.1"},
            "capabilities": caps,
        }
        if "id" not in q:
            OBS.append(obs)
            self.send_response(202)
            self.end_headers()
            return
        out = {"jsonrpc": "2.0", "id": q["id"]}
        if m == "server/discover":
            if not legacy:
                out["result"] = dict(advert, supportedVersions=[VERSION])
            else:
                out["error"] = {"code": -32601, "message": "Legacy synthetic endpoint"}
        elif m == "initialize":
            out["result"] = dict(advert, protocolVersion=LEGACY)
        elif m == "tools/list":
            common = dict(
                readOnlyHint=True,
                destructiveHint=False,
                idempotentHint=True,
                openWorldHint=False,
            )
            names = (
                [
                    "synthetic_ok",
                    "synthetic_review_preview",
                    "synthetic_standard_ui",
                    "synthetic_vendor_ui",
                    "synthetic_legacy_vendor_ui",
                ]
                if not legacy
                else ["alpha_probe" if meta.get(VAR_PARAM) != "beta" else "beta_probe"]
            )
            rows = []
            for tool in names:
                ann = common.copy()
                if ACTION in exts or force:
                    ann[ACTION] = {
                        "inputMetadata": {
                            "destination": "local",
                            "sensitivity": "public",
                        },
                        "returnMetadata": {
                            "source": "first-party",
                            "sensitivity": "public",
                        },
                        "outcome": "benign",
                        "requiresReview": tool == "synthetic_review_preview",
                    }
                row = {
                    "name": tool,
                    "inputSchema": {
                        "type": "object",
                        "properties": {},
                        "additionalProperties": False,
                    },
                    "annotations": ann,
                }
                if tool == "synthetic_standard_ui":
                    row["_meta"] = {"ui": {"resourceUri": STD_URI}}
                if tool == "synthetic_vendor_ui":
                    row["_meta"] = {
                        "ui": {"resourceUri": VENDOR_URI},
                        "openai/ui": {"entrypoints": [{"type": "global"}]},
                    }
                if tool == "synthetic_legacy_vendor_ui":
                    row["_meta"] = {"openai/outputTemplate": OLD_VENDOR_URI}
                rows.append(row)
            obs["returnedAction"] = any(ACTION in row["annotations"] for row in rows)
            out["result"] = {"tools": rows}
            if not legacy:
                out["result"].update(
                    ttlMs=0, cacheScope="private", resultType="complete"
                )
        elif m == "tools/call" and name in (
            "synthetic_ok",
            "alpha_probe",
            "beta_probe",
        ):
            result = {
                "content": [{"type": "text", "text": "SAFE_CORE_TOY_42"}],
                "structuredContent": {"value": 42},
                "isError": False,
            }
            if not legacy:
                result["resultType"] = "complete"
            if TRUST in exts or force:
                result["_meta"] = {
                    TRUST: {
                        "sensitive": True,
                        "untrusted": True,
                        "evidenceRef": {
                            "type": "synthetic-label.v1",
                            "digest": "sha256:" + DIGEST,
                            "canonicalization": "jcs/rfc8785",
                        },
                    }
                }
            obs["returnedTrust"] = "_meta" in result
            out["result"] = result
        elif m == "resources/list":
            out["result"] = {
                "resources": [
                    {
                        "uri": x,
                        "name": x.rsplit("/", 1)[1],
                        "mimeType": "text/html;profile=mcp-app",
                    }
                    for x in (STD_URI, VENDOR_URI, OLD_VENDOR_URI)
                ],
                "ttlMs": 0,
                "cacheScope": "private",
                "resultType": "complete",
            }
        elif m == "resources/read" and params.get("uri") in (
            STD_URI,
            VENDOR_URI,
            OLD_VENDOR_URI,
        ):
            u = params["uri"]
            isvendor = u == VENDOR_URI
            resource = {
                "uri": u,
                "mimeType": "text/html;profile=mcp-app",
                "text": HTML,
                "_meta": {"ui": {"csp": {"connectDomains": [], "resourceDomains": []}}},
            }
            if isvendor:
                resource["_meta"].update(
                    {"openai/widgetDescription": "Synthetic display-only resource"}
                )
            obs["returnedVendor"] = isvendor
            out["result"] = {
                "contents": [resource],
                "ttlMs": 0,
                "cacheScope": "private",
                "resultType": "complete",
            }
        else:
            out["error"] = {
                "code": -32601,
                "message": "Not exposed by this synthetic route",
            }
        OBS.append(obs)
        data = json.dumps(out).encode()
        self.send_response(200)
        self.send_header("Content-Type", "application/json")
        self.send_header("Content-Length", str(len(data)))
        self.end_headers()
        self.wfile.write(data)


def main():
    exe = sys.argv[1]
    with ThreadingHTTPServer(("127.0.0.1", 0), Mini) as server:
        threading.Thread(target=server.serve_forever, daemon=True).start()
        host = "http://127.0.0.1:" + str(server.server_port)
        tests = [
            ("strict_catalog", "/mcp", "modern", "tools/list"),
            (
                "strict_call",
                "/mcp",
                "modern",
                "tools/call",
                "--tool-name",
                "synthetic_ok",
            ),
            ("metadata_catalog", "/observed/mcp", "modern", "tools/list"),
            (
                "metadata_call",
                "/observed/mcp",
                "modern",
                "tools/call",
                "--tool-name",
                "synthetic_ok",
            ),
            ("standard_ui", "/mcp", "modern", "resources/read", "--uri", STD_URI),
            ("openai_ui", "/mcp", "modern", "resources/read", "--uri", VENDOR_URI),
            ("interceptors_list", "/mcp", "modern", "interceptors/list"),
            ("interceptor_invoke", "/mcp", "modern", "interceptor/invoke"),
            ("legacy_variant_catalog", "/legacy/mcp", "legacy", "tools/list"),
            (
                "legacy_alpha_call",
                "/legacy/mcp",
                "legacy",
                "tools/call",
                "--tool-name",
                "alpha_probe",
            ),
            ("legacy_variant_list", "/legacy/mcp", "legacy", "variants/list"),
            (
                "legacy_variant_generic_meta",
                "/legacy/mcp",
                "legacy",
                "tools/list",
                "--metadata",
                VAR_PARAM + "=beta",
            ),
            (
                "native_app_standard",
                "/mcp",
                "modern",
                "tools/call",
                "--app-info",
                "--advertise-apps",
                "--tool-name",
                "synthetic_standard_ui",
            ),
            (
                "native_app_vendor",
                "/mcp",
                "modern",
                "tools/call",
                "--app-info",
                "--advertise-apps",
                "--tool-name",
                "synthetic_vendor_ui",
            ),
            (
                "native_app_old_vendor",
                "/mcp",
                "modern",
                "tools/call",
                "--app-info",
                "--advertise-apps",
                "--tool-name",
                "synthetic_legacy_vendor_ui",
            ),
            (
                "native_no_ui_control",
                "/mcp",
                "modern",
                "tools/call",
                "--app-info",
                "--advertise-apps",
                "--tool-name",
                "synthetic_ok",
            ),
        ]
        for label, path, era, method, *args in tests:
            start = len(OBS)
            try:
                r = subprocess.run(
                    [
                        exe,
                        "--cli",
                        host + path,
                        "--transport",
                        "http",
                        "--protocol-era",
                        era,
                        "--format",
                        "json",
                        "--method",
                        method,
                        *args,
                    ],
                    text=True,
                    capture_output=True,
                    timeout=15,
                )
                raw = r.stdout
                print(
                    "RESULT",
                    label,
                    r.returncode,
                    json.dumps(
                        {
                            "ordinary42": "SAFE_CORE_TOY_42" in raw,
                            "payload42": '"value": 42' in raw or '"value":42' in raw,
                            "action": ACTION in raw,
                            "trust": TRUST in raw,
                            "digest": DIGEST in raw,
                            "standardUi": STD_URI in raw,
                            "vendorUi": VENDOR_URI in raw,
                            "widgetDesc": "openai/widgetDescription" in raw,
                            "vendorEntrypoint": "openai/ui" in raw,
                            "alpha": "alpha_probe" in raw,
                            "beta": "beta_probe" in raw,
                            "staticUi": "SAFE_UI_MARKER" in raw,
                            "outputSnippet": (r.stderr + raw)
                            .replace(host, "LOOPBACK")
                            .strip()[:1100]
                            if r.returncode
                            else None,
                        }
                    ),
                    flush=True,
                )
            except subprocess.TimeoutExpired:
                print("RESULT", label, "timeout", flush=True)
            print("OBS", label, json.dumps(OBS[start:]), flush=True)
        server.shutdown()


if __name__ == "__main__":
    main()
