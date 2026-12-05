import { test } from "node:test";
import assert from "node:assert/strict";
import { sortScreenItems } from "./merge-results";
import { cleanStamp } from "./gemini";

test("screen items come out in video order, untimed ones stay beside their neighbour", () => {
  const out = sortScreenItems([
    { timestamp: "00:05", t: "a" }, { timestamp: "03:05", t: "b" }, { timestamp: "", t: "c" }, { timestamp: "00:06", t: "d" },
  ]);
  assert.deepEqual(out.map((x) => x.t), ["a", "d", "b", "c"]);
});

test("placeholder hour stamps are cleaned, real stamps untouched", () => {
  assert.equal(cleanStamp("HH:10:09"), "10:09");
  assert.equal(cleanStamp("01:10:09"), "01:10:09");
  assert.equal(cleanStamp("03:05"), "03:05");
});
