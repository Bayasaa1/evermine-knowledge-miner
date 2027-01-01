import { test } from "node:test";
import assert from "node:assert/strict";
import { inspectQuality } from "./mining-quality";
const first = { knowledge: ["A private note"], transcript: [{ speech: "A detailed step" }] };
test("checks only processed parts and returns no private content", () => {
  const result = inspectQuality([first], 1, 10);
  assert.equal(result.score, 100);
  assert.equal(result.pending, 9);
  assert.equal(result.issues.length, 0);
  assert.doesNotMatch(JSON.stringify(result), /private|detailed/);
});
test("skips, missing, blank, and exact repeats retain original one-based positions", () => {
  const parts = [
    first,
    { skipped: true },
    null,
    { journal: [{ text: " " }] },
    { knowledge: ["a  PRIVATE note"], transcript: [{ speech: "A detailed step" }] },
  ];
  const result = inspectQuality(parts, 6, 6);
  assert.equal(result.score, 17);
  assert.deepEqual(
    result.issues.map((i) => [i.part, i.reason, i.original]),
    [
      [2, "skipped", null],
      [3, "missing", null],
      [4, "empty", null],
      [5, "repeat", 1],
      [6, "missing", null],
    ],
  );
});
test("shared knowledge alone does not disqualify distinct transcript or visual evidence", () => {
  const result = inspectQuality(
    [
      first,
      { ...first, transcript: [{ speech: "Different" }] },
      { screenItems: [{ content: "code" }] },
      { scenes: [{ description: "scene" }] },
    ],
    4,
    4,
  );
  assert.equal(result.score, 100);
  assert.equal(result.repeatedNotes, 1);
});
test("no evidence yields no estimate for a missing archive or unstarted job", () => {
  assert.equal(inspectQuality([], 3, 3).score, null);
  assert.equal(inspectQuality([], 0, 3).score, null);
  assert.equal(inspectQuality([{ skipped: true }], 1, 1).score, 0);
});
test("limits the denominator to planned parts for legacy overruns", () => {
  assert.equal(inspectQuality([first, first], 2, 1).checked, 1);
});
test("one gap in a long video never rounds up to perfect coverage", () => {
  const parts = Array.from({ length: 210 }, (_, i) => ({ knowledge: [String(i)] }));
  assert.equal(inspectQuality(parts, 211, 211).score, 99);
});
