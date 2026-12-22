/** Bound the whole read, including time spent waiting for the SDK to acquire a session. */
export async function withFeedDeadline<T>(
  read: (signal: AbortSignal) => Promise<T>,
  ms: number,
  parent?: AbortSignal,
): Promise<T> {
  const controller = new AbortController();
  const cancel = () => controller.abort();
  if (parent?.aborted) throw parent.reason;
  parent?.addEventListener("abort", cancel, { once: true });
  const timer = setTimeout(
    () => controller.abort(new DOMException("Feed request timed out", "TimeoutError")),
    ms,
  );
  const { signal } = controller;
  const stopped = new Promise<never>((_, reject) => {
    signal.addEventListener("abort", () => reject(signal.reason), { once: true });
  });
  try {
    return await Promise.race([read(signal), stopped]);
  } finally {
    clearTimeout(timer);
    parent?.removeEventListener("abort", cancel);
  }
}

export type FeedOrder = "created_at" | "view_count";

/** Both orders contain public clips. One unavailable ordering must not hide the other. */
export async function readFeedRows<T extends { id: string }>(
  read: (order: FeedOrder, signal: AbortSignal) => Promise<T[]>,
  parent?: AbortSignal,
  limit = 0,
) {
  // If the newest page is complete, sorting it again on the server cannot add clips.
  const start = performance.now();
  let fresh: T[] = [];
  let failure: unknown;
  try {
    fresh = await withFeedDeadline((signal) => read("created_at", signal), 16000, parent);
    if (fresh.length < limit) return fresh;
  } catch (err) {
    if (parent?.aborted) throw parent.reason;
    const status = (err as { status?: number })?.status;
    if (status !== undefined && ![502, 503, 504].includes(status)) throw err;
    failure = err;
  }
  const rows = new Map(fresh.map((row) => [row.id, row]));
  const remaining = Math.max(1, 18000 - (performance.now() - start));
  try {
    const popular = await withFeedDeadline(
      (signal) => read("view_count", signal),
      Math.min(remaining, fresh.length ? 2500 : 9000),
      parent,
    );
    for (const row of popular) if (!rows.has(row.id)) rows.set(row.id, row);
  } catch (err) {
    if (parent?.aborted) throw parent.reason;
    failure ??= err;
  }
  if (!rows.size && failure) throw failure;
  return [...rows.values()];
}
