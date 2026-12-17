import { AgentRunError } from "./agent-run-error";
import { describe, test } from "node:test";
import assert from "node:assert/strict";
import type { AgentRunView, AgentStepView, PendingApproval } from "@/lib/agent-types";
import type { ConnectorExecutionRecord } from "@/lib/connectors-db.server";
import {
  approveAgentAction,
  parsePlannerDecision,
  rerunAutonomousRun,
  rejectAgentAction,
  startAutonomousRun,
  type AgentStore,
} from "./evermind-agent.server";

function createInMemoryStore(connectors: ConnectorExecutionRecord[]): {
  store: Partial<AgentStore>;
  getSteps: (runId: string) => AgentStepView[];
} {
  const runs = new Map<string, AgentRunView>();
  const leases = new Map<string, string | null>();
  const steps = new Map<string, AgentStepView[]>();

  return {
    getSteps: (runId) => steps.get(runId) ?? [],
    store: {
      listConnectorsForExecution: async () => connectors,
      createAgentRun: async (_userId, input) => {
        const id = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa";
        const now = new Date().toISOString();
        const run: AgentRunView = {
          id,
          operatorMindId: input.operatorMindId ?? "builtin:architect",
          goal: input.goal,
          connectorIds: input.connectorIds ?? [],
          status: "queued",
          currentStep: 0,
          maxSteps: input.maxSteps ?? 6,
          pendingApproval: null,
          finalAnswer: null,
          errorMessage: null,
          createdAt: now,
          updatedAt: now,
        };
        runs.set(id, run);
        leases.set(id, null);
        steps.set(id, []);
        return run;
      },
      getAgentRun: async (_userId, runId) => runs.get(runId) ?? null,
      listAgentRunSteps: async (_userId, runId) => steps.get(runId) ?? [],
      claimRunLease: async (_userId, runId, leaseToken) => {
        const run = runs.get(runId);
        if (!run || (run.status !== "queued" && run.status !== "running")) return null;
        if (leases.get(runId)) return null;
        const next: AgentRunView = { ...run, status: "running" };
        runs.set(runId, next);
        leases.set(runId, leaseToken);
        return next;
      },
      updateRunWithLease: async (_userId, runId, leaseToken, patch) => {
        const run = runs.get(runId);
        if (!run || leases.get(runId) !== leaseToken) return null;
        const next: AgentRunView = {
          ...run,
          ...(patch.status !== undefined ? { status: patch.status } : {}),
          ...(patch.currentStep !== undefined ? { currentStep: patch.currentStep } : {}),
          ...(patch.pendingApproval !== undefined
            ? { pendingApproval: patch.pendingApproval }
            : {}),
          ...(patch.finalAnswer !== undefined ? { finalAnswer: patch.finalAnswer } : {}),
          ...(patch.errorMessage !== undefined ? { errorMessage: patch.errorMessage } : {}),
          updatedAt: new Date().toISOString(),
        };
        runs.set(runId, next);
        if (patch.releaseLease) leases.set(runId, null);
        return next;
      },
      claimApprovalTransition: async (_userId, runId, stepIndex, leaseToken) => {
        const run = runs.get(runId);
        if (!run || run.status !== "waiting_approval" || !run.pendingApproval) return null;
        if (run.pendingApproval.stepIndex !== stepIndex) return null;
        const approval: PendingApproval = run.pendingApproval;
        const next: AgentRunView = { ...run, status: "running", pendingApproval: null };
        runs.set(runId, next);
        leases.set(runId, leaseToken);
        return { run: next, approval };
      },
      appendAgentStep: async (_userId, runId, step) => {
        const row: AgentStepView = {
          id: `step-${(steps.get(runId)?.length ?? 0) + 1}`,
          runId,
          stepIndex: step.stepIndex,
          kind: step.kind,
          connectorId: step.connectorId ?? null,
          toolName: step.toolName ?? null,
          inputJson: step.inputJson ?? null,
          outputJson: step.outputJson ?? null,
          status: step.status ?? "ok",
          durationMs: step.durationMs ?? null,
          createdAt: new Date().toISOString(),
        };
        steps.set(runId, [...(steps.get(runId) ?? []), row]);
        return row;
      },
    },
  };
}

const webhookConn: ConnectorExecutionRecord = {
  id: "11111111-1111-4111-8111-111111111111",
  userId: "22222222-2222-4222-8222-222222222222",
  kind: "webhook",
  name: "Notify Webhook",
  endpointUrl: "https://hooks.example.com/notify",
  authType: "bearer",
  authHeaderName: null,
  authSecret: "secret-hook-1234",
  allowedTools: [],
  enabled: true,
};

