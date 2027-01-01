import { test } from "node:test";
import assert from "node:assert/strict";
import { snapshot, pace, groupAlerts } from "./mining-insights";
import type { MiningJob } from "./mining-jobs";
const now = Date.parse("2026-05-01T12:00:00Z");
const job = (id: string, status: string, nextIndex = 2, age = 0) =>
  ({
    id,
    status,
    projectId: "p",
    totalChunks: 10,
    nextIndex,
    updatedAt: new Date(now - age).toISOString(),
  }) as MiningJob;
test("separate stale, held, paused, and retrying work from finished history", () => {
  const s = snapshot(
    [
      job("a", "running"),
      job("b", "running", 1, 361000),
      job("c", "paused_user"),
      job("d", "done"),
      job("e", "stopped"),
      { ...job("f", "error"), retryAfter: new Date(now + 90000).toISOString() },
    ],
    now,
  );
  assert.deepEqual([s.active, s.stale, s.paused, s.cooling, s.remaining], [1, 1, 1, 1, 25]);
  assert.equal(s.retryAt, now + 90000);
});
test("completion is counted, added jobs and reset counters never inflate throughput", () => {
  const start = snapshot([job("a", "running", 8), job("b", "running", 6)], now);
  const end = snapshot(
    [job("a", "done", 10), job("b", "running", 1), job("new", "running", 8)],
    now + 60000,
  );
  assert.deepEqual(pace(start, end), { rate: 2, minutes: 6 });
  assert.equal(pace(start, start), null);
  assert.equal(pace(start, snapshot([job("a", "running", 8)], now + 60000)), null);
});
test("attention survives a page of completed jobs and repeated snapshots", () => {
  const jobs = Array.from({ length: 30 }, (_, i) => job(String(i), "done", 10));
  const slow = job("slow", "running", 2, 400000);
  const groups = groupAlerts(
    [
      ...jobs,
      slow,
      slow,
      job("next", "queued"),
      job("x", "paused_user"),
      { ...job("e", "error"), retryAfter: new Date(now + 5000).toISOString() },
    ],
    now,
  );
  assert.deepEqual(
    groups.map((g) => [g.kind, g.count]),
    [
      ["stale", 1],
      ["progress", 2],
      ["done", 30],
    ],
  );
});
test("separate destination projects and suppress historical completions", () => {
  const groups = groupAlerts(
    [
      job("a", "done"),
      { ...job("b", "done"), projectId: "other" },
      job("c", "done", 10, 9 * 86400000),
    ],
    now,
  );
  assert.equal(groups.length, 2);
});
