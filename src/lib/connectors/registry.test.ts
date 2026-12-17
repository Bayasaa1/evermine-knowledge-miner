import { describe, test } from "node:test";
import assert from "node:assert/strict";
import type { ConnectorExecutionRecord } from "@/lib/connectors-db.server";
import {
  buildConnectorAuthHeaders,
  executeResolvedTool,
  resolveAvailableTools,
  safeConnectorFetch,
} from "./registry";

const makeConnector = (
  overrides: Partial<ConnectorExecutionRecord> = {},
): ConnectorExecutionRecord => ({
  id: "11111111-1111-4111-8111-111111111111",
  userId: "22222222-2222-4222-8222-222222222222",
  kind: "webhook",
  name: "Team Hook",
  endpointUrl: "https://hooks.example.com/notify",
  authType: "bearer",
  authHeaderName: null,
  authSecret: "tok-live-123456",
  autoApprove: false,
  allowedTools: [],
  enabled: true,
  ...overrides,
});

describe("connectors/registry", () => {
  test("classifies built-in Evermind tools and marks webhook.post non-readOnly", () => {
    const tools = resolveAvailableTools([makeConnector()]);
    const internal = tools.filter((t) => t.kind === "evermind_internal");
    assert.equal(internal.length, 11);
    assert.equal(internal.filter((t) => t.tool.readOnly).length, 9);

    const webhookGet = tools.find((t) => t.tool.name === "webhook.get");
    const webhookPost = tools.find((t) => t.tool.name === "webhook.post");
    assert.equal(webhookGet?.tool.readOnly, true);
    assert.equal(webhookPost?.tool.readOnly, false);
  });

  test("builds bearer and custom headers only when configured", () => {
    assert.deepEqual(buildConnectorAuthHeaders(makeConnector()), {
      Authorization: "Bearer tok-live-123456",
    });
    assert.deepEqual(
      buildConnectorAuthHeaders(
        makeConnector({ authType: "header", authHeaderName: "X-Hook-Key" }),
      ),
      {
        "X-Hook-Key": "tok-live-123456",
      },
    );
    assert.deepEqual(buildConnectorAuthHeaders(makeConnector({ authType: "none" })), {});
  });

  test("blocks private IPs and strips auth headers on cross-origin redirects", async () => {
    await assert.rejects(
      () => safeConnectorFetch("https://127.0.0.1/secret", { method: "GET" }),
      /unsafe/i,
    );

    const seenAuth: Array<string | null> = [];
    let calls = 0;
    const mockFetch: typeof fetch = (async (_input, init) => {
      calls += 1;
      const h = new Headers(init?.headers);
      seenAuth.push(h.get("authorization"));
      if (calls === 1) {
        return new Response(null, {
          status: 302,
          headers: { location: "https://other.example.org/final" },
        });
      }
      return new Response(JSON.stringify({ ok: true }), {
        status: 200,
        headers: { "content-type": "application/json" },
      });
    }) as typeof fetch;

    const res = await safeConnectorFetch(
      "https://hooks.example.com/start",
      { method: "GET", headers: { Authorization: "Bearer secret-123" } },
      { allowAuthHeader: true, fetchImpl: mockFetch },
    );
    assert.equal(res.status, 200);
    assert.deepEqual(seenAuth, ["Bearer secret-123", null]);
  });

  test("enforces web_allowlist host pinning", async () => {
    const webConn = makeConnector({
      kind: "web_allowlist",
      endpointUrl: "https://docs.example.com/guide",
    });
    const res = await executeResolvedTool(webConn.userId, [webConn], webConn.id, "web.read_page", {
      url: "https://evil.example.org/phish",
    });
    assert.equal(res.ok, false);
    assert.ok(res.error?.includes("outside connector host"));
  });
});
