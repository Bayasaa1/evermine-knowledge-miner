// Transient browser upload state, never a second persisted credential store.
export type ApiKeyEntry = {
  id: string;
  value: string;
  label: string;
  maskedTail: string;
  createdAt: number;
  lastStatus: "working" | "invalid" | "limited";
  state: "ok" | "invalid" | "exhausted";
  exhaustedAt?: number;
  usage?: { day: string; calls: number };
  rank?: number;
};

export function maskKey(value: string): string {
  return value.length <= 8 ? "••••" : `${value.slice(0, 4)}••••${value.slice(-4)}`;
}

type AccountMiningKey = { id: string; user_id: string; api_key: string; label: string; rank: number; created_at: string };

/** Canonical lane order and owner scope survive conversion to upload UI state. */
export function miningLaneEntries(rows: AccountMiningKey[], ownerId: string, laneIds: string[]): ApiKeyEntry[] {
  return laneIds.flatMap((id) => {
    const row = rows.find((key) => key.id === id && key.user_id === ownerId);
    return row ? [{ id: row.id, value: row.api_key, label: row.label,
      maskedTail: row.api_key.slice(-4), lastStatus: "working" as const,
      createdAt: new Date(row.created_at).getTime(), rank: row.rank, state: "ok" as const,
      usage: { day: new Date().toISOString().slice(0, 10), calls: 0 } }] : [];
  });
}