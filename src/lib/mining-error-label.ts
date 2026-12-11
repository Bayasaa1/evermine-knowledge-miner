/** Short code for the newest mining error, shown on the Live mining screen. */
export type MiningErrorCode = "429" | "503" | "404" | "timeout" | "no key" | "no active worker" | "error";

export function miningErrorCode(message: string): MiningErrorCode {
  const m = message.toLowerCase();
  if (/timed? ?out|timeout/.test(m)) return "timeout";
  if (/429|quota|too many requests|rate/.test(m)) return "429";
  if (/503|high demand|unavailable|busy/.test(m)) return "503";
  if (/404|changed its free gemini models|not found/.test(m)) return "404";
  if (/gemini key|api manager|no working ai key/.test(m)) return "no key";
  return "error";
}

/** Newest error among the given jobs, or "no active worker" when live jobs sit untouched past the lease. */
export function latestMiningError(
  jobs: { status: string; lastError: string | null; updatedAt: string }[],
  staleMs: number,
  now = Date.now(),
): { code: MiningErrorCode; message: string; at: string } | null {
  const withError = jobs.filter((j) => j.lastError).sort((a, b) => b.updatedAt.localeCompare(a.updatedAt))[0];
  const live = jobs.filter((j) => j.status === "queued" || j.status === "running");
  const newest = live.reduce((t, j) => Math.max(t, Date.parse(j.updatedAt) || 0), 0);
  if (live.length && now - newest > staleMs) {
    return { code: "no active worker", message: "No worker has touched the queue recently.", at: new Date(newest).toISOString() };
  }
  if (!withError?.lastError) return null;
  return { code: miningErrorCode(withError.lastError), message: withError.lastError, at: withError.updatedAt };
}
