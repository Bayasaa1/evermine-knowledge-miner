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
  // A newly paid persona requires its own verified pass; legacy free personas keep project-level guards.
  let personaPass = false;
  if (persona) {
    const { data: owner, error: ownerError } = await client.from("creator_personas").select("user_id,price").eq("id", id).maybeSingle();
    if (ownerError) return false;
    if (owner && Number(owner.price) > 0 && owner.user_id !== userId) {
      const { data: pass, error } = await client.from("subscriptions").select("id,expires_at").eq("user_id", userId).eq("target_type", "persona").eq("target_id", id).maybeSingle();
      personaPass = !error && !!pass && (!pass.expires_at || Date.parse(pass.expires_at) > Date.now());
      if (!personaPass) return false;
    }
  }
  let query = client.from("projects").select("id,user_id,chat_access,published");
  query = persona ? query.eq("persona_id", id).eq("published", true) : query.eq("id", id);
  const { data, error } = await query;
  if (error || !data?.length) return false;
  for (const project of data) {
    if (!project.published) return false;
    if (project.user_id !== userId && project.chat_access === "subscribers" && !personaPass && !await activePurchase(`project:${project.id}`)) return false;
  }
  return true;
}