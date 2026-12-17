import { describe, test } from "node:test";
import assert from "node:assert/strict";
import { MINING_MONITOR_COPY, failedMiningSummary } from "./mining-monitor";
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
});

test("all affected titles are grouped with localized explanations", () => {
  const jobs = Array.from({ length: 10 }, (_, i) =>
    makeJob({
      status: "paused_quota",
      sourceLabel: "Video " + i,
      lastError: "HTTP 404 model_unavailable " + i,
    }),
  );
  const labels = new Set<string>();
  for (const lang of ["en", "mn", "ko"] as const) {
    const { reasons } = failedMiningSummary(jobs, Date.now(), lang);
    assert.equal(reasons.length, 1);
    assert.equal(reasons[0]?.count, 10);
    assert.equal(reasons[0]?.titles[9], "Video 9");
    assert.equal(reasons[0]?.code, "404");
    labels.add(reasons[0]!.error);
  }
  assert.equal(labels.size, 3);
});
