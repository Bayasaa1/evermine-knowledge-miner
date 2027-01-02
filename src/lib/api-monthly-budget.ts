/** Pure conservative estimate. Unknown coverage never permits automatic paid routing. */
export function paidBudgetAvailable(
  limit: number,
  recorded: number | null,
  legacy: number,
): boolean {
  return (
    Number.isFinite(limit) &&
    limit > 0 &&
    recorded !== null &&
    Number.isFinite(recorded) &&
    Math.max(recorded, Number.isFinite(legacy) ? legacy : 0) < limit
  );
}
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/integrations/supabase/types";
export async function readMonthlyKeyBudget(
  db: SupabaseClient<Database>,
  owner: string,
  ids: string[],
): Promise<Map<string, number>> {
  const totals = new Map<string, number>();
  if (!ids.length) return totals;
  for (let i = 0; i < ids.length; i += 500) {
    const batch = ids.slice(i, i + 500);
    const { data, error } = await db.rpc("api_monthly_key_usage", {
      p_owner: owner,
      p_keys: batch,
    });
    if (error || !Array.isArray(data)) continue;
    for (const row of data) {
      const amount = Number(row.estimated_cost);
      if (batch.includes(row.key_id) && Number.isFinite(amount) && amount >= 0)
        totals.set(row.key_id, amount);
    }
  }
  return totals;
}
