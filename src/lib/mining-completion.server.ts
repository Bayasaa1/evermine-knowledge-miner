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
    // Keep this predicate aligned with mind_vaults_user_kind_source_url_idx.
    // Adding project and persona here made Postgres scan both unrelated indexes
    // and decompress large payloads even for a source that had never been mined.
    for (let offset = 0; ; offset += 120) {
      const base = db
        .from("mind_vaults")
        .select("id", { count: "exact" })
        .eq("user_id", scope.user_id)
        .eq("kind", "mine");
      const lookup =
        batch.length === 1
          ? base.eq("payload->source->>url", batch[0]!)
          : base.in("payload->source->>url", batch);
      const {
        data: ids,
        error,
        count,
      } = await lookup
        .order("created_at")
        .order("id")
        .range(offset, offset + 119)
        .abortSignal(signal);
      if (error) throw error;
      if (!ids || (count !== null && ids.length !== Math.max(0, Math.min(120, count - offset))))
        throw new Error("Incomplete source lookup");

      // A single legacy URL can have hundreds of large partial checkpoints.
      // Pin verification to small ID sets, re-check scope and the current URL,
      // and never send payloads over the wire.
      for (let start = 0; start < ids.length; start += 12) {
        const verified = await db
          .from("mind_vaults")
          .select("id,project_id,persona_id,kind,payload->source->>url", { count: "exact" })
          .in(
            "id",
            ids.slice(start, start + 12).map((row) => row.id),
          )
          .eq("user_id", scope.user_id)
          .eq("payload->>status", "mined")
          .not("payload->>result", "is", null)
          .order("created_at")
          .order("id")
          .abortSignal(signal);
        if (verified.error) throw verified.error;
        if (!verified.data || (verified.count !== null && verified.count !== verified.data.length))
          throw new Error("Incomplete source verification");
        for (const row of verified.data) {
          // Keeping scope predicates in SQL here reintroduced a bitmap scan
          // across *all* project checkpoints instead of the selected IDs.
          if (
            row.project_id !== scope.project_id ||
            row.persona_id !== scope.persona_id ||
            row.kind !== "mine"
          )
            continue;
          if (batch.includes(row.url) && !found.has(row.url)) found.set(row.url, row.id);
        }
        if (batch.every((url) => found.has(url))) break;
      }
      if (ids.length < 120 || count === offset + ids.length || batch.every((url) => found.has(url)))
        break;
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
