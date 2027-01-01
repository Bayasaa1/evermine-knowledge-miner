import type { QueryClient } from "@tanstack/react-query";
import type { MiningJob } from "./mining-jobs";

// Reconcile imported vaults at most once per five minutes per signed-in tab.
// A changed job always wins over a previous display-only reconciliation.
export async function pollQueue(
  client: QueryClient,
  owner: string,
  read: (progressOnly: boolean) => Promise<MiningJob[]>,
) {
  if (!owner) return [];
  const key = ["queue-completions", owner];
  const state = client.getQueryState<MiningJob[]>(key);
  if (state?.status === "error" && Date.now() - state.errorUpdatedAt < 60_000) throw state.error;
  if (!state?.data || Date.now() - state.dataUpdatedAt >= 300_000) {
    return client.fetchQuery({
      queryKey: key,
      queryFn: () => read(false),
      retry: false,
      gcTime: 300_000,
    });
  }
  const previous = new Map(
    state.data.filter((job) => job.status === "done" && job.vaultId).map((job) => [job.id, job]),
  );
  const current = await client.fetchQuery({
    queryKey: ["mining-jobs", owner, "progress"],
    queryFn: () => read(true),
    staleTime: 0,
    retry: false,
  });
  return current.map((job) => {
    const saved = previous.get(job.id);
    return saved && saved.updatedAt === job.updatedAt && !job.vaultId && job.status !== "done"
      ? saved
      : job;
  });
}
