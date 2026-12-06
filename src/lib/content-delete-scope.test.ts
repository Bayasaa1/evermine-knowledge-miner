import { it } from "node:test";
import assert from "node:assert/strict";
import { remainingOwnedVaults } from "./content-delete-scope";

it("deletes remaining owned rows when selected vault IDs are already absent", () => {
  assert.deepEqual(remainingOwnedVaults([{ id: "owned" }, { id: "unselected" }], ["missing", "owned"]), [{ id: "owned" }]);
});

it("never includes another account's absent ID and repeated deletion is a no-op", () => {
  assert.deepEqual(remainingOwnedVaults([{ id: "unselected" }], ["foreign", "deleted"]), []);
});