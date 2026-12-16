import { describe, test } from "node:test";
import assert from "node:assert/strict";
import {
  CONNECTOR_COPY,
  EMPTY_CONNECTOR_DRAFT,
  buildConnectorPayload,
  formatConnectorStatus,
  isValidPublicHttpsUrl,
  validateConnectorDraft,
} from "./connectors-hub";

describe("connectors-hub", () => {
  test("EN, MN, and KO copy tables share identical keys", () => {
    const enKeys = Object.keys(CONNECTOR_COPY.en).sort();
    assert.deepEqual(Object.keys(CONNECTOR_COPY.mn).sort(), enKeys);
    assert.deepEqual(Object.keys(CONNECTOR_COPY.ko).sort(), enKeys);
  });

  test("validates public HTTPS connector URLs and blocks private/localhost endpoints", () => {
    assert.equal(isValidPublicHttpsUrl("https://mcp.example.com/rpc"), true);
    assert.equal(isValidPublicHttpsUrl("http://mcp.example.com/rpc"), false);
    assert.equal(isValidPublicHttpsUrl("https://localhost:8080/mcp"), false);
    assert.equal(isValidPublicHttpsUrl("https://127.0.0.1/mcp"), false);
    assert.equal(isValidPublicHttpsUrl("https://192.168.1.10/mcp"), false);
    assert.equal(isValidPublicHttpsUrl("https://user:pass@example.com"), false);
  });

  test("validates draft and preserves masked secret when editing with blank authSecret", () => {
    assert.ok(validateConnectorDraft(EMPTY_CONNECTOR_DRAFT, "en"));
    assert.equal(
      validateConnectorDraft(
        {
          ...EMPTY_CONNECTOR_DRAFT,
          name: "My MCP",
          endpointUrl: "https://mcp.example.com/rpc",
        },
        "mn",
      ),
      null,
    );

    const updateKeepingSecret = buildConnectorPayload(
      {
        name: "My MCP",
        kind: "mcp_server",
        endpointUrl: "https://mcp.example.com/rpc",
        authType: "bearer",
        authHeaderName: "X-API-Key",
        authSecret: "",
      },
      "11111111-1111-4111-8111-111111111111",
    );
    assert.equal("authSecret" in updateKeepingSecret, false);

    const createWithSecret = buildConnectorPayload({
      name: "My Hook",
      kind: "webhook",
      endpointUrl: "https://hooks.example.com/run",
      authType: "header",
      authHeaderName: "X-Hook-Token",
      authSecret: "tok-123456",
    });
    assert.equal(createWithSecret.action, "create");
    assert.equal(createWithSecret.authSecret, "tok-123456");
    assert.equal(createWithSecret.authHeaderName, "X-Hook-Token");
  });

  test("formats connector health status cleanly in EN/MN/KO", () => {
    assert.equal(formatConnectorStatus({ lastStatus: "ok" }, "mn").tone, "ok");
    assert.equal(formatConnectorStatus({ lastStatus: "error" }, "ko").tone, "error");
    assert.equal(formatConnectorStatus({ lastStatus: "untested" }, "en").tone, "muted");
  });
});
