export function isSafeHttpsUrl(v: string): boolean {
  if (!v) return true;
  try { return new URL(v).protocol === "https:"; } catch { return false; }
}

/** Revenue summary from the creator's orders: only approved orders count as earned. */
export function summarizeSales(rows: Array<{ amount: number; status: string }>, commission = 0) {
  const gross = rows.filter((r) => r.status === "approved").reduce((s, r) => s + r.amount, 0);
  const pending = rows.filter((r) => r.status === "submitted").reduce((s, r) => s + r.amount, 0);
  return { gross, net: Math.round(gross * (1 - commission) * 100) / 100, pending };
}

/** No FX conversion: never add sales denominated in different currencies. */
export function summarizeSalesByCurrency(rows: Array<{ amount: number; status: string; currency: string }>, commission = 0) {
  const groups = new Map<string, typeof rows>();
  for (const row of rows) {
    const currency = row.currency.trim().toUpperCase();
    const group = groups.get(currency) ?? [];
    group.push(row);
    groups.set(currency, group);
  }
  return Array.from(groups, ([currency, group]) => ({ currency, ...summarizeSales(group, commission) }));
}
