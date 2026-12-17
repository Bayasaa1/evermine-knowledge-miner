import { describe, test } from "node:test";
import assert from "node:assert/strict";
import {
  AGENT_PLAYBOOK_PROMPTS,
  AGENT_RUNNER_COPY,
  canCancelRun,
  canRerunStatus,
  playbookGoal,
  runStatusLabel,
  runStatusTone,
  stepSummaryText,
  type PlaybookId,
} from "./agent-runner";

describe("agent-runner", () => {
  test("EN, MN, and KO copy tables share identical top-level keys", () => {
    const enKeys = Object.keys(AGENT_RUNNER_COPY.en).sort();
    assert.deepEqual(Object.keys(AGENT_RUNNER_COPY.mn).sort(), enKeys);
    assert.deepEqual(Object.keys(AGENT_RUNNER_COPY.ko).sort(), enKeys);
  });

  test("maps run statuses to tones, labels, and cancellability", () => {
    assert.equal(runStatusTone("waiting_approval"), "warn");
    assert.equal(runStatusTone("completed"), "ok");
    assert.equal(runStatusTone("failed"), "error");
    assert.equal(runStatusLabel("waiting_approval", "mn"), "Зөвшөөрөл хүлээж байна");
    assert.equal(runStatusLabel("completed", "ko"), "완료");
    assert.equal(canCancelRun("waiting_approval"), true);
    assert.equal(canCancelRun("completed"), false);
  });

  test("formats step summaries safely across step kinds", () => {
    assert.equal(
      stepSummaryText({
        id: "1",
        runId: "r",
        stepIndex: 0,
        kind: "plan",
        connectorId: null,
        toolName: null,
        inputJson: null,
        outputJson: { thought: "Search owned outlines" },
        status: "ok",
        durationMs: null,
        createdAt: "2026-12-16T00:00:00Z",
      }),
      "Search owned outlines",
    );
    assert.equal(
      stepSummaryText({
        id: "2",
        runId: "r",
        stepIndex: 1,
        kind: "approval_request",
        connectorId: "c1",
        toolName: "webhook.post",
        inputJson: { payload: {} },
        outputJson: { summary: "Post report to Slack" },
        status: "pending",
        durationMs: null,
        createdAt: "2026-12-16T00:00:01Z",
      }),
      "Post report to Slack",
    );
    assert.equal(
      stepSummaryText({
        id: "3",
        runId: "r",
        stepIndex: 2,
        kind: "error",
        connectorId: null,
        toolName: null,
        inputJson: null,
        outputJson: { error: "Timeout" },
        status: "error",
        durationMs: 5000,
        createdAt: "2026-12-16T00:00:02Z",
      }),
      "Timeout",
    );
    const toolSummary = stepSummaryText({
      id: "4",
      runId: "r",
      stepIndex: 3,
      kind: "tool_result",
      connectorId: "evermind:internal",
      toolName: "evermind.compare_minds",
      inputJson: null,
      outputJson: { data: { minds: ["Alpha", "Beta"] } },
      status: "ok",
      durationMs: 120,
      createdAt: "2026-12-16T00:00:03Z",
    });
    assert.match(toolSummary, /evermind\.compare_minds/);
    assert.match(toolSummary, /Alpha/);
  });

  test("EN, MN, and KO nested copy maps and 6 quick playbooks are complete", () => {
    for (const group of ["status", "stepKind", "playbooks"] as const) {
      const enKeys = Object.keys(AGENT_RUNNER_COPY.en[group]).sort();
      assert.deepEqual(Object.keys(AGENT_RUNNER_COPY.mn[group]).sort(), enKeys);
      assert.deepEqual(Object.keys(AGENT_RUNNER_COPY.ko[group]).sort(), enKeys);
    }
    const ids = Object.keys(AGENT_PLAYBOOK_PROMPTS) as PlaybookId[];
    assert.equal(ids.length, 6);
    for (const id of ids) {
      for (const lang of ["en", "mn", "ko"] as const) {
        assert.ok(playbookGoal(id, lang).length > 20);
      }
    }
  });

  test("evaluates rerun eligibility cleanly", () => {
    assert.equal(canRerunStatus("running"), false);
    assert.equal(canRerunStatus("completed"), true);
    assert.equal(canRerunStatus("failed"), true);
    assert.equal(canRerunStatus("waiting_approval"), true);
  });
});
