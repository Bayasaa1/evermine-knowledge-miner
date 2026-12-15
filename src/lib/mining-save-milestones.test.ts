import { test } from "node:test";
import assert from "node:assert/strict";
import { PARTIAL_SAVE_EVERY, shouldSaveMind } from "./mining-jobs";

test("the Mind is saved on the first part, every sixth part and when the video finishes", () => {
  assert.equal(PARTIAL_SAVE_EVERY, 6);
  const saves = Array.from({ length: 24 }, (_, i) => i + 1).filter((done) => shouldSaveMind(done, 24));
  assert.deepEqual(saves, [1, 6, 12, 18, 24]);
});

test("a finished video always saves, whatever its length", () => {
  assert.equal(shouldSaveMind(5, 5), true);
  assert.equal(shouldSaveMind(4, 5), false);
  assert.equal(shouldSaveMind(0, 5), false);
});
