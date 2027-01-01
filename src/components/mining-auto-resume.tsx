/**
 * Opening the app continues mining like a playlist, in the order videos were
 * added. With several Gemini keys, several videos mine at the same time: one
 * lane per key (up to 5), each lane starting on its own key and falling back to
 * the others only when its key runs out. Waiting (out-of-tokens) videos are
 * skipped until their resume time; the creator's Pause / Stop always wins, and
 * the background worker covers the time the app is closed.
 */
import { useMiningProgress } from "@/hooks/use-mining-poll";
import { useEffect, useRef } from "react";
import { useServerFn } from "@tanstack/react-start";
import { useQueryClient } from "@tanstack/react-query";

import { miningLaneCount, runNextChunk } from "@/lib/mining-jobs.functions";
import { MINING_ACTIVE_WINDOW, MINING_POLL_MS, miningLeaseState, orderMiningQueue, type MiningJob } from "@/lib/mining-jobs";
import { useAuth } from "@/hooks/use-auth";

const RUNNABLE = new Set(["queued", "running", "paused_quota", "error"]);


function playlistOrder(jobs: MiningJob[]): MiningJob[] {
  const runnable = jobs
    .filter((j) => RUNNABLE.has(j.status) && j.nextIndex < j.totalChunks)
    .filter((j) => j.sourceKind !== "upload");
  // Bounded working set: only the first few videos in order are mined; a resting
  // one yields to another inside the window, never to video #40.
  return orderMiningQueue(runnable)
    .slice(0, MINING_ACTIVE_WINDOW)
    .filter((j) => !j.retryAfter || new Date(j.retryAfter).getTime() <= Date.now())
    // A job the background worker (or another tab) holds is left alone; the
    // server's atomic claim still has the final say.
    .filter((j) => miningLeaseState(j.status, j.updatedAt) !== "held");
}

export function MiningAutoResume() {
  const { isAuthenticated, userId } = useAuth();
  const list = useMiningProgress();
  const lanes = useServerFn(miningLaneCount);
  const step = useServerFn(runNextChunk);
  const qc = useQueryClient();
  const running = useRef(false);

  useEffect(() => {
    if (!isAuthenticated || !userId) return;
    let cancelled = false;
    let timer: number | null = null;
    // Idle accounts re-check every few minutes instead of every poll tick.
    let idle = false;

    const drive = async () => {
      if (running.current || cancelled || document.hidden) return;
      running.current = true;
      try {
        const jobs = await qc.fetchQuery({
          queryKey: ["mining-jobs", userId, "progress"], queryFn: list, staleTime: MINING_POLL_MS, retry: false,
        });
        if (cancelled || document.hidden) return;
        const queue = playlistOrder(jobs);
        // Nothing queued or running: back off so the feed isn't disturbed.
        if (!queue.length) { idle = true; return; }
        idle = false;
        const laneCount = await lanes().catch(() => 1);
        // Lane 0 is the Studio screen's own key; auto lanes start at 1 so a
        // video the creator is watching mine is never on the same key.
        const lane = async (n: number) => {
          while (!cancelled) {
            const job = queue.shift();
            if (!job) return;
            let current = job;
            while (!cancelled && current.nextIndex < current.totalChunks) {
              // Lease respected: a video another lane, tab or the Studio is
              // driving is skipped, so no part is mined twice.
              const res = await step({ data: { jobId: current.id, respectLease: true, lane: n } });
              current = res.job;
              // On the Home Feed nobody watches the mining list; skip refreshes there.
              if (window.location.pathname !== "/") {
                void qc.invalidateQueries({ queryKey: ["mining-jobs", userId] });
              }
              // Stay on this video while parts succeed (a saved part returns "queued").
              if (res.busy || res.done || (current.status !== "running" && current.status !== "queued")) break;
            }
            // A busy or resting video never stops the playlist: it keeps its short
            // retry timer and the next video is mined right away.
          }
        };
        // One awaited lane per healthy key (max 5); each lane starts on its own key.
        await Promise.all(Array.from({ length: Math.max(1, laneCount) }, (_, i) => lane(i + 1)));
      } catch {
        idle = true; // Back off after an outage. The server worker remains independent.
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

    void drive().then(schedule);
    return () => {
      cancelled = true;
      if (timer !== null) window.clearTimeout(timer);
    };
  }, [isAuthenticated, userId, list, lanes, step, qc]);

  return null;
}
