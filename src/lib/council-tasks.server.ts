import {
  COUNCIL_AUDIT_TASK_PROMPT,
  COUNCIL_AUDIT_TITLE,
  COUNCIL_LOCKED_BRANCH,
  type CouncilTaskStatus,
  type CouncilTaskView,
} from "./ai-council";
import { isValidUuid } from "./mind-id";

type Db = typeof import("@/integrations/supabase/client.server").supabaseAdmin;

export class CouncilTaskError extends Error {
  constructor(
    message: string,
    readonly status = 400,
  ) {
    super(message);
  }
}

type TaskRow = {
  id: string;
  user_id: string;
  title: string;
  task_prompt: string;
  debate_summary: string;
  target_branch: string;
  status: string;
  logs: string;
  commit_sha: string | null;
  release_tag: string | null;
  result_summary: string | null;
  approved_at: string | null;
  started_at: string | null;
  finished_at: string | null;
  created_at: string;
  updated_at: string;
};

const VALID_STATUSES: CouncilTaskStatus[] = [
  "pending_approval",
  "queued",
  "running",
  "succeeded",
  "failed",
];

function toView(row: TaskRow): CouncilTaskView {
  const status: CouncilTaskStatus = VALID_STATUSES.includes(row.status as CouncilTaskStatus)
    ? (row.status as CouncilTaskStatus)
    : "pending_approval";
  return {
    id: row.id,
    userId: row.user_id,
    title: row.title,
    taskPrompt: row.task_prompt,
    debateSummary: row.debate_summary,
    targetBranch: row.target_branch,
    status,
    logs: row.logs,
    commitSha: row.commit_sha,
    releaseTag: row.release_tag,
    resultSummary: row.result_summary,
    approvedAt: row.approved_at,
    startedAt: row.started_at,
    finishedAt: row.finished_at,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

function getDb(db?: Db): Db {
  if (!db) throw new CouncilTaskError("Founder session required.", 403);
  return db;
}

export function isMissingCouncilTasksTable(err: unknown): boolean {
  if (!err || typeof err !== "object") return false;
  const code = "code" in err ? String((err as { code?: unknown }).code ?? "") : "";
  const msg = "message" in err ? String((err as { message?: unknown }).message ?? "") : "";
  return (
    code === "42P01" ||
    code === "PGRST205" ||
    /council_tasks.*does not exist|could not find.*council_tasks/i.test(msg)
  );
}

export async function listCouncilTasks(
  userId: string,
  limit = 25,
  db?: Db,
): Promise<CouncilTaskView[]> {
  const client = getDb(db);
  const capped = Math.max(1, Math.min(50, Math.floor(limit)));
  const { data } = await client
    .from("council_tasks")
    .select("*")
    .eq("user_id", userId)
    .order("created_at", { ascending: false })
    .limit(capped)
    .throwOnError();
  return ((data ?? []) as TaskRow[]).map(toView);
}

export type CreateCouncilTaskInput = {
  action?: "create_pending" | "approve_and_queue" | "cancel" | "create_audit";
  taskId?: string;
  title?: string;
  taskPrompt?: string;
  debateSummary?: string;
  targetBranch?: string;
};

export async function mutateCouncilTask(
  userId: string,
  raw: CreateCouncilTaskInput | null,
  db?: Db,
): Promise<CouncilTaskView> {
  const input = raw ?? {};
  const action = input.action;
  if (input.targetBranch !== undefined && input.targetBranch !== COUNCIL_LOCKED_BRANCH) {
    throw new CouncilTaskError("Council tasks are hard-locked to branch cloudflare-live.", 403);
  }
  if (
    !action ||
    !["approve_and_queue", "create_pending", "cancel", "create_audit"].includes(action)
  ) {
    throw new CouncilTaskError("Explicit Council task action required.");
  }
  if (action === "create_audit") {
    const client = getDb(db);
    const id = input.taskId && isValidUuid(input.taskId) ? input.taskId : crypto.randomUUID();
    const now = new Date().toISOString();
    // Respect 0084 trigger: insert as pending_approval first, then immediately approve/queue.
    await client
      .from("council_tasks")
      .insert({
        id,
        user_id: userId,
        title: COUNCIL_AUDIT_TITLE,
        task_prompt: COUNCIL_AUDIT_TASK_PROMPT,
        debate_summary: "Founder triggered one-click read-only Full App & Repo Audit.",
        target_branch: COUNCIL_LOCKED_BRANCH,
        status: "pending_approval",
        created_at: now,
        updated_at: now,
      })
      .throwOnError();
    const { data } = await client
      .from("council_tasks")
      .update({
        status: "queued",
        approved_at: new Date().toISOString(),
        updated_at: new Date().toISOString(),
      })
      .eq("id", id)
      .eq("user_id", userId)
      .eq("status", "pending_approval")
      .eq("target_branch", COUNCIL_LOCKED_BRANCH)
      .select("*")
      .throwOnError()
      .single();
    return toView(data as TaskRow);
  }
  if (!input.taskId || !isValidUuid(input.taskId)) throw new CouncilTaskError("Invalid taskId.");
  const client = getDb(db);

  if (action === "cancel") {
    const { data } = await client
      .from("council_tasks")
      .update({
        status: "failed",
        result_summary: "Cancelled by founder.",
        finished_at: new Date().toISOString(),
        updated_at: new Date().toISOString(),
      })
      .eq("id", input.taskId)
      .eq("user_id", userId)
      .in("status", ["pending_approval", "queued"])
      .select("*")
      .throwOnError()
      .maybeSingle();
    if (!data) throw new CouncilTaskError("Task not found or already running.", 404);
    return toView(data as TaskRow);
  }

  // Promote an existing pending_approval task to queued on explicit founder approval.
  if (action === "approve_and_queue") {
    const now = new Date().toISOString();
    const { data } = await client
      .from("council_tasks")
      .update({
        status: "queued",
        approved_at: now,
        updated_at: now,
      })
      .eq("id", input.taskId)
      .eq("user_id", userId)
      .eq("status", "pending_approval")
      .eq("target_branch", COUNCIL_LOCKED_BRANCH)
      .is("approved_at", null)
      .select("*")
      .throwOnError()
      .maybeSingle();
    if (!data) throw new CouncilTaskError("Pending task not found.", 404);
    return toView(data as TaskRow);
  }

  const title = typeof input.title === "string" ? input.title.trim().slice(0, 140) : "";
  const taskPrompt =
    typeof input.taskPrompt === "string" ? input.taskPrompt.trim().slice(0, 4000) : "";
  const debateSummary =
    typeof input.debateSummary === "string" ? input.debateSummary.trim().slice(0, 2000) : "";

  if (action !== "create_pending") throw new CouncilTaskError("Pending task required.");
  if (!title || !taskPrompt) {
    throw new CouncilTaskError("Task title and prompt are required.");
  }

  const now = new Date().toISOString();

  const { data } = await client
    .from("council_tasks")
    .insert({
      id: input.taskId,
      user_id: userId,
      title,
      task_prompt: taskPrompt,
      debate_summary: debateSummary,
      target_branch: COUNCIL_LOCKED_BRANCH,
      status: "pending_approval",
      created_at: now,
      updated_at: now,
    })
    .select("*")
    .throwOnError()
    .single();
  return toView(data as TaskRow);
}
