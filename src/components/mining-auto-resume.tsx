/**
 * Opening the app continues mining like a playlist, in the order videos were
 * added. With several Gemini keys, several videos mine at the same time: one
 * lane per key (up to 5), each lane starting on its own key and falling back to
 * the others only when its key runs out. Respects the global mining_control
 * pause/backoff switch and applies exponential client backoff on failing jobs
 * so stuck queues never spin or burn Gemini quota.
 */
import { useMiningProgress } from "@/hooks/use-mining-poll";
import { useEffect, useRef } from "react";
import { useServerFn } from "@tanstack/react-start";
import { useQueryClient } from "@tanstack/react-query";

import {
  getMiningControlGate,
  miningLaneCount,
  runNextChunk,
} from "@/lib/mining-jobs.functions";
import {
  autoResumeBackoffMs,
  isModelUnavailableMessage,
  MINING_ACTIVE_WINDOW,
  MINING_POLL_MS,
  miningLeaseState,
  orderMiningQueue,
  miningRecoveryBatch,
  type MiningJob,
} from "@/lib/mining-jobs";
import { useAuth } from "@/hooks/use-auth";

const RUNNABLE = new Set(["queued", "running", "paused_quota", "error"]);

export type AutoResumeBackoffEntry = { count: number; until: number };

export function shouldSkipAutoResumeJob(
  job: Pick<MiningJob, "id" | "retryAfter" | "lastError">,
  backoffs: Map<string, AutoResumeBackoffEntry>,
  now = Date.now(),
): boolean {
  const local = backoffs.get(job.id);
  if (local && local.until > now) return true;
  if (job.retryAfter && new Date(job.retryAfter).getTime() > now) return true;
  return false;
}

export function recordAutoResumeFailure(
  backoffs: Map<string, AutoResumeBackoffEntry>,
  jobId: string,
  lastError: string | null | undefined,
  now = Date.now(),
): number {
  const count = (backoffs.get(jobId)?.count ?? 0) + 1;
  const until = now + autoResumeBackoffMs(count, isModelUnavailableMessage(lastError));
  backoffs.set(jobId, { count, until });
  return until;
}

function playlistOrder(
  jobs: MiningJob[],
  backoffs: Map<string, AutoResumeBackoffEntry>,
  now = Date.now(),
): MiningJob[] {
  const runnable = jobs
    .filter((j) => RUNNABLE.has(j.status) && j.nextIndex < j.totalChunks)
    .filter((j) => j.sourceKind !== "upload");
  // Bounded working set: only the first few videos in order are mined; a resting
  // one yields to another inside the window, never to video #40.
  return orderMiningQueue(runnable)
    .slice(0, MINING_ACTIVE_WINDOW)
    .filter((j) => !shouldSkipAutoResumeJob(j, backoffs, now))
    // A job the background worker (or another tab) holds is left alone; the
    // server's atomic claim still has the final say.
    .filter((j) => miningLeaseState(j.status, j.updatedAt, now) !== "held");
}

export function MiningAutoResume() {
  const { isAuthenticated, userId } = useAuth();
  const checkGate = useServerFn(getMiningControlGate);
  const list = useMiningProgress();
  const lanes = useServerFn(miningLaneCount);
  const step = useServerFn(runNextChunk);
  const qc = useQueryClient();
  const running = useRef(false);
  const backoffsRef = useRef(new Map<string, AutoResumeBackoffEntry>());

  useEffect(() => {
    if (!isAuthenticated || !userId) return;
    let cancelled = false;
    let timer: number | null = null;
    // Idle or globally paused accounts re-check every 5 minutes instead of every 8s.
    let idle = false;

    const drive = async () => {
      if (running.current || cancelled || document.hidden) return;
      running.current = true;
      try {
        // Hard global pause/backoff check before listing jobs or starting any lane.
        const gateRes = await checkGate();
        if (gateRes.gate) {
          idle = true;
          return;
        }
        const jobs = await qc.fetchQuery({
          queryKey: ["mining-jobs", userId, "progress"], queryFn: list, staleTime: MINING_POLL_MS, retry: false,
        });
        if (cancelled || document.hidden) return;
        const { queue, probe } = miningRecoveryBatch(playlistOrder(jobs, backoffsRef.current));
        // Nothing runnable or every candidate is resting: back off quietly.
        if (!queue.length) {
          idle = true;
          return;
        }
        idle = false;
        const laneCount = probe ? 1 : await lanes().catch(() => 1);
        let haltedByGate = false;
        // Lane 0 is the Studio screen's own key; auto lanes start at 1 so a
        // video the creator is watching mine is never on the same key.
        const lane = async (n: number) => {
          while (!cancelled && !haltedByGate) {
            const job = queue.shift();
            if (!job) return;
            let current = job;
            while (!cancelled && !haltedByGate && current.nextIndex < current.totalChunks) {
              try {
                const prevIndex = current.nextIndex;
                const res = await step({ data: { jobId: current.id, lane: n } });
                if (res.paused) {
                  haltedByGate = true;
                  idle = true;
                  return;
                }
                current = res.job;
                if (res.done || current.nextIndex > prevIndex) {
                  backoffsRef.current.delete(current.id);
                } else if (
                  current.status === "error" ||
                  current.status === "abandoned" ||
                  current.status === "paused_quota"
                ) {
                  recordAutoResumeFailure(backoffsRef.current, current.id, current.lastError);
                }
                // On the Home Feed nobody watches the mining list; skip refreshes there.
                if (window.location.pathname !== "/") {
                  void qc.invalidateQueries({ queryKey: ["mining-jobs", userId] });
                }
                // Stay on this video while parts succeed (a saved part returns "queued").
                if (
                  probe ||
                  res.busy ||
                  res.done ||
                  (current.status !== "running" && current.status !== "queued")
                ) {
                  break;
                }
              } catch (err) {
                const msg = err instanceof Error ? err.message : String(err);
                recordAutoResumeFailure(backoffsRef.current, current.id, msg);
                break;
              }
            }
          }
        };
        // One awaited lane per healthy key (max 5); each lane starts on its own key.
        await Promise.all(Array.from({ length: Math.max(1, laneCount) }, (_, i) => lane(i + 1)));
      } catch {
        // Fail closed when gate/network check fails: back off 5 minutes. The server worker remains independent.
        idle = true;
      } finally {
        running.current = false;
      }
    };

    const schedule = () => {
      if (cancelled) return;
      timer = window.setTimeout(async () => {
        await drive();
        schedule();
      }, idle ? 5 * 60_000 : MINING_POLL_MS);
    };

    const wake = () => {
      if (document.hidden || cancelled || running.current) return;
      if (timer !== null) window.clearTimeout(timer);
      void drive().then(schedule);
    };
    document.addEventListener("visibilitychange", wake);
    window.addEventListener("online", wake);
    void drive().then(schedule);
    return () => {
      cancelled = true;
      document.removeEventListener("visibilitychange", wake);
      window.removeEventListener("online", wake);
      if (timer !== null) window.clearTimeout(timer);
    };
  }, [isAuthenticated, userId, checkGate, list, lanes, step, qc]);

  return null;
}
