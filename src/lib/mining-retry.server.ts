import { rateLimit } from "./api-guard.server";
import { isValidUuid } from "./mind-id";
import { MINING_LEASE_STALE_MS } from "./mining-jobs";

export class MiningRetryError extends Error {
  constructor(
    message: string,
    readonly status: number,
  ) {
    super(message);
  }
}

export type RetryFailedMiningResult = {
  ok: true;
  retriedCount: number;
  stalledRecovered: number;
  failedReset: number;
  jobIds: string[];
};

export async function retryFailedMiningJobsForUser(
  userId: string,
  opts?: {
    jobIds?: string[] | undefined;
    projectId?: string | undefined;
    nowMs?: number | undefined;
    limit?: number | undefined;
  },
  deps?: {
    sb?: typeof import("@/integrations/supabase/client.server").supabaseAdmin;
    skipRateLimit?: boolean;
    rateLimitFn?: (scope: string, userId: string, limit: number) => Response | null;
  },
): Promise<RetryFailedMiningResult> {
  if (!isValidUuid(userId)) throw new MiningRetryError("Invalid user ID.", 400);
  if (
    deps?.skipRateLimit !== true &&
    (deps?.rateLimitFn ?? rateLimit)("mining-retry-failed", userId, 6)?.status === 429
  ) {
    throw new MiningRetryError("Too many retry requests — please wait a minute.", 429);
  }
  const { projectId, jobIds, limit } = opts ?? {};
  if (projectId !== undefined && !isValidUuid(projectId)) {
    throw new MiningRetryError("Invalid project ID.", 400);
  }
  if (jobIds !== undefined && (!Array.isArray(jobIds) || !jobIds.every(isValidUuid))) {
    throw new MiningRetryError("Invalid job IDs.", 400);
  }
  if (limit !== undefined && (!Number.isSafeInteger(limit) || limit < 0)) {
    throw new MiningRetryError("Invalid limit.", 400);
  }
  const now = opts?.nowMs ?? Date.now();
  const cutoff = new Date(now - MINING_LEASE_STALE_MS).toISOString();
  async function reset(stalled: boolean, remaining?: number) {
    if (jobIds?.length === 0 || remaining === 0) return [];
    const sb = deps?.sb ?? (await import("@/integrations/supabase/client.server")).supabaseAdmin;
    let query = sb
      .from("mining_jobs")
      .update({ status: "queued", retry_after: null, last_error: null, attempts: 0 })
      .eq("user_id", userId)
      .or(`retry_after.is.null,retry_after.lte.${new Date(now).toISOString()}`);
    query = stalled
      ? query.eq("status", "running").lt("updated_at", cutoff)
      : query.in("status", ["error", "abandoned", "paused_quota"]);
    if (projectId) query = query.eq("project_id", projectId);
    if (jobIds) query = query.in("id", jobIds);
    const rows = query.select("id");
    const { data, error } = await (remaining === undefined
      ? rows
      : rows.order("id").limit(remaining));
    if (error) throw new Error("Mining retry failed.");
    return (data ?? []).map((row) => row.id);
  }
  const stalled = await reset(true);
  const failed = await reset(false, limit === undefined ? undefined : limit - stalled.length);
  const merged = [...new Set([...stalled, ...failed])];
  return {
    ok: true,
    retriedCount: merged.length,
    stalledRecovered: stalled.length,
    failedReset: failed.length,
    jobIds: merged,
  };
}
