import type { UsageMeters } from "./ai-usage.functions";

const amount = (n: number | undefined) => (typeof n === "number" && Number.isFinite(n) ? n : 0);

// Ignore incomplete responses without replacing the last known account totals.
export function displayMeters(m: Partial<UsageMeters> | null | undefined): UsageMeters | null {
  if (!m || !Number.isFinite(m.totalCalls)) return null;
  return {
    totalCalls: amount(m.totalCalls),
    totalTokens: amount(m.totalTokens),
    todayCalls: amount(m.todayCalls),
    todayTokens: amount(m.todayTokens),
    totalCost: amount(m.totalCost),
    todayCost: amount(m.todayCost),
    lastCallAt: m.lastCallAt ?? null,
    providers: Array.isArray(m.providers)
      ? m.providers
          .filter((p) => typeof p?.provider === "string")
          .map((p) => ({
            ...p,
            calls: amount(p.calls),
            callsToday: amount(p.callsToday),
            cost: amount(p.cost),
            inputTokens: amount(p.inputTokens),
            outputTokens: amount(p.outputTokens),
            todayTokens: amount(p.todayTokens),
            totalTokens: amount(p.totalTokens),
          }))
      : [],
    byRoleToday: Array.isArray(m.byRoleToday)
      ? m.byRoleToday
          .filter((r) => r?.role)
          .map((r) => ({
            role: r.role,
            cost: amount(r.cost),
            tokens: amount(r.tokens),
            calls: amount(r.calls),
          }))
      : [],
  };
}
