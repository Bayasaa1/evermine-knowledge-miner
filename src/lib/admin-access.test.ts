import assert from "node:assert/strict";
import { test } from "node:test";
import { assertActiveAdmin } from "./admin-access.server";

function context(admin: boolean, banned: boolean, failed = false) {
  return { userId: "caller", supabase: { rpc: async (fn: never, args: never) => {
    assert.equal((args as { _user_id: string })._user_id, "caller");
    return { data: String(fn) === "has_role" ? admin : banned, error: failed ? { message: "unavailable" } : null };
  } } };
}
test("suspended administrators cannot perform privileged actions", async () => {
  await assert.rejects(assertActiveAdmin(context(true, true)), /Forbidden/);
});
test("active administrators retain access", async () => {
  await assert.doesNotReject(assertActiveAdmin(context(true, false)));
});
test("non-administrators cannot perform privileged actions", async () => {
  await assert.rejects(assertActiveAdmin(context(false, false)), /Forbidden/);
});
test("administrator checks fail closed when verification fails", async () => {
  await assert.rejects(assertActiveAdmin(context(true, false, true)), /Forbidden/);
});