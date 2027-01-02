import type { SupabaseClient } from "@supabase/supabase-js";

type Scope = {
  user_id: string;
  persona_id: string | null;
  project_id: string | null;
};

type Candidate = Scope & {
  id: string;
  source_url: string;
  status: string;
  updated_at: string;
  vault_id: string | null;
};

// Same indexed source lookup as finalizeMiningJob. Never load entire vaults
// into the queue or infer completion from a source card or a partial save.
export async function completedSources(
  db: SupabaseClient,
  scope: Scope,
  urls: string[],
  timeoutMs = 25000,
) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    return await findSources(db, scope, urls, controller.signal);
  } finally {
    clearTimeout(timer);
  }
}

async function findSources(db: SupabaseClient, scope: Scope, urls: string[], signal: AbortSignal) {
  const found = new Map<string, string>();
  if (!scope.persona_id || !scope.project_id) return found;
  const unique = [...new Set(urls)];
  for (let i = 0; i < unique.length; i += 40) {
    const batch = unique.slice(i, i + 40);
    // The database function materializes indexed owner/source matches before
    // checking scope and the final result. One small read replaces the old
    // exact-count ID scan plus payload-verification round trips.
    const { data, error } = await db
      .rpc("mining_completed_sources", {
        p_owner: scope.user_id,
        p_project: scope.project_id,
        p_persona: scope.persona_id,
        p_urls: batch,
      })
      .abortSignal(signal);
    if (error) throw error;
    // An empty array is a confirmed miss. Missing or malformed data is an
    // inconclusive lookup and must never permit a model call.
    if (!Array.isArray(data)) throw new Error("Incomplete source lookup");
    for (const row of data) {
      if (!row || typeof row.url !== "string" || typeof row.vault_id !== "string" ||
          !row.vault_id || !batch.includes(row.url) || found.has(row.url)) {
        throw new Error("Invalid source lookup result");
      }
      found.set(row.url, row.vault_id);
    }
  }
  return found;
}

// Reuse the existing Mind even if history was cleared or the queue snapshot
// predates the vault. A lost lease must never fall through to a model call.
export async function linkCompletedSource(db: SupabaseClient, job: Candidate) {
  try {
    const vaultId = (await completedSources(db, job, [job.source_url])).get(job.source_url);
    if (!vaultId) return null;
    const { data, error } = await db
      .from("mining_jobs")
      .update({ status: "done", vault_id: vaultId, retry_after: null, last_error: null })
      .eq("id", job.id)
      .eq("user_id", job.user_id)
      .eq("status", job.status)
      .eq("updated_at", job.updated_at)
      .is("vault_id", null)
      .select("updated_at")
      .maybeSingle();
    if (error) throw error;
    return data ? { vaultId, updatedAt: data.updated_at } : ("stale" as const);
  } catch {
    // The browser and cron both claim before this check. Never spend a model
    // attempt or release another worker's lease if the lookup was inconclusive.
    if (job.status === "running") {
      try {
        const { error } = await db
          .from("mining_jobs")
          .update({
            status: "error",
            last_error: "VAULT_CHECK_FAILED",
            retry_after: new Date(Date.now() + 300000).toISOString(),
          })
          .eq("id", job.id)
          .eq("user_id", job.user_id)
          .eq("status", "running")
          .eq("updated_at", job.updated_at);
        if (error) throw error;
      } catch {
        // When writes are also unavailable, stale lease recovery is the fallback.
        throw new Error("VAULT_CHECK_RELEASE_FAILED");
      }
    }
    throw new Error("VAULT_CHECK_FAILED");
  }
}

// A read-only queue can include imported jobs whose vault link was never
// checkpointed. Resolve only unfinished sources in the current owner's scope.
export async function withCompletedSources(
  db: SupabaseClient,
  userId: string,
  jobs: import("./mining-jobs").MiningJob[],
) {
  const groups = new Map<string, typeof jobs>();
  for (const job of jobs) {
    if (
      job.status === "done" ||
      job.status === "stopped" ||
      job.status === "abandoned" ||
      job.sourceKind === "upload" ||
      !job.projectId ||
      !job.personaId
    )
      continue;
    const key = JSON.stringify([job.projectId, job.personaId]);
    const group = groups.get(key) ?? [];
    group.push(job);
    groups.set(key, group);
  }
  const restored = new Map<string, string>();
  const deadline = Date.now() + 4000;
  for (const group of groups.values()) {
    const remaining = deadline - Date.now();
    if (remaining <= 0) break;
    const scope = group[0]!;
    const completed = await completedSources(
      db,
      {
        user_id: userId,
        project_id: scope.projectId!,
        persona_id: scope.personaId!,
      },
      [...new Set(group.map((job) => job.sourceUrl))],
      remaining,
    ).catch(() => null);
    // Enrichment is optional for display only. Keep persisted queue progress.
    if (!completed) break;
    for (const job of group) {
      const vaultId = completed.get(job.sourceUrl);
      if (vaultId) restored.set(job.id, vaultId);
    }
  }
  return jobs.map((job) => {
    const vaultId = restored.get(job.id);
    return vaultId
      ? {
          ...job,
          status: "done" as const,
          vaultId,
          nextIndex: job.totalChunks,
          lastError: null,
          retryAfter: null,
        }
      : job;
  });
}
