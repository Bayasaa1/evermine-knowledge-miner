import { AgentRunError } from "@/lib/agent-run-error";
/**
 * Server-only persistence for agent_runs and agent_run_steps.
 * Uses lease-token-checked updates so concurrent turns cannot corrupt a run.
 */
import type { Database, Json } from "@/integrations/supabase/types";
import type {
  AgentRunStatus,
  AgentRunView,
  AgentStepKind,
  AgentStepStatus,
  AgentStepView,
  PendingApproval,
} from "@/lib/agent-types";
import { redactKeys } from "@/lib/chat-commands";
import { isValidUuid } from "@/lib/mind-id";

type RunRow = Database["public"]["Tables"]["agent_runs"]["Row"];
type StepRow = Database["public"]["Tables"]["agent_run_steps"]["Row"];

const VALID_STATUSES = new Set<AgentRunStatus>([
  "queued",
  "running",
  "waiting_approval",
  "completed",
  "failed",
  "cancelled",
]);

const VALID_STEP_KINDS = new Set<AgentStepKind>([
  "plan",
  "tool_call",
  "tool_result",
  "approval_request",
  "approval_decision",
  "final",
  "error",
]);

const VALID_STEP_STATUSES = new Set<AgentStepStatus>([
  "ok",
  "pending",
  "approved",
  "rejected",
  "error",
]);

const SECRET_KEY_RE =
  /^(authorization|auth_?secret|api_?key|access_?token|refresh_?token|secret|password|cookie|x-api-key|bearer)$/i;

const MAX_STEP_TEXT = 12_000;

async function db() {
  return (await import("@/integrations/supabase/client.server")).supabaseAdmin;
}

export function sanitizeText(raw: string, extraSecrets: string[] = []): string {
  let out = redactKeys(raw);
  for (const s of extraSecrets) {
    const trimmed = s.trim();
    if (trimmed.length >= 6) {
      out = out.split(trimmed).join("[REDACTED]");
    }
  }
  return out.length > MAX_STEP_TEXT ? `${out.slice(0, MAX_STEP_TEXT)}…[truncated]` : out;
}

export function sanitizeStepJson(
  value: unknown,
  extraSecrets: string[] = [],
  depth = 0,
): Json | null {
  if (value === undefined || value === null) return null;
  if (typeof value === "string") return sanitizeText(value, extraSecrets);
  if (typeof value === "number" || typeof value === "boolean") {
    return Number.isFinite(value) || typeof value === "boolean" ? value : null;
  }
  if (depth >= 5) return "[nested]";
  if (Array.isArray(value)) {
    return value.slice(0, 40).map((item) => sanitizeStepJson(item, extraSecrets, depth + 1));
  }
  if (typeof value === "object") {
    const out: Record<string, Json | undefined> = {};
    for (const [k, v] of Object.entries(value as Record<string, unknown>).slice(0, 50)) {
      if (SECRET_KEY_RE.test(k)) {
        out[k] = "[REDACTED]";
      } else {
        out[k] = sanitizeStepJson(v, extraSecrets, depth + 1);
      }
    }
    return out;
  }
  return String(value).slice(0, 200);
}

export function parsePendingApproval(raw: unknown): PendingApproval | null {
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) return null;
  const r = raw as Record<string, unknown>;
  const stepIndex = typeof r["stepIndex"] === "number" ? r["stepIndex"] : -1;
  const connectorId = typeof r["connectorId"] === "string" ? r["connectorId"] : "";
  const connectorName = typeof r["connectorName"] === "string" ? r["connectorName"] : "";
  const toolName = typeof r["toolName"] === "string" ? r["toolName"] : "";
  const method = typeof r["method"] === "string" ? r["method"] : "POST";
  const summary = typeof r["summary"] === "string" ? r["summary"] : "";
  const args =
    r["args"] && typeof r["args"] === "object" && !Array.isArray(r["args"])
      ? (r["args"] as Record<string, unknown>)
      : {};
  if (stepIndex < 0 || !connectorId || !toolName) return null;
  return {
    stepIndex,
    connectorId,
    connectorName,
    toolName,
    method,
    summary,
    args,
    ...(typeof r["targetRoomTitle"] === "string" ? { targetRoomTitle: r["targetRoomTitle"] } : {}),
    ...(typeof r["draftMessage"] === "string" ? { draftMessage: r["draftMessage"] } : {}),
  };
}

