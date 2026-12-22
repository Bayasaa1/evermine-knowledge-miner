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
export async function completedSources(db: SupabaseClient, scope: Scope, urls: string[]) {
  const found = new Map<string, string>();
  if (!scope.persona_id || !scope.project_id) return found;
  for (let i = 0; i < urls.length; i += 40) {
    const { data, error } = await db.from("mind_vaults")
      .select("id,payload->source->>url")
      .eq("user_id", scope.user_id).eq("kind", "mine")
      .eq("project_id", scope.project_id).eq("persona_id", scope.persona_id)
      .in("payload->source->>url", urls.slice(i, i + 40))
      .eq("payload->>status", "mined").not("payload->>result", "is", null)
      .order("created_at", { ascending: true });
    if (error) throw error;
    for (const row of data ?? []) {
      if (row.url && !found.has(row.url)) found.set(row.url, row.id);
    }
  }
  return found;
}

// Reuse the existing Mind even if history was cleared or the queue snapshot
// predates the vault. A lost lease must never fall through to a model call.
export async function linkCompletedSource(db: SupabaseClient, job: Candidate) {
  const vaultId = (await completedSources(db, job, [job.source_url])).get(job.source_url);
  if (!vaultId) return null;
  const { data, error } = await db.from("mining_jobs")
    .update({ status: "done", vault_id: vaultId, retry_after: null, last_error: null })
    .eq("id", job.id).eq("user_id", job.user_id)
    .eq("status", job.status).eq("updated_at", job.updated_at)
    .is("vault_id", null).select("updated_at").maybeSingle();
  if (error) throw error;
  return data ? { vaultId, updatedAt: data.updated_at } : "stale";
}

// A read-only queue can include imported jobs whose vault link was never
// checkpointed. Resolve only unfinished sources in the current owner's scope.
export async function withCompletedSources(
  db: SupabaseClient, userId: string, jobs: import("./mining-jobs").MiningJob[],
) {
  const groups = new Map<string, typeof jobs>();
  for (const job of jobs) {
    if (job.status === "done" || job.sourceKind === "upload" || !job.projectId || !job.personaId) continue;
    const key = JSON.stringify([job.projectId, job.personaId]);
    const group = groups.get(key) ?? [];
    group.push(job);
    groups.set(key, group);
  }
  const restored = new Map<string, string>();
  for (const group of groups.values()) {
    const scope = group[0]!;
    const completed = await completedSources(db, {
      user_id: userId, project_id: scope.projectId!, persona_id: scope.personaId!,
    }, [...new Set(group.map((job) => job.sourceUrl))]);
    for (const job of group) {
      const vaultId = completed.get(job.sourceUrl);
      if (vaultId) restored.set(job.id, vaultId);
    }
  }
  return jobs.map((job) => {
    const vaultId = restored.get(job.id);
    return vaultId
      ? { ...job, status: "done" as const, vaultId, nextIndex: job.totalChunks, lastError: null, retryAfter: null }
      : job;
  });
}
