/** Missing IDs are stale selections; only rows already read under the owner scope qualify. */
export function remainingOwnedVaults<T extends { id: string }>(rows: readonly T[], requestedIds: readonly string[]): T[] {
  const requested = new Set(requestedIds);
  return rows.filter((row) => requested.has(row.id));
}