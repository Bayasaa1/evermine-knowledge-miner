import { test } from "node:test";
import assert from "node:assert/strict";
import { paidBudgetAvailable } from "./api-monthly-budget";
test("paid automatic routing stops on unknown monthly usage, zero cap or exhausted estimate", () => {
  assert.equal(paidBudgetAvailable(10, null, 0), false);
  assert.equal(paidBudgetAvailable(0, 0, 0), false);
  assert.equal(paidBudgetAvailable(10, 10, 0), false);
  assert.equal(paidBudgetAvailable(10, 5, 12), false);
  assert.equal(paidBudgetAvailable(10, 4, 0), true);
});
