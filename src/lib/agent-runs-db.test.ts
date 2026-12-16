import { describe, test } from "node:test";
import assert from "node:assert/strict";
import {
  parsePendingApproval,
  sanitizeStepJson,
  sanitizeText,
  toAgentRunView,
  toAgentStepView,
} from "./agent-runs-db.server";

describe("agent-runs-db.server", () => {
  test("redacts API keys, secret fields, and extra connector secrets in step JSON", () => {
    const raw = {
      authorization: "Bearer secret-abc-123456",
      nested: {
        api_key: "top-secret-value",
        note: "Used AIzaSyD12345678901234567890123456789012 and customToken999",
      },
    };
    const cleaned = sanitizeStepJson(raw, ["customToken999"]) as Record<string, unknown>;
    assert.equal(cleaned["authorization"], "[REDACTED]");
    const nested = cleaned["nested"] as Record<string, unknown>;
    assert.equal(nested["api_key"], "[REDACTED]");
    assert.equal(String(nested["note"]).includes("AIzaSyD12345678901234567890123456789012"), false);
    assert.equal(String(nested["note"]).includes("customToken999"), false);
  });

  test("truncates oversized text payloads safely", () => {
    const huge = "x".repeat(15_000);
    const out = sanitizeText(huge);
    assert.ok(out.length < 12_100);
    assert.equal(out.endsWith("…[truncated]"), true);
  });

  test("parses pending approvals and maps DB rows to views", () => {
    const approval = parsePendingApproval({
      stepIndex: 2,
      connectorId: "11111111-1111-4111-8111-111111111111",
      connectorName: "Slack Webhook",
      toolName: "webhook.post",
      method: "POST",
      summary: "Post summary to Slack",
      args: { payload: { text: "Hello" } },
    });
    assert.equal(approval?.stepIndex, 2);
    assert.equal(approval?.toolName, "webhook.post");
    assert.equal(parsePendingApproval({ stepIndex: -1 }), null);

    const runView = toAgentRunView({
      id: "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa",
      user_id: "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb",
      operator_mind_id: "builtin:architect",
      goal: "Summarize project health",
      connector_ids: ["11111111-1111-4111-8111-111111111111"],
      status: "waiting_approval",
      current_step: 2,
      max_steps: 6,
      lease_token: "secret-lease-token",
      leased_until: "2026-12-16T01:00:00Z",
      pending_approval: approval as never,
      final_answer: null,
      error_message: null,
      created_at: "2026-12-16T00:00:00Z",
      updated_at: "2026-12-16T00:01:00Z",
    });

    assert.equal(runView.status, "waiting_approval");
    assert.equal(runView.pendingApproval?.connectorName, "Slack Webhook");
    assert.equal(JSON.stringify(runView).includes("secret-lease-token"), false);

    const stepView = toAgentStepView({
      id: "cccccccc-cccc-4ccc-8ccc-cccccccccccc",
      run_id: runView.id,
      user_id: "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb",
      step_index: 0,
      kind: "tool_call",
      connector_id: "evermind:internal",
      tool_name: "evermind.list_minds",
      input_json: {},
      output_json: null,
      status: "ok",
      duration_ms: 42,
      created_at: "2026-12-16T00:00:05Z",
    });
    assert.equal(stepView.kind, "tool_call");
    assert.equal(stepView.durationMs, 42);
  });
});
