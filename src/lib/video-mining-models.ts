/** Video-only policy; text/chat model choices remain unchanged. */
export const VIDEO_MINING_MODELS = ["gemini-3.5-flash-lite", "gemini-2.5-flash"] as const;
export const VIDEO_MINING_ATTEMPT_MS = 25_000;
/** A model that fails this many times in a row (503 or timeout) is skipped for a while. */
export const MODEL_BREAKER_FAILURES = 3;
export const MODEL_BREAKER_OPEN_MS = 3 * 60_000;

// Per worker instance: isolates are short-lived, so this only skips a model that is clearly down right now.
const breaker = new Map<string, { failures: number; openUntil: number }>();

export function resetVideoModelBreaker(): void { breaker.clear(); }

function statusOf(error: unknown): number | undefined {
  if (!(error instanceof Error)) return undefined;
  const s = "httpStatus" in error ? error.httpStatus : "status" in error ? error.status : undefined;
  return s == null ? undefined : Number(s);
}

export function shouldFailoverVideo(error: unknown): boolean {
  if (!(error instanceof Error)) return false;
  return [404, 429, 500, 502, 503, 504].includes(Number(statusOf(error))) || error.name === "TimeoutError";
}

function tripsBreaker(error: unknown): boolean {
  return statusOf(error) === 503 || (error instanceof Error && error.name === "TimeoutError");
}

export async function runVideoMiningModels<T>(
  attempt: (model: string, signal: AbortSignal) => Promise<T>,
  timeoutMs = VIDEO_MINING_ATTEMPT_MS,
  now: () => number = Date.now,
  available?: (model: string) => Promise<boolean>,
): Promise<T> {
  let lastError: unknown;
  const open = (m: string) => (breaker.get(m)?.openUntil ?? 0) > now();
  // If every model is open, still try them all rather than fail without a call.
  const models = VIDEO_MINING_MODELS.every(open) ? [...VIDEO_MINING_MODELS] : VIDEO_MINING_MODELS.filter((m) => !open(m));
  for (const model of models) {
    // Preserve direct 404 failover. On congestion keep the original retry
    // signal if this credential no longer lists the configured fallback.
    if (model !== VIDEO_MINING_MODELS[0] && available && statusOf(lastError) !== 404 && !await available(model)) {
      if (lastError) throw lastError;
      // Only the fallback was selected by the breaker. Probe primary once.
      models.push(VIDEO_MINING_MODELS[0]);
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
      if (statusOf(failure) === 404 && lastError) throw lastError;
      lastError = failure;
      if (tripsBreaker(lastError)) {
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
