/** Video-only policy; text/chat model choices remain unchanged. */
export const VIDEO_MINING_MODELS = ["gemini-2.5-flash-lite", "gemini-2.5-flash"] as const;
export const VIDEO_MINING_ATTEMPT_MS = 25_000;
/** A model that fails this many times in a row (503 or timeout) is skipped for a while. */
export const MODEL_BREAKER_FAILURES = 3;
export const MODEL_BREAKER_OPEN_MS = 3 * 60_000;

// Per worker instance: isolates are short-lived, so this only skips a model that is clearly down right now.
const breaker = new Map<string, { failures: number; openUntil: number }>();

export function resetVideoModelBreaker(): void {
  breaker.clear();
}

function statusOf(error: unknown): number | undefined {
  if (!(error instanceof Error)) return undefined;
  const s = "httpStatus" in error ? error.httpStatus : "status" in error ? error.status : undefined;
  return s == null ? undefined : Number(s);
}

export function shouldFailoverVideo(error: unknown): boolean {
  if (!(error instanceof Error)) return false;
  return (
    [404, 429, 500, 502, 503, 504].includes(Number(statusOf(error))) ||
    error.name === "TimeoutError"
  );
}

function tripsBreaker(error: unknown): boolean {
  return statusOf(error) === 503 || (error instanceof Error && error.name === "TimeoutError");
}

export async function runVideoMiningModels<T>(
  attempt: (model: string, signal: AbortSignal) => Promise<T>,
  timeoutMs = VIDEO_MINING_ATTEMPT_MS,
  now: () => number = Date.now,
  candidates: readonly string[] = VIDEO_MINING_MODELS,
  parent?: AbortSignal,
): Promise<T> {
  let lastError: unknown;
  const open = (m: string) => (breaker.get(m)?.openUntil ?? 0) > now();
  // If every model is open, still try them all rather than fail without a call.
  const models = candidates.every(open) ? candidates : candidates.filter((m) => !open(m));
  for (const model of models) {
    parent?.throwIfAborted();
    const controller = new AbortController();
    const timer = setTimeout(
      () => controller.abort(new DOMException("Video mining attempt timed out", "TimeoutError")),
      timeoutMs,
    );
    try {
      const value = await attempt(
        model,
        parent ? AbortSignal.any([parent, controller.signal]) : controller.signal,
      );
      breaker.delete(model);
      return value;
    } catch (error) {
      parent?.throwIfAborted();
      lastError = controller.signal.aborted ? controller.signal.reason : error;
      if (tripsBreaker(lastError)) {
        const state = breaker.get(model) ?? { failures: 0, openUntil: 0 };
        state.failures += 1;
        if (state.failures >= MODEL_BREAKER_FAILURES) {
          state.openUntil = now() + MODEL_BREAKER_OPEN_MS;
          state.failures = 0;
        }
        breaker.set(model, state);
      }
      if (!shouldFailoverVideo(lastError)) throw lastError;
    } finally {
      clearTimeout(timer);
    }
  }
  throw lastError;
}
