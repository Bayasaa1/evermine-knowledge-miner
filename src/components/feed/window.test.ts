import assert from "node:assert/strict";
import test from "node:test";
import { feedWindow, preloadFor } from "./window";
test("100 feed slots preserve scroll height with seven cards and one active player", () => {
  for (let i = 0; i < 100; i++) {
    const { active, start, end } = feedWindow(100, i);
    const mounted = Array.from({ length: end - start }, (_, n) => start + n);
    assert.ok(mounted.length <= 7);
    assert.equal(start + mounted.length + (100 - end), 100);
    assert.deepEqual(
      mounted.filter((n) => n === active),
      [i],
    );
    assert.ok(mounted.filter((n) => Math.abs(active - n) <= 1).length <= 3);
  }
  assert.equal(feedWindow(2, 90).active, 1);
  assert.equal(feedWindow(0, 0).end, 0);
  assert.equal(feedWindow(100, -2).active, 0);
});
test("save-data avoids speculative downloads", () => {
  assert.equal(preloadFor(false, true, false), "auto");
  assert.equal(preloadFor(false, true, true), "metadata");
  assert.equal(preloadFor(false, false, false), "metadata");
  assert.equal(preloadFor(true, false, true), "auto");
});
