import { test } from "node:test";
import assert from "node:assert/strict";
import { sameMembership } from "./room-events";

test("read receipts do not reload rooms, but changed access and membership do", () => {
  const member = { id: "m", user_id: "u", role: "member", display_name: "One", last_read_at: "a" };
  assert.ok(sameMembership(member, { ...member, last_read_at: "b" }));
  assert.ok(!sameMembership(undefined, member));
  for (const field of ["id", "user_id", "role", "display_name"]) {
    assert.ok(!sameMembership(member, { ...member, [field]: "changed" }));
  }
});
