/** Video-only policy; text/chat model choices remain unchanged. */
export const VIDEO_MINING_MODELS = ["gemini-3.5-flash-lite", "gemini-2.5-flash"] as const;
export const VIDEO_MINING_ATTEMPT_MS = 25_000;

export function shouldFailoverVideo(error: unknown): boolean {
  if (!(error instanceof Error)) return false;
  const status = "httpStatus" in error ? error.httpStatus : "status" in error ? error.status : undefined;
  return [404, 429, 500, 502, 503, 504].includes(Number(status)) || error.name === "TimeoutError";
}

export async function runVideoMiningModels<T>(
  attempt: (model: string, signal: AbortSignal) => Promise<T>,
  timeoutMs = VIDEO_MINING_ATTEMPT_MS,
): Promise<T> {
  let lastError: unknown;
  for (const model of VIDEO_MINING_MODELS) {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(new DOMException("Video mining attempt timed out", "TimeoutError")), timeoutMs);
    try {
      return await attempt(model, controller.signal);
    } catch (error) {
      lastError = controller.signal.aborted ? controller.signal.reason : error;
      if (!shouldFailoverVideo(lastError)) throw lastError;
    } finally {
      clearTimeout(timer);
    }
  }
  throw lastError;
}