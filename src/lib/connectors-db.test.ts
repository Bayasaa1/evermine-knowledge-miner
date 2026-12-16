import { describe, test } from "node:test";
import assert from "node:assert/strict";
import {
  maskConnectorSecret,
  normalizeAuthType,
  normalizeConnectorKind,
  parseConnectorTools,
  toConnectorView,
  validateEndpointUrl,
  validateHeaderName,
} from "./connectors-db.server";

describe("connectors-db.server", () => {
  test("masks secrets and never exposes raw auth_secret in ConnectorView", () => {
    assert.equal(maskConnectorSecret(null), null);
    assert.equal(maskConnectorSecret(""), null);
    assert.equal(maskConnectorSecret("abc"), "••••");
    assert.equal(maskConnectorSecret("sk-super-secret-9876"), "••••9876");

    const view = toConnectorView({
      id: "11111111-1111-4111-8111-111111111111",
      user_id: "22222222-2222-4222-8222-222222222222",
      kind: "mcp_server",
      name: "My MCP",
      endpoint_url: "https://mcp.example.com/rpc",
      auth_type: "bearer",
      auth_header_name: null,
      auth_secret: "secret-token-xyz9",
      allowed_tools: [{ name: "search", description: "Search docs", readOnly: true }],
      enabled: true,
      last_tested_at: null,
      last_status: "ok",
      last_error: null,
      created_at: "2026-12-16T00:00:00Z",
      updated_at: "2026-12-16T00:00:00Z",
    });

    assert.equal(view.hasSecret, true);
    assert.equal(view.secretMask, "••••xyz9");
    assert.equal(JSON.stringify(view).includes("secret-token-xyz9"), false);
    assert.equal(view.allowedTools.length, 1);
    assert.equal(view.allowedTools[0]?.readOnly, true);
  });

  test("rejects empty, HTTP, localhost, and private-network connector URLs", () => {
    assert.throws(() => validateEndpointUrl(""));
    assert.throws(() => validateEndpointUrl("http://example.com/hook"));
    assert.throws(() => validateEndpointUrl("https://localhost:3000/mcp"));
    assert.throws(() => validateEndpointUrl("https://127.0.0.1/mcp"));
    assert.throws(() => validateEndpointUrl("https://169.254.169.254/latest"));
    assert.throws(() => validateEndpointUrl("https://10.0.0.5/mcp"));
    assert.throws(() => validateEndpointUrl("https://user:pass@example.com/mcp"));
    assert.equal(validateEndpointUrl("https://api.example.com/mcp"), "https://api.example.com/mcp");
  });

  test("validates custom header names and rejects forbidden transport headers", () => {
    assert.equal(validateHeaderName("X-Api-Key"), "X-Api-Key");
    assert.throws(() => validateHeaderName("Host"));
    assert.throws(() => validateHeaderName("Cookie"));
    assert.throws(() => validateHeaderName("Bad Header\r\n"));
  });

  test("normalizes connector kinds, auth types, and tool lists", () => {
    assert.equal(normalizeConnectorKind("mcp_server"), "mcp_server");
    assert.equal(normalizeConnectorKind("webhook"), "webhook");
    assert.throws(() => normalizeConnectorKind("shell"));
    assert.equal(normalizeAuthType("header"), "header");
    assert.throws(() => normalizeAuthType("basic"));

    const tools = parseConnectorTools([
      { name: "read_data", description: "Read", readOnly: true },
      { name: "write_data", description: "Write" },
      { description: "missing name" },
    ]);
    assert.equal(tools.length, 2);
    assert.equal(tools[0]?.readOnly, true);
    assert.equal(tools[1]?.readOnly, false);
  });
});
