import { createClient } from "@supabase/supabase-js";
import type { Database } from "@/integrations/supabase/types";
import { describe, test } from "node:test";
import assert from "node:assert/strict";
import {
  listAgentRuns,
  loadAgentRunTrace,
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

describe("run history", () => {
  const owner = "11111111-1111-4111-8111-111111111111";
  const other = "22222222-2222-4222-8222-222222222222";
  const id = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa";
  const empty = "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb";
  const queries: URL[] = [];
  const client = createClient<Database>("https://example.test", "test", {
    global: {
      fetch: async (input) => {
        const url = new URL(String(input));
        queries.push(url);
        const q = url.searchParams;
        if (q.get("user_id") !== "eq." + owner) return Response.json([]);
        if (url.pathname.endsWith("/agent_runs")) {
          return Response.json(q.has("id") ? [{ id }] : [{ id }, { id: empty }]);
        }
        return Response.json([0, 1].map((step_index) => ({ run_id: id, step_index })));
      },
    },
  });
  const getDb = async () => client;

  test("counts only owned steps for the recent runs including empty runs", async () => {
    queries.length = 0;
    const runs = await listAgentRuns(owner, 100, getDb);
    assert.deepEqual(
      runs.map((r) => [r.id, r.stepCount]),
      [
        [id, 2],
        [empty, 0],
      ],
    );
    assert.equal(queries[0]?.searchParams.get("order"), "updated_at.desc");
    assert.equal(queries[0]?.searchParams.get("limit"), "50");
    assert.equal(queries[1]?.searchParams.get("select"), "run_id");
    assert.equal(queries[1]?.searchParams.get("run_id"), "in.(" + id + "," + empty + ")");
    for (const query of queries) assert.equal(query.searchParams.get("user_id"), "eq." + owner);
  });

  test("checks ownership before fetching ordered trace steps", async () => {
    queries.length = 0;
    assert.equal(await loadAgentRunTrace(other, id, getDb), null);
    assert.equal(queries.length, 1);
    assert.equal(queries[0]?.searchParams.get("user_id"), "eq." + other);
    const trace = await loadAgentRunTrace(owner, id, getDb);
    assert.equal(queries[1]?.searchParams.get("id"), "eq." + id);
    assert.equal(queries[2]?.searchParams.get("run_id"), "eq." + id);
    assert.equal(queries[2]?.searchParams.get("user_id"), "eq." + owner);
    assert.equal(queries[2]?.searchParams.get("order"), "step_index.asc,created_at.asc");
    assert.equal(trace?.run.stepCount, 2);
    assert.deepEqual(
      trace?.steps.map((step) => step.stepIndex),
      [0, 1],
    );
  });
});
