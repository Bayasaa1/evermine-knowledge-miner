import type { SupabaseClient } from "@supabase/supabase-js";

/** Conditional cleanup never discards unfinished work or a creator's restart. */
export async function clearFinalizedJobResults(admin: SupabaseClient, jobId: string, userId: string, vaultId: string) {
  const { error } = await admin.from("mining_jobs").update({ results: [] })
    .eq("id", jobId).eq("user_id", userId).eq("status", "done").eq("vault_id", vaultId);
  if (error) throw error;
}