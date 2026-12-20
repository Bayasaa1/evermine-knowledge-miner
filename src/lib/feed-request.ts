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
  const timer = setTimeout(() => controller.abort(new Error("Feed request timed out")), ms);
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
) {
  const results = await Promise.allSettled(
    (["created_at", "view_count"] as const).map((order) =>
      withFeedDeadline((signal) => read(order, signal), 6000, parent),
    ),
  );
  if (parent?.aborted) throw parent.reason;
  const rows = new Map<string, T>();
  for (const result of results) {
    if (result.status === "rejected") continue;
    for (const row of result.value) {
      if (!rows.has(row.id)) rows.set(row.id, row);
    }
  }
  const failure = results.find((result) => result.status === "rejected");
  if (!rows.size && failure) throw failure.reason;
  return [...rows.values()];
}
