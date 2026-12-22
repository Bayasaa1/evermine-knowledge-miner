// Only for idempotent reads. Callers disable the SDK's own retry loop.
export async function readWithDeadline<T extends { status: number }>(
  read: (signal: AbortSignal) => PromiseLike<T>,
  attemptMs: number,
  parent?: AbortSignal,
): Promise<T> {
  for (let attempt = 0; ; attempt++) {
    if (parent?.aborted) throw parent.reason;
    const controller = new AbortController();
    const cancel = () => controller.abort();
    parent?.addEventListener("abort", cancel, { once: true });
    const timeout = new DOMException("Database read timed out", "TimeoutError");
    const timer = setTimeout(cancel, attemptMs);
    const stopped = new Promise<never>((_, reject) => {
      controller.signal.addEventListener(
        "abort",
        () => reject(parent?.aborted ? parent.reason : timeout),
        { once: true },
      );
    });
    try {
      const result = await Promise.race([read(controller.signal), stopped]);
      if (attempt || ![502, 503, 504].includes(result.status)) return result;
    } catch (error) {
      if (attempt || parent?.aborted || !(error instanceof Error && error.name === "TimeoutError"))
        throw error;
    } finally {
      clearTimeout(timer);
      parent?.removeEventListener("abort", cancel);
    }
    await new Promise((resolve) => setTimeout(resolve, 100 + Math.random() * 150));
  }
}
