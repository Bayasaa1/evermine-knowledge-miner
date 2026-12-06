import { test } from "node:test";
import assert from "node:assert/strict";
import { needsArchitectConfirmation } from "./architect-confirmation";

for (const action of ["apply_fix", "auto_heal", "bind_persona", "deepen_legacy", "execute_mind_directive", "publish_operator_post"]) {
  test(`${action} requires literal confirmed true`, () => {
    for (const confirmed of [undefined, null, false, "true", 1]) {
      assert.equal(needsArchitectConfirmation(action, { confirmed }), true);
    }
    assert.equal(needsArchitectConfirmation(action, { confirmed: true }), false);
  });
}
test("read-only health does not require confirmation", () => {
  assert.equal(needsArchitectConfirmation("health", {}), false);
});