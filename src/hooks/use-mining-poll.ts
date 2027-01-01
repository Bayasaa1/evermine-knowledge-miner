import { useCallback } from "react";
import { useServerFn } from "@tanstack/react-start";
import { useQueryClient } from "@tanstack/react-query";
import { listMiningJobs } from "@/lib/mining-jobs.functions";
import { pollQueue } from "@/lib/mining-poll";
import { useAuth } from "./use-auth";

export function useMiningPoll() {
  const client = useQueryClient();
  const { userId } = useAuth();
  const list = useServerFn(listMiningJobs);
  return useCallback(
    () => pollQueue(client, userId ?? "", (progressOnly) => list({ data: { progressOnly } })),
    [client, userId, list],
  );
}

// App-wide observers share lightweight progress. Only queue views need
// historical vault reconciliation. The server checks each claim before AI use.
export function useMiningProgress() {
  const list = useServerFn(listMiningJobs);
  return useCallback(() => list({ data: { progressOnly: true } }), [list]);
}
