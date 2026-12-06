import type { SupabaseClient } from "@supabase/supabase-js";
import { unpackMiningCheckpoints } from "./mining-checkpoint-archive";

export async function loadMiningCheckpoints(admin: SupabaseClient, job: { results: unknown; vault_id: string | null; user_id: string }) {
  if (Array.isArray(job.results) && job.results.length) return [...job.results] as Record<string, unknown>[];
  if (!job.vault_id) return [];
  const { data, error } = await admin.from("mind_vaults").select("payload->checkpointArchive")
    .eq("id", job.vault_id).eq("user_id", job.user_id).eq("kind", "mine").maybeSingle();
  if (error) throw error;
  return unpackMiningCheckpoints(data?.checkpointArchive);
}