import { describe, test } from "node:test";
import assert from "node:assert/strict";
import {
  CONNECTOR_COPY,
  EMPTY_CONNECTOR_DRAFT,
  buildConnectorPayload,
  claimWriteLock,
  deriveConnectorHealth,
  draftFromPreset,
  formatConnectorStatus,
  formatDiagnosticError,
  isHmacDraft,
  isValidPublicHttpsUrl,
  releaseWriteLock,
  validateConnectorDraft,
} from "./connectors-hub";
import { CONNECTOR_PRESETS } from "@/lib/connectors/presets";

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

  test("EN, MN, and KO nested copy maps (presets, authTypes, errorCodes) share identical keys", () => {
    for (const group of ["kinds", "authTypes", "presetDesc", "errorCodes"] as const) {
      const enKeys = Object.keys(CONNECTOR_COPY.en[group]).sort();
      assert.deepEqual(Object.keys(CONNECTOR_COPY.mn[group]).sort(), enKeys);
      assert.deepEqual(Object.keys(CONNECTOR_COPY.ko[group]).sort(), enKeys);
    }
  });

  test("builds prefilled drafts from all presets including HMAC webhook and autoApprove flag", () => {
    assert.equal(CONNECTOR_PRESETS.length, 14);
    for (const preset of CONNECTOR_PRESETS) {
      const draft = draftFromPreset(preset);
      assert.equal(draft.name, preset.name);
      assert.equal(draft.kind, preset.kind);
      assert.equal(draft.authType, preset.authType);
      assert.equal(draft.endpointUrl, "");
      assert.equal(draft.autoApprove, false);
      if (preset.hmacSigning) {
        assert.equal(isHmacDraft(draft), true);
      } else {
        assert.equal(isHmacDraft(draft), false);
      }
    }
    const trustedPayload = buildConnectorPayload({
      name: "Trusted Sheets",
      kind: "mcp_server",
      endpointUrl: "https://mcp.zapier.com/api/mcp/s/abc/mcp",
      authType: "bearer",
      authHeaderName: "X-API-Key",
      authSecret: "secret-1234",
      autoApprove: true,
    });
    assert.equal(trustedPayload.autoApprove, true);
  });

  test("normalizes diagnostic error codes across EN/MN/KO", () => {
    assert.equal(
      formatDiagnosticError("SSRF_BLOCKED", "raw", "en"),
      CONNECTOR_COPY.en.errorCodes.SSRF_BLOCKED,
    );
    assert.equal(
      formatDiagnosticError("TIMEOUT", "raw", "mn"),
      CONNECTOR_COPY.mn.errorCodes.TIMEOUT,
    );
    assert.equal(
      formatDiagnosticError("AUTH_FAILED", "raw", "ko"),
      CONNECTOR_COPY.ko.errorCodes.AUTH_FAILED,
    );
    assert.equal(formatDiagnosticError(undefined, "Custom msg", "en"), "Custom msg");
  });

  test("derives Connected, Degraded, and Offline health states and locks duplicate writes", () => {
    assert.equal(
      deriveConnectorHealth({ enabled: true, lastStatus: "ok", kind: "webhook", allowedTools: [] }, "en").state,
      "connected",
    );
    assert.equal(
      deriveConnectorHealth(
        { enabled: true, lastStatus: "error", lastError: "TIMEOUT after 8000ms" },
        "en",
        "TIMEOUT",
      ).state,
      "degraded",
    );
    assert.equal(
      deriveConnectorHealth(
        { enabled: true, lastStatus: "ok", kind: "mcp_server", lastTestedAt: "2026-12-21T00:00:00Z", allowedTools: [] },
        "mn",
      ).state,
      "degraded",
    );
    assert.equal(
      deriveConnectorHealth({ enabled: true, lastStatus: "error", lastError: "Host unreachable" }, "ko").state,
      "offline",
    );
    assert.equal(
      deriveConnectorHealth({ enabled: false, lastStatus: "ok" }, "en").state,
      "offline",
    );

    const locks = new Set<string>();
    assert.equal(claimWriteLock(locks, "save:create"), true);
    assert.equal(claimWriteLock(locks, "save:create"), false);
    releaseWriteLock(locks, "save:create");
    assert.equal(claimWriteLock(locks, "save:create"), true);
  });
});