export function toAgentRunView(row: RunRow): AgentRunView {
  const status: AgentRunStatus = VALID_STATUSES.has(row.status as AgentRunStatus)
    ? (row.status as AgentRunStatus)
    : "failed";
  return {
    id: row.id,
    operatorMindId: row.operator_mind_id,
    goal: row.goal,
    connectorIds: Array.isArray(row.connector_ids) ? row.connector_ids : [],
    status,
    currentStep: row.current_step,
    maxSteps: row.max_steps,
    pendingApproval: parsePendingApproval(row.pending_approval),
    finalAnswer: row.final_answer,
    errorMessage: row.error_message,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

export function toAgentStepView(row: StepRow): AgentStepView {
  const kind: AgentStepKind = VALID_STEP_KINDS.has(row.kind as AgentStepKind)
    ? (row.kind as AgentStepKind)
    : "error";
  const status: AgentStepStatus = VALID_STEP_STATUSES.has(row.status as AgentStepStatus)
    ? (row.status as AgentStepStatus)
    : "ok";
  return {
    id: row.id,
    runId: row.run_id,
    stepIndex: row.step_index,
    kind,
    connectorId: row.connector_id,
    toolName: row.tool_name,
    inputJson: row.input_json,
    outputJson: row.output_json,
    status,
    durationMs: row.duration_ms,
    createdAt: row.created_at,
  };
}

export async function createAgentRun(
  userId: string,
  input: {
    goal: string;
    operatorMindId?: string | undefined;
    connectorIds?: string[] | undefined;
    maxSteps?: number | undefined;
  },
): Promise<AgentRunView> {
  if (!isValidUuid(userId)) throw new AgentRunError("Invalid user ID.", 400);
  const goal = (typeof input.goal === "string" ? input.goal.trim() : "").slice(0, 4000);
  if (!goal) throw new AgentRunError("Agent goal is required.", 400);
  const operatorMindId =
    typeof input.operatorMindId === "string" && input.operatorMindId.trim()
      ? input.operatorMindId.trim().slice(0, 100)
      : "builtin:architect";
  const connectorIds = (input.connectorIds ?? []).filter((id) => isValidUuid(id)).slice(0, 20);
  const maxSteps = Math.max(1, Math.min(12, Math.floor(input.maxSteps ?? 6)));

  const sb = await db();
  const { data, error } = await sb
    .from("agent_runs")
    .insert({
      user_id: userId,
      operator_mind_id: operatorMindId,
      goal,
      connector_ids: connectorIds,
      status: "queued",
      current_step: 0,
      max_steps: maxSteps,
    })
    .select("*")
    .single();
  if (error) throw new Error(error.message);
  return toAgentRunView(data);
}

export async function getAgentRun(
  userId: string,
  runId: string,
  getDb = db,
): Promise<AgentRunView | null> {
  if (!isValidUuid(userId) || !isValidUuid(runId)) return null;
  const sb = await getDb();
  const { data, error } = await sb
    .from("agent_runs")
    .select("*")
    .eq("id", runId)
    .eq("user_id", userId)
    .maybeSingle();
  if (error) throw new Error(error.message);
  return data ? toAgentRunView(data) : null;
}

export async function listAgentRuns(
  userId: string,
  limit = 20,
  getDb = db,
): Promise<AgentRunView[]> {
  if (!isValidUuid(userId)) throw new AgentRunError("Invalid user ID.", 400);
  const sb = await getDb();
  const { data, error } = await sb
    .from("agent_runs")
    .select("*")
    .eq("user_id", userId)
    .order("updated_at", { ascending: false })
    .limit(Math.max(1, Math.min(50, limit)));
  if (error) throw new Error(error.message);
  const runs = (data ?? []).map(toAgentRunView);
  if (!runs.length) return [];
  const { data: steps, error: stepError } = await sb
    .from("agent_run_steps")
    .select("run_id")
    .eq("user_id", userId)
    .in(
      "run_id",
      runs.map((run) => run.id),
    );
  if (stepError) throw new Error(stepError.message);
  const counts = new Map<string, number>();
  for (const { run_id } of steps ?? []) {
    counts.set(run_id, (counts.get(run_id) ?? 0) + 1);
  }
  return runs.map((run) => ({ ...run, stepCount: counts.get(run.id) ?? 0 }));
}

export async function listAgentRunSteps(
  userId: string,
  runId: string,
  getDb = db,
): Promise<AgentStepView[]> {
  if (!isValidUuid(userId) || !isValidUuid(runId)) return [];
  const sb = await getDb();
  const { data, error } = await sb
    .from("agent_run_steps")
    .select("*")
    .eq("run_id", runId)
    .eq("user_id", userId)
    .order("step_index", { ascending: true })
    .order("created_at", { ascending: true });
  if (error) throw new Error(error.message);
  return (data ?? []).map(toAgentStepView);
}

export function extractSelectedMindIdsFromSteps(steps: AgentStepView[]): string[] {
  for (const step of steps) {
    if (step.kind !== "plan") continue;
    const input = step.inputJson as { meta?: unknown; selectedMindIds?: unknown } | null;
    if (input?.meta !== "mind_context") continue;
    const ids = input.selectedMindIds;
    if (
      Array.isArray(ids) &&
      ids.length <= 4 &&
      ids.every((id) => typeof id === "string" && id.trim())
    )
      return [...new Set<string>(ids)];
  }
  return [];
}

export async function loadAgentRunTrace(
  userId: string,
  runId: string,
  getDb = db,
): Promise<{ run: AgentRunView; steps: AgentStepView[] } | null> {
  const run = await getAgentRun(userId, runId, getDb);
  if (!run) return null;
  const steps = await listAgentRunSteps(userId, runId, getDb);
  return {
    run: {
      ...run,
      selectedMindIds: extractSelectedMindIdsFromSteps(steps),
      stepCount: steps.length,
    },
    steps,
  };
}

export async function claimRunLease(
  userId: string,
  runId: string,
  leaseToken: string,
  leaseSeconds = 60,
): Promise<AgentRunView | null> {
  if (!isValidUuid(userId) || !isValidUuid(runId)) return null;
  if (!leaseToken || leaseToken.trim().length < 8) {
    throw new AgentRunError("Invalid lease token.", 400);
  }
  const sb = await db();
  const { data, error } = await sb.rpc("claim_agent_run_lease", {
    _run_id: runId,
    _user_id: userId,
    _lease_token: leaseToken,
    _lease_seconds: leaseSeconds,
  });
  if (error) throw new Error(error.message);
  const row = Array.isArray(data) ? data[0] : null;
  return row ? toAgentRunView(row as RunRow) : null;
}

export async function updateRunWithLease(
  userId: string,
  runId: string,
  leaseToken: string,
  patch: {
    status?: AgentRunStatus | undefined;
    currentStep?: number | undefined;
    pendingApproval?: PendingApproval | null | undefined;
    finalAnswer?: string | null | undefined;
    errorMessage?: string | null | undefined;
    releaseLease?: boolean | undefined;
  },
): Promise<AgentRunView | null> {
  if (!isValidUuid(userId) || !isValidUuid(runId)) return null;
  const sb = await db();
  const update: Database["public"]["Tables"]["agent_runs"]["Update"] = {
    updated_at: new Date().toISOString(),
  };
  if (patch.status !== undefined) update.status = patch.status;
  if (patch.currentStep !== undefined) update.current_step = patch.currentStep;
  if (patch.pendingApproval !== undefined) {
    update.pending_approval = patch.pendingApproval
      ? (sanitizeStepJson(patch.pendingApproval) as Json)
      : null;
  }
  if (patch.finalAnswer !== undefined) {
    update.final_answer = patch.finalAnswer !== null ? sanitizeText(patch.finalAnswer) : null;
  }
  if (patch.errorMessage !== undefined) {
    update.error_message = patch.errorMessage !== null ? sanitizeText(patch.errorMessage) : null;
  }
  if (patch.releaseLease) {
    update.lease_token = null;
    update.leased_until = null;
  }

  const { data, error } = await sb
    .from("agent_runs")
    .update(update)
    .eq("id", runId)
    .eq("user_id", userId)
    .eq("lease_token", leaseToken)
    .select("*")
    .maybeSingle();
  if (error) throw new Error(error.message);
  return data ? toAgentRunView(data) : null;
}

export async function claimApprovalTransition(
  userId: string,
  runId: string,
  stepIndex: number,
  leaseToken: string,
  leaseSeconds = 60,
  getDb = db,
): Promise<{ run: AgentRunView; approval: PendingApproval } | null> {
  if (!isValidUuid(userId) || !isValidUuid(runId)) return null;
  const current = await getAgentRun(userId, runId, getDb);
  if (!current || current.status !== "waiting_approval" || !current.pendingApproval) return null;
  if (current.pendingApproval.stepIndex !== stepIndex) return null;

  const sb = await getDb();
  const leasedUntil = new Date(
    Date.now() + Math.max(10, Math.min(300, leaseSeconds)) * 1000,
  ).toISOString();
  const { data, error } = await sb
    .from("agent_runs")
    .update({
      status: "running",
      lease_token: leaseToken,
      leased_until: leasedUntil,
      pending_approval: null,
      updated_at: new Date().toISOString(),
    })
    .eq("id", runId)
    .eq("user_id", userId)
    .eq("status", "waiting_approval")
    .eq("current_step", stepIndex)
    .select("*")
    .maybeSingle();
  if (error) throw new Error(error.message);
  if (!data) return null;
  return { run: toAgentRunView(data), approval: current.pendingApproval };
}

export async function cancelAgentRun(
  userId: string,
  runId: string,
  getDb = db,
): Promise<AgentRunView | null> {
  if (!isValidUuid(userId) || !isValidUuid(runId)) return null;
  const sb = await getDb();
  const { data, error } = await sb
    .from("agent_runs")
    .update({
      status: "cancelled",
      lease_token: null,
      leased_until: null,
      pending_approval: null,
      updated_at: new Date().toISOString(),
    })
    .eq("id", runId)
    .eq("user_id", userId)
    .in("status", ["queued", "running", "waiting_approval"])
    .select("*")
    .maybeSingle();
  if (error) throw new Error(error.message);
  return data ? toAgentRunView(data) : await getAgentRun(userId, runId, getDb);
}

export async function appendAgentStep(
  userId: string,
  runId: string,
  step: {
    stepIndex: number;
    kind: AgentStepKind;
    connectorId?: string | null | undefined;
    toolName?: string | null | undefined;
    inputJson?: unknown;
    outputJson?: unknown;
    status?: AgentStepStatus | undefined;
    durationMs?: number | null | undefined;
  },
  extraSecrets: string[] = [],
): Promise<AgentStepView> {
  if (!isValidUuid(userId) || !isValidUuid(runId)) {
    throw new AgentRunError("Invalid run or user ID.", 400);
  }
  const sb = await db();
  const { data, error } = await sb
    .from("agent_run_steps")
    .insert({
      user_id: userId,
      run_id: runId,
      step_index: step.stepIndex,
      kind: step.kind,
      connector_id: step.connectorId && isValidUuid(step.connectorId) ? step.connectorId : null,
      tool_name: step.toolName ? step.toolName.slice(0, 120) : null,
      input_json: sanitizeStepJson(step.inputJson, extraSecrets),
      output_json: sanitizeStepJson(step.outputJson, extraSecrets),
      status: step.status ?? "ok",
      duration_ms:
        typeof step.durationMs === "number" ? Math.max(0, Math.round(step.durationMs)) : null,
    })
    .select("*")
    .single();
  if (error) throw new Error(error.message);
  return toAgentStepView(data);
}
