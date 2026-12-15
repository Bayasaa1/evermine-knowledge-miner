import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/integrations/supabase/types";

/** Resolve the paid status of either robot package target; lookup errors fail closed. */
export async function readRobotPackagePrice(client: SupabaseClient<Database>, mindId: string): Promise<number> {
  const id = mindId.slice(8);
  if (!/^[0-9a-f-]{36}$/i.test(id)) return 0;

  if (mindId.startsWith("project:")) {
    const { data, error } = await client.from("projects").select("price,plan_tiers").eq("id", id).maybeSingle();
    if (error) throw new Error("Mind pricing unavailable");
    const tiers = (data?.plan_tiers ?? null) as Record<string, unknown> | null;
    if (tiers?.["enabled"] === true || Number(data?.price ?? 0) > 0) return Number(data?.price ?? 0) || 1;
    return 0;
  }

  if (mindId.startsWith("persona:")) {
    const { data, error } = await client.from("creator_personas").select("price").eq("id", id).maybeSingle();
    if (error) throw new Error("Mind pricing unavailable");
    return Number(data?.price ?? 0);
  }

  return 0;
}
