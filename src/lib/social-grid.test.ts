import test from "node:test";
import assert from "node:assert/strict";
import { socialGridPage, slideIndex } from "./social-grid";
test("profile and search grids show 24 then 48 items without dropping the remainder", () => {
  const items = Array.from({ length: 53 }, (_, i) => i);
  assert.equal(socialGridPage(items, 1).length, 24);
  assert.equal(socialGridPage(items, 2).length, 48);
  assert.deepEqual(socialGridPage(items, 3), items);
});
test("restored carousel slide stays within its current content", () => {
  assert.equal(slideIndex(4, 6), 4);
  assert.equal(slideIndex(9, 3), 2);
  assert.equal(slideIndex(-2, 3), 0);
});

test("carousel rejects invalid stored positions", () => {
  assert.equal(slideIndex(Number.NaN, 4), 0);
});