describe("evermind-agent.server", () => {
  test("parses structured planner JSON and rejects garbage", () => {
    assert.equal(parsePlannerDecision("not json"), null);
    const d = parsePlannerDecision(
      '```json\n{"thought":"Check minds","action":{"connectorId":"evermind:internal","toolName":"evermind.list_minds","args":{}}}\n```',
    );
    assert.equal(d?.action?.toolName, "evermind.list_minds");
  });

  test("executes read-only tools autonomously and completes", async () => {
    const { store } = createInMemoryStore([]);
    let turn = 0;
    let toolCalls = 0;

    const bundle = await startAutonomousRun(
      "22222222-2222-4222-8222-222222222222",
      { goal: "List my Minds", connectorIds: [] },
      {
        store,
        resolveOperator: async () => ({
          id: "builtin:architect",
          name: "System Architect",
          prompt: "Architect lens",
        }),
        planStep: async () => {
          turn += 1;
          if (turn === 1) {
            return JSON.stringify({
              thought: "List user minds first",
              action: {
                connectorId: "evermind:internal",
                toolName: "evermind.list_minds",
                args: {},
              },
            });
          }
          return JSON.stringify({
            thought: "Got the minds",
            finalAnswer: "You have 1 Mind: Founder.",
          });
        },
        executeTool: async () => {
          toolCalls += 1;
          return { ok: true, data: { minds: [{ name: "Founder" }] }, durationMs: 12 };
        },
      },
    );

    assert.equal(toolCalls, 1);
    assert.equal(bundle.run.status, "completed");
    assert.equal(bundle.run.finalAnswer, "You have 1 Mind: Founder.");
    assert.equal(
      bundle.steps.some((s) => s.kind === "tool_result"),
      true,
    );
  });

  test("pauses on mutating connector tools and executes only after approveAgentAction", async () => {
    const { store } = createInMemoryStore([webhookConn]);
    let executedWrites = 0;
    let planTurn = 0;

    const deps = {
      store,
      resolveOperator: async () => ({
        id: "builtin:architect",
        name: "System Architect",
        prompt: "Architect lens",
      }),
      planStep: async () => {
        planTurn += 1;
        if (planTurn === 1) {
          return JSON.stringify({
            thought: "Post notification to webhook",
            action: {
              connectorId: webhookConn.id,
              toolName: "webhook.post",
              args: { payload: { event: "done" } },
              summary: "Send completion notice to Notify Webhook",
            },
          });
        }
        return JSON.stringify({
          thought: "Webhook confirmed",
          finalAnswer: "Notification delivered.",
        });
      },
      executeTool: async () => {
        executedWrites += 1;
        return { ok: true, data: { status: 200 }, durationMs: 25 };
      },
    };

    const paused = await startAutonomousRun(
      webhookConn.userId,
      { goal: "Notify team webhook", connectorIds: [webhookConn.id] },
      deps,
    );

    assert.equal(executedWrites, 0);
    assert.equal(paused.run.status, "waiting_approval");
    assert.equal(paused.run.pendingApproval?.toolName, "webhook.post");

    const resumed = await approveAgentAction(
      webhookConn.userId,
      paused.run.id,
      paused.run.pendingApproval!.stepIndex,
      "en",
      deps,
    );

    assert.equal(executedWrites, 1);
    assert.equal(resumed.run.status, "completed");
    assert.equal(resumed.run.finalAnswer, "Notification delivered.");
  });

  test("rejectAgentAction concludes safely without executing mutating tool", async () => {
    const { store } = createInMemoryStore([webhookConn]);
    let executedWrites = 0;

    const deps = {
      store,
      resolveOperator: async () => ({
        id: "builtin:architect",
        name: "System Architect",
        prompt: "Architect lens",
      }),
      planStep: async () =>
        JSON.stringify({
          thought: "Send webhook",
          action: {
            connectorId: webhookConn.id,
            toolName: "webhook.post",
            args: { payload: { hello: "world" } },
          },
        }),
      executeTool: async () => {
        executedWrites += 1;
        return { ok: true, data: {}, durationMs: 5 };
      },
    };

    const paused = await startAutonomousRun(
      webhookConn.userId,
      { goal: "Send webhook", connectorIds: [webhookConn.id] },
      deps,
    );
    assert.equal(paused.run.status, "waiting_approval");

    const rejected = await rejectAgentAction(
      webhookConn.userId,
      paused.run.id,
      paused.run.pendingApproval!.stepIndex,
      "Not now",
      "en",
      deps,
    );
    assert.equal(executedWrites, 0);
    assert.equal(rejected.run.status, "completed");
    assert.ok(rejected.run.finalAnswer?.includes("rejected"));
  });
});

