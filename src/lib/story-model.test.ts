import assert from "node:assert/strict";
import test from "node:test";
import { adjacentStoryIndex, isStoryActive } from "./story-model";

test("a story is active only before its exact 24-hour expiry", () => {
  const now = new Date("2026-12-07T05:56:00.000Z");
  assert.equal(isStoryActive("2026-12-07T05:56:00.001Z", now), true);
  assert.equal(isStoryActive("2026-12-07T05:56:00.000Z", now), false);
  assert.equal(isStoryActive("2026-12-06T05:55:59.000Z", now), false);
});

test("story navigation stays within the available sequence", () => {
  assert.equal(adjacentStoryIndex(0, -1, 3), 0);
  assert.equal(adjacentStoryIndex(0, 1, 3), 1);
  assert.equal(adjacentStoryIndex(2, 1, 3), 2);
  assert.equal(adjacentStoryIndex(0, 1, 0), -1);
});
