import { describe, test } from "node:test";
import assert from "node:assert/strict";
import {
  MINING_MONITOR_COPY,
  buildAssistantHandoffPrompt,
  failedMiningSummary,
  findDuplicateSources,
  isJobRetryable,
  paginateMiningJobs,
  summarizeMiningStats,
} from "./mining-monitor";
import { MINING_LEASE_STALE_MS, type MiningJob } from "@/lib/mining-jobs";

function makeJob(overrides: Partial<MiningJob>): MiningJob {
  return {
    id: "11111111-1111-4111-8111-111111111111",
    sourceUrl: "https://youtube.com/watch?v=abc",
    sourceKind: "youtube",
    sourceLabel: "Demo Video",
    playlistId: null,
    queuePosition: 0,
    assessment: {
      videoContext: "Podcast",
      primaryFocus: "Knowledge / QA",
      customInstructions: "",
      speakerIdentity: "",
      sourceTitle: "",
      sourceDescription: "",
      sourcePublishedAt: "",
      sourceDurationLabel: "",
      sourceChannel: "",
      outputLanguage: "en",
      miningMode: "auto",
    },
    chunks: [],
    nextIndex: 0,
    totalChunks: 2,
    status: "done",
    vaultId: null,
    lastError: null,
    retryAfter: null,
    updatedAt: "2026-12-17T00:00:00.000Z",
    ...overrides,
  };
}

describe("mining-monitor", () => {
  test("EN, MN, and KO copy tables share identical keys", () => {
    const enKeys = Object.keys(MINING_MONITOR_COPY.en).sort();
    assert.deepEqual(Object.keys(MINING_MONITOR_COPY.mn).sort(), enKeys);
    assert.deepEqual(Object.keys(MINING_MONITOR_COPY.ko).sort(), enKeys);
  });

  test("summarizes failed and stalled jobs without counting active held leases", () => {
    const now = Date.parse("2026-12-17T00:15:00.000Z");
    const staleAt = new Date(now - MINING_LEASE_STALE_MS - 30_000).toISOString();
    const freshAt = new Date(now - 30_000).toISOString();

    const summary = failedMiningSummary(
      [
        makeJob({
          id: "1",
          status: "error",
          sourceLabel: "Failed Video",
          lastError: "HTTP 503 overloaded",
          updatedAt: freshAt,
        }),
        makeJob({
          id: "2",
          status: "abandoned",
          sourceLabel: "Abandoned Video",
          lastError: "timeout waiting",
          updatedAt: staleAt,
        }),
        makeJob({ id: "3", status: "running", sourceLabel: "Stalled Video", updatedAt: staleAt }),
        makeJob({ id: "4", status: "running", sourceLabel: "Active Video", updatedAt: freshAt }),
        makeJob({ id: "5", status: "done", sourceLabel: "Done Video", updatedAt: freshAt }),
      ],
      now,
    );

    assert.equal(summary.failedCount, 2);
    assert.equal(summary.stalledCount, 1);
    assert.equal(summary.retryableCount, 3);
    assert.equal(summary.reasons.length, 3);
    assert.equal(summary.reasons[0]?.code, "503");
  });

  test("paginates 13+ past jobs, detects duplicate sources, checks retryability, and builds Assistant handoff prompts", () => {
    const jobs = Array.from({ length: 15 }, (_, idx) =>
      makeJob({
        id: `job-${idx + 1}`,
        sourceUrl: idx === 1 || idx === 2 ? "https://youtube.com/watch?v=dup/" : `https://youtube.com/watch?v=v${idx}`,
        sourceLabel: `Lecture ${idx + 1}`,
        status: idx === 14 ? "error" : "done",
        nextIndex: idx === 14 ? 1 : 2,
        totalChunks: 2,
      }),
    );

    const page1 = paginateMiningJobs(jobs, 1, 12);
    assert.equal(page1.items.length, 12);
    assert.equal(page1.page, 1);
    assert.equal(page1.totalPages, 2);
    assert.equal(page1.totalItems, 15);

    const page2 = paginateMiningJobs(jobs, 2, 12);
    assert.equal(page2.items.length, 3);
    assert.equal(page2.items[2]?.id, "job-15");

    const dupes = findDuplicateSources(jobs);
    assert.equal(dupes.has("https://youtube.com/watch?v=dup"), true);

    const stats = summarizeMiningStats(jobs);
    assert.equal(stats.totalJobs, 15);
    assert.equal(stats.doneJobs, 14);
    assert.equal(stats.doneChunks, 29);
    assert.equal(stats.totalChunks, 30);
    assert.equal(stats.duplicateCount, 1);

    assert.equal(isJobRetryable(jobs[14]!), true);
    assert.equal(isJobRetryable(jobs[0]!), false);
    assert.match(buildAssistantHandoffPrompt(jobs[0]!, "mn"), /Lecture 1/);
  });
});
