import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/integrations/supabase/types";
export async function readPaymentTarget(client: SupabaseClient<Database>, type: "persona" | "project", id: string) {
  if (type === "persona") {
    const { data, error } = await client.from("creator_personas").select("id,user_id,name,price,currency").eq("id", id).maybeSingle();
    if (error || !data) return null;
    const { data: published } = await client.from("projects").select("id").eq("persona_id", id).eq("published", true).limit(1);
    if (!published?.length) return null;
    return { creatorId: data.user_id, price: Number(data.price), currency: data.currency, title: data.name };
  }
  const { data, error } = await client.from("projects").select("id,user_id,title,price,currency,plan_tiers,published").eq("id", id).eq("published", true).maybeSingle();
  if (error || !data) return null;
  const tiers = data.plan_tiers as Record<string, unknown> | null;
  const month = tiers?.['month'] as { enabled?: boolean; price?: number } | undefined;
  const price = tiers?.['enabled'] === true && month?.enabled ? Number(month.price ?? data.price) : Number(data.price);
  return { creatorId: data.user_id, price, currency: data.currency, title: data.title };
}
