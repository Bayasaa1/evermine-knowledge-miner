import { test } from "node:test";
import assert from "node:assert/strict";
import { createHmac } from "node:crypto";
import { connectorHealthPatch, type ConnectorExecutionRecord } from "./connectors-db.server";
import { runConnectorDiagnostic } from "./connectors/diagnostic.server";
import {
  CONNECTOR_PRESETS,
  HMAC_SIGNATURE_HEADER,
  HMAC_TIMESTAMP_HEADER,
  isHmacSignatureHeader,
} from "./connectors/presets";
import { signWebhookPayload } from "./connectors/webhook";
import {
  buildConnectorAuthHeaders,
  executeResolvedTool,
  testConnectorConnection,
} from "./connectors/registry";
const id = "11111111-1111-4111-8111-111111111111",
  userId = "22222222-2222-4222-8222-222222222222",
  secret = "secret-token";
const hook: ConnectorExecutionRecord = {
  id,
  userId,
  name: "hook",
  kind: "webhook",
  endpointUrl: "https://example.org/",
  authType: "header",
  authHeaderName: HMAC_SIGNATURE_HEADER,
  authSecret: secret,
  enabled: true,
  autoApprove: false,
  allowedTools: [],
};
const fast = { sleep: async () => {} };
test("preset auth and signing aliases", () => {
  assert.deepEqual(
    CONNECTOR_PRESETS.map((p) => [p.id, p.authType]),
    [
      ["notion_mcp", "bearer"],
      ["slack_discord_webhook", "header"],
      ["generic_mcp", "bearer"],
      ["docs_allowlist", "none"],
      ["sheets_mcp", "bearer"],
      ["figma_mcp", "bearer"],
      ["github_linear_mcp", "bearer"],
      ["automation_mcp", "bearer"],
      ["drive_mcp", "bearer"],
      ["office_mcp", "bearer"],
      ["adobe_mcp", "bearer"],
      ["autocad_mcp", "bearer"],
      ["web_mcp", "bearer"],
      ["deploy_mcp", "bearer"],
    ],
  );
  assert.equal(CONNECTOR_PRESETS[1]?.hmacSigning, true);
  for (const name of [
    HMAC_SIGNATURE_HEADER,
    "X-Evermind-Signature-256",
    "X-Hub-Signature-256",
    "x-signature-256",
  ])
    assert.ok(isHmacSignatureHeader(name));
  assert.equal(isHmacSignatureHeader("X-Key"), false);
  assert.deepEqual(buildConnectorAuthHeaders({ ...hook, authHeaderName: "X-Key" }), {
    "X-Key": secret,
  });
  assert.deepEqual(buildConnectorAuthHeaders(hook), {});
});
test("sign exact wire body including empty reads", async () => {
  const expected = (time: string, body: string) =>
    "sha256=" +
    createHmac("sha256", secret)
      .update(time + "." + body)
      .digest("hex");
  assert.equal(await signWebhookPayload(secret, "123", "abc"), expected("123", "abc"));
  const methods: string[] = [];
  const fetchImpl = (async (_url: unknown, init?: RequestInit) => {
    const h = new Headers(init?.headers),
      time = h.get(HMAC_TIMESTAMP_HEADER);
    assert.ok(time && /^\d+$/.test(time));
    assert.equal(h.get(HMAC_SIGNATURE_HEADER), expected(time, String(init?.body ?? "")));
    assert.ok(!JSON.stringify([...h]).includes(secret));
    methods.push(String(init?.method));
    return new Response("ok");
  }) as typeof fetch;
  for (const tool of ["webhook.post", "webhook.get"])
    assert.ok(
      (await executeResolvedTool(userId, [hook], id, tool, { payload: { a: "?" } }, fetchImpl)).ok,
    );
  assert.ok((await testConnectorConnection(hook, fetchImpl)).ok);
  assert.deepEqual(methods, ["POST", "GET", "GET"]);
});
for (const [kind, name, readOnly] of [
  ["webhook", "webhook.get", true],
  ["web_allowlist", "web.read_page", true],
  ["webhook", "webhook.post", false],
  ["mcp_server", "read", true],
  ["mcp_server", "write", false],
  ["mcp_server", "unknown", false],
] as const) {
  test("retry policy " + name, async () => {
    let calls = 0;
    const fetchImpl = (async (_url: unknown, init?: RequestInit) => {
      if (String(init?.body).includes("initialize")) return Response.json({ result: {} });
      calls++;
      if (calls === 1) throw new TypeError("fetch failed");
      return new Response("", { status: 503 });
    }) as typeof fetch;
    const result = await executeResolvedTool(
      userId,
      [
        {
          ...hook,
          kind,
          allowedTools: name === "unknown" ? [] : [{ name, description: "", readOnly }],
        },
      ],
      id,
      name,
      {},
      fetchImpl,
    );
    assert.equal(result.ok, false);
    assert.equal(calls, readOnly ? 3 : 1);
  });
}
test("probe limits and classification", async () => {
  for (const [status, code] of [
    [401, "AUTH_FAILED"],
    [403, "AUTH_FAILED"],
    [400, "HTTP_ERROR"],
    [404, "HTTP_ERROR"],
    [429, "RATE_LIMITED"],
    [408, "TIMEOUT"],
  ] as const) {
    let calls = 0;
    const delays: number[] = [];
    const result = await testConnectorConnection(
      hook,
      (async () => {
        calls++;
        return new Response(null, { status });
      }) as typeof fetch,
      {
        sleep: async (ms) => {
          delays.push(ms);
        },
      },
    );
    assert.equal(result.errorCode, code);
    const transient = status === 429 || status === 408;
    assert.equal(calls, transient ? 3 : 1);
    assert.deepEqual(delays, transient ? [150, 300] : []);
  }
  let calls = 0;
  const stalled = (async () => {
    calls++;
    return new Promise<Response>(() => {});
  }) as typeof fetch;
  assert.equal(
    (await testConnectorConnection({ ...hook, endpointUrl: "https://127.0.0.1/" }, stalled, fast))
      .errorCode,
    "SSRF_BLOCKED",
  );
  assert.equal(calls, 0);
  assert.equal(
    (await testConnectorConnection(hook, stalled, { ...fast, timeoutMs: 5 })).errorCode,
    "TIMEOUT",
  );
  assert.equal(calls, 3);
});
test("MCP discovery retries list and redacts RPC errors", async () => {
  let lists = 0;
  const result = await testConnectorConnection(
    { ...hook, kind: "mcp_server" },
    (async (_url: unknown, init?: RequestInit) => {
      if (String(init?.body).includes("initialize")) return Response.json({ result: {} });
      if (++lists < 3) return new Response(null, { status: 503 });
      return Response.json({ error: { message: "echo " + secret } });
    }) as typeof fetch,
    fast,
  );
  assert.equal(lists, 3);
  assert.equal(result.errorCode, "MCP_ERROR");
  assert.match(result.error ?? "", /\[REDACTED\]/);
  assert.ok(!JSON.stringify(result).includes(secret));
});
test("shared handler scopes lookup and records timestamp, status and tools", async () => {
  for (const ok of [true, false]) {
    let saved = false;
    const response = await runConnectorDiagnostic(
      userId,
      ok ? { connectorId: id } : { id },
      {
        getConnectorForExecution: async (u, i) => {
          assert.deepEqual([u, i], [userId, id]);
          return hook;
        },
        recordConnectorHealth: async (u, i, status, error, tools) => {
          assert.deepEqual([u, i], [userId, id]);
          const patch = connectorHealthPatch(status, error, tools);
          assert.equal(patch.last_status, ok ? "ok" : "error");
          assert.ok(Date.parse(patch.last_tested_at ?? ""));
          assert.equal(Boolean(patch.allowed_tools), ok);
          assert.equal(patch.last_error, ok ? null : "echo [REDACTED]");
          saved = true;
          return null;
        },
      },
      (async () => {
        if (!ok) throw new Error("echo " + secret);
        return new Response("ok");
      }) as typeof fetch,
    );
    assert.ok(saved);
    const result = (await response.json()) as {
      latencyMs: number;
      toolCount: number;
      tools: unknown[];
    };
    assert.ok(result.latencyMs >= 0);
    assert.equal(result.toolCount, result.tools.length);
    assert.equal(result.toolCount, ok ? 2 : 0);
    assert.ok(!JSON.stringify(result).includes(secret));
  }
});
