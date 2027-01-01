/** Video-only policy; text/chat model choices remain unchanged. */
export const VIDEO_MINING_MODELS = ["gemini-3.5-flash-lite", "gemini-2.5-flash"] as const;
/**
 * Deprecated fallback models skipped unconditionally in live video mining after
 * production ai_usage_events recorded 1,547 HTTP 404 responses (0 successes after 2026-12-16).
 */
export const SKIPPED_VIDEO_FALLBACK_MODELS: ReadonlySet<string> = new Set(["gemini-2.5-flash"]);
export const VIDEO_MINING_ATTEMPT_MS = 25_000;
/** A model that fails this many times in a row (503 or timeout) is skipped for a while. */
export const MODEL_BREAKER_FAILURES = 3;
export const MODEL_BREAKER_OPEN_MS = 3 * 60_000;
/** A model that returns HTTP 404 is skipped immediately for 1 hour. */
export const MODEL_404_BREAKER_OPEN_MS = 60 * 60_000;

// Per worker instance: isolates are short-lived, so this only skips a model that is clearly down right now.
const breaker = new Map<string, { failures: number; openUntil: number }>();

export function resetVideoModelBreaker(): void { breaker.clear(); }

function statusOf(error: unknown): number | undefined {
  if (!(error instanceof Error)) return undefined;
  const s = "httpStatus" in error ? error.httpStatus : "status" in error ? error.status : undefined;
  return s == null ? undefined : Number(s);
}

export function classifyVideoMiningError(
  error: unknown,
): "congested_503" | "quota_429" | "model_404" | "other" {
  const status = statusOf(error);
  if (status === 404) return "model_404";
  if (status === 429) return "quota_429";
  if (status === 503 || status === 500 || status === 502 || status === 504 || (error instanceof Error && error.name === "TimeoutError")) {
    return "congested_503";
  }
  return "other";
}

export function shouldFailoverVideo(error: unknown): boolean {
  if (!(error instanceof Error)) return false;
  return [404, 429, 500, 502, 503, 504].includes(Number(statusOf(error))) || error.name === "TimeoutError";
}

function tripsBreaker(error: unknown): boolean {
  const s = statusOf(error);
  return s === 503 || s === 404 || (error instanceof Error && error.name === "TimeoutError");
}

export async function runVideoMiningModels<T>(
  attempt: (model: string, signal: AbortSignal) => Promise<T>,
  timeoutMs = VIDEO_MINING_ATTEMPT_MS,
  now: () => number = Date.now,
  available?: (model: string) => Promise<boolean>,
  opts?: { allowSkippedFallback?: boolean },
): Promise<T> {
  let lastError: unknown;
  const open = (m: string) => (breaker.get(m)?.openUntil ?? 0) > now();
  const candidates = opts?.allowSkippedFallback
    ? [...VIDEO_MINING_MODELS]
    : VIDEO_MINING_MODELS.filter((m, idx) => idx === 0 || !SKIPPED_VIDEO_FALLBACK_MODELS.has(m));
  // If every candidate is open, still probe them all rather than fail without a call.
  const models = candidates.every(open) ? [...candidates] : candidates.filter((m) => !open(m));
  for (const model of models) {
    // Check availability before switching to any fallback model so retired models
    // never mask a primary 503/429 congestion signal with a fallback HTTP 404.
    if (model !== VIDEO_MINING_MODELS[0] && available && !(await available(model))) {
      if (lastError) throw lastError;
      if (!models.includes(VIDEO_MINING_MODELS[0])) models.push(VIDEO_MINING_MODELS[0]);
      continue;
    }
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(new DOMException("Video mining attempt timed out", "TimeoutError")), timeoutMs);
    try {
      const value = await attempt(model, controller.signal);
      breaker.delete(model);
      return value;
    } catch (error) {
      const failure = controller.signal.aborted ? controller.signal.reason : error;
      const failureStatus = statusOf(failure);
      // Never let a fallback HTTP 404 mask an earlier primary 503/429 congestion error.
      if (failureStatus === 404) {
        breaker.set(model, { failures: 0, openUntil: now() + MODEL_404_BREAKER_OPEN_MS });
        if (lastError) throw lastError;
      }
      lastError = failure;
      if (failureStatus !== 404 && tripsBreaker(lastError)) {
        const state = breaker.get(model) ?? { failures: 0, openUntil: 0 };
        state.failures += 1;
        if (state.failures >= MODEL_BREAKER_FAILURES) { state.openUntil = now() + MODEL_BREAKER_OPEN_MS; state.failures = 0; }
        breaker.set(model, state);
      }
      if (!shouldFailoverVideo(lastError)) throw lastError;
    } finally {
      clearTimeout(timer);
    }
  }
  throw lastError;
}
