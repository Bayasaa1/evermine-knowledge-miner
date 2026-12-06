import { test } from "node:test";
import assert from "node:assert/strict";
import { runMiningBatch, MAX_JOBS_PER_RUN } from "./mining-batch";

test("one invocation awaits up to five independent checkpoints concurrently", async () => {
  assert.equal(MAX_JOBS_PER_RUN, 5);
  let started = 0;
  let release: (() => void) | undefined;
  const gate = new Promise<void>(resolve => { release = resolve; });
  const pending = runMiningBatch(Array.from({ length: 6 }, (_, i) => ({ id: String(i), updated_at: "lease" })), async () => {
    started += 1;
    await gate;
    return "saved";
  });
  assert.equal(started, 5);
  release?.();
  const results = await pending;
  assert.equal(results.length, 5);
  assert.ok(results.every(result => result.status === "fulfilled"));
});

test("one user's failure does not stop or abandon other users' awaited checkpoints", async () => {
  const completed: string[] = [];
  const results = await runMiningBatch([{ id: "quota-user", updated_at: "a" }, { id: "other-user", updated_at: "b" }], async claim => {
    if (claim.id === "quota-user") throw new Error("Quota exhausted");
    await Promise.resolve();
    completed.push(claim.id);
  });
  assert.deepEqual(completed, ["other-user"]);
  assert.equal(results[0]?.status, "rejected");
  assert.equal(results[1]?.status, "fulfilled");
});