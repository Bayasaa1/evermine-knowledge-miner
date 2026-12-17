import type { AgentRunView, AgentStepView, PendingApproval } from "@/lib/agent-types";
import type { ConnectorExecutionRecord } from "@/lib/connectors-db.server";
import type { AgentStore } from "./evermind-agent.server";
export function createInMemoryStore(connectors: ConnectorExecutionRecord[]): {
  store: Partial<AgentStore>;
  hasLease: (id: string) => boolean;
  getSteps: (runId: string) => AgentStepView[];
} {
  const runs = new Map<string, AgentRunView>();
  const leases = new Map<string, string | null>();
  const steps = new Map<string, AgentStepView[]>();

  return {
    hasLease: (id) => !!leases.get(id),
    getSteps: (runId) => steps.get(runId) ?? [],
    store: {
      cancelAgentRun: async (_, id) => {
        const run = runs.get(id);
        if (!run || !["queued", "running", "waiting_approval"].includes(run.status))
          return run ?? null;
        const next = { ...run, status: "cancelled" as const, pendingApproval: null };
        leases.delete(id);
        runs.set(id, next);
        return next;
      },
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

export const webhookConn: ConnectorExecutionRecord = {
  id: "11111111-1111-4111-8111-111111111111",
  userId: "22222222-2222-4222-8222-222222222222",
  kind: "webhook",
  name: "Notify Webhook",
  endpointUrl: "https://hooks.example.com/notify",
  authType: "bearer",
  authHeaderName: null,
  authSecret: "secret-hook-1234",
  autoApprove: false,
  allowedTools: [],
  enabled: true,
};
