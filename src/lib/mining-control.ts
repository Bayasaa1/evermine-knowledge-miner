/** Global mining switch decisions; pure so the cron gate is unit-tested. */
export const QUOTA_KEY_BACKOFF_MS = 15 * 60_000;
export const QUOTA_KEY_BACKOFF_MAX_MS = 30 * 60_000;
export const GLOBAL_BACKOFF_MS = 30 * 60_000;

export type MiningControl = { mining_paused: boolean; backoff_until: string | null } | null;

/** Missing row fails closed: no Gemini call unless mining is explicitly active. */
export function miningGateReason(control: MiningControl, now = Date.now()): "paused" | "backoff" | null {
  if (!control || control.mining_paused) return "paused";
  if (control.backoff_until && Date.parse(control.backoff_until) > now) return "backoff";
  return null;
}

/** 15 min on a fresh 429, doubling to 30 min when the key was already resting in the last hour. */
export function quotaKeyBackoffMs(previousUntil: string | null | undefined, now = Date.now()): number {
  const prev = previousUntil ? Date.parse(previousUntil) : NaN;
  return Number.isFinite(prev) && now - prev < 60 * 60_000 ? QUOTA_KEY_BACKOFF_MAX_MS : QUOTA_KEY_BACKOFF_MS;
}

/** True when no enabled key can be used right now. */
export function allKeysResting(keys: { enabled: boolean; status: string; cooldown_until: string | null }[], now = Date.now()): boolean {
  const usable = keys.filter((k) => k.enabled && k.status !== "invalid");
  if (!usable.length) return false;
  return usable.every((k) => k.status === "exhausted" || (k.cooldown_until != null && Date.parse(k.cooldown_until) > now));
}
