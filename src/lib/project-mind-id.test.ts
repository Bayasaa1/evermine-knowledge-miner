import assert from "node:assert/strict";
import test from "node:test";
import { isProjectMindId } from "./mind-id";

test("face and level lookups require a project UUID", () => {
  const id = "12345678-1234-1234-1234-123456789abc";
  assert.ok(isProjectMindId("project:" + id));
  for (const value of ["", id, "persona:" + id, "project:", "project:bad", "project:" + id.repeat(4)]) {
    assert.equal(isProjectMindId(value), false);
  }
});
