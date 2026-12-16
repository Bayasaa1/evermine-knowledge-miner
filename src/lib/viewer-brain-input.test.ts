import assert from "node:assert/strict";
import { test } from "node:test";
import { BrainPayloadInput, toEditedBrainFact } from "./viewer-brain.functions";

const validFact = {
  id: "fact-1",
  key: "Favorite topic",
  value: "Robotics",
  editedByUser: false,
  createdAt: "2026-12-16T00:00:00.000Z",
};

test("saved-memory facts reject unapproved nested fields", () => {
  const result = BrainPayloadInput.safeParse({
    mindId: "project:example",
    payload: { aboutMe: [{ ...validFact, injected: "unexpected" }] },
  });
  assert.equal(result.success, false);
});

test("saved-memory facts keep only approved fields and mark the user edit", () => {
  const fact = toEditedBrainFact({ ...validFact, injected: "unexpected" } as Parameters<typeof toEditedBrainFact>[0]);
  assert.deepEqual(fact, {
    id: validFact.id,
    key: validFact.key,
    value: validFact.value,
    editedByUser: true,
    createdAt: validFact.createdAt,
  });
  assert.equal("injected" in fact, false);
});
