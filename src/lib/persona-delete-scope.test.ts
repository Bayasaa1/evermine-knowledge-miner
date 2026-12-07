import assert from "node:assert/strict";
import { test } from "node:test";
import { personaDeleteMindIds } from "./persona-delete-scope";

test("keeping projects removes only the persona from rooms", () => {
  assert.deepEqual(personaDeleteMindIds("p1", []), ["persona:p1"]);
});

test("deleting everything also removes each project Mind from rooms", () => {
  assert.deepEqual(personaDeleteMindIds("p1", ["a", "b"]), ["persona:p1", "project:a", "project:b"]);
});