const resolveTestOperator = async () => ({ id: "test", name: "test", prompt: "test" });

for (const approving of [false, true]) {
  test(
    "initialization failure releases lease during " + (approving ? "approval" : "start"),
    async () => {
      const { store } = createInMemoryStore([webhookConn]);
      const user = webhookConn.userId;
      const deps = {
        store,
        resolveOperator: resolveTestOperator,
        planStep: async () =>
          JSON.stringify({ action: { connectorId: webhookConn.id, toolName: "webhook.post" } }),
      };
      const start = () => startAutonomousRun(user, { goal: "send" }, deps);
      const pending = approving ? await start() : null;
      const update = store.updateRunWithLease!;
      let released = false;
      store.updateRunWithLease = async (u, id, token, patch) => {
        const row = await update(u, id, token, patch);
        assert.equal(row?.status, "failed");
        assert.equal(row?.errorMessage, "init failed");
        released = patch.releaseLease === true;
        return row;
      };
      store.listConnectorsForExecution = async () => {
        throw new Error("init failed");
      };
      await assert.rejects(
        pending ? approveAgentAction(user, pending.run.id, 0, "en", deps) : start(),
        /init failed/,
      );
      assert.ok(released);
    },
  );
}

test("plan-only and unknown actions persist progress before replanning", async () => {
  const { store, getSteps } = createInMemoryStore([]);
  const user = webhookConn.userId;
  let id = "";
  const create = store.createAgentRun!;
  store.createAgentRun = async (u, input) => {
    const run = await create(u, input);
    id = run.id;
    return run;
  };
  let turn = 0;
  await startAutonomousRun(
    user,
    { goal: "plan" },
    {
      store,
      resolveOperator: resolveTestOperator,
      planStep: async () => {
        assert.equal((await store.getAgentRun!(user, id))?.currentStep, turn);
        if (turn === 1) assert.equal(getSteps(id)[0]?.kind, "plan");
        return JSON.stringify(
          [
            { thought: "thinking" },
            { action: { connectorId: "missing", toolName: "unknown" } },
            { finalAnswer: "done" },
          ][turn++],
        );
      },
    },
  );
  assert.equal(turn, 3);
});

describe("rerunAutonomousRun", () => {
  const owner = "22222222-2222-4222-8222-222222222222";
  const sourceId = "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb";

  test("starts fresh with source settings and honors an empty connector override", async () => {
    for (const opts of [undefined, { connectorIds: [] }]) {
      const { store } = createInMemoryStore([]);
      const settings = {
        goal: "Review project",
        operatorMindId: "builtin:reviewer",
        connectorIds: [webhookConn.id],
        maxSteps: 4,
      };
      const lookup = store.getAgentRun!;
      store.getAgentRun = async (user, id) => {
        if (id !== sourceId) return lookup(user, id);
        assert.equal(user, owner);
        return {
          ...settings,
          id,
          status: "completed",
          currentStep: 3,
          finalAnswer: "old",
          pendingApproval: null,
          errorMessage: null,
          createdAt: "",
          updatedAt: "",
        };
      };
      const { run } = await rerunAutonomousRun(owner, sourceId, opts, {
        store,
        resolveOperator: async () => ({
          id: settings.operatorMindId,
          name: "Reviewer",
          prompt: "Review",
        }),
        planStep: async () => JSON.stringify({ thought: "Done", finalAnswer: "new" }),
      });
      assert.notEqual(run.id, sourceId);
      assert.equal(run.goal, settings.goal);
      assert.equal(run.operatorMindId, settings.operatorMindId);
      assert.equal(run.maxSteps, settings.maxSteps);
      assert.deepEqual(run.connectorIds, opts?.connectorIds ?? settings.connectorIds);
      assert.equal(run.finalAnswer, "new");
    }
  });

  test("rejects invalid IDs before lookup and inaccessible runs before creation", async () => {
    const calls: string[][] = [];
    const store = {
      getAgentRun: async (user: string, id: string) => {
        calls.push([user, id]);
        return null;
      },
      createAgentRun: async () => assert.fail("unexpected creation"),
    };
    for (const [id, status] of [
      ["invalid", 400],
      [sourceId, 404],
    ] as const) {
      await assert.rejects(
        rerunAutonomousRun(owner, id, undefined, { store }),
        (err) => err instanceof AgentRunError && err.statusCode === status,
      );
    }
    assert.deepEqual(calls, [[owner, sourceId]]);
  });
});
