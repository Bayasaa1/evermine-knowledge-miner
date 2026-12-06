import type { SupabaseClient } from "@supabase/supabase-js";
import { findMind } from "./minds";
import { mindDatabaseId } from "./mind-id";

/** Check every project whose knowledge can enter a persona chat. */
export async function canChatWithMind(client: SupabaseClient, userId: string, mindId: string): Promise<boolean> {
  const activePurchase = async (id: string) => {
    const { data, error } = await client.from("mind_purchases").select("id,expires_at")
      .eq("user_id", userId).eq("mind_id", id).maybeSingle();
    return !error && !!data && (!data.expires_at || new Date(data.expires_at).getTime() > Date.now());
  };
  const catalog = findMind(mindId);
  if (catalog) return catalog.hourly <= 0 || activePurchase(mindId);
  const id = mindDatabaseId(mindId);
  if (!id || (!mindId.startsWith("project:") && !mindId.startsWith("persona:"))) return true;
  const persona = mindId.startsWith("persona:");
  let query = client.from("projects").select("id,user_id,chat_access,published");
  query = persona ? query.eq("persona_id", id).eq("published", true) : query.eq("id", id);
  const { data, error } = await query;
  if (error || !data?.length) return false;
  for (const project of data) {
    if (!project.published) return false;
    if (project.user_id !== userId && project.chat_access === "subscribers" && !await activePurchase(`project:${project.id}`)) return false;
  }
  return true;
}