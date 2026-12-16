import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";

const sql = readFileSync(new URL("../drizzle/migrations/0081_lock_down_service_only_and_anon_rpc_execute.sql", import.meta.url), "utf8");

test("0081 restricts service functions", () => {
  for (const signature of [
    "claim_mining_jobs_batch(integer, integer)",
    "claim_mining_worker(uuid)",
    "get_published_mind_package(text)",
    "allocate_crypto_intent(uuid, uuid, text, uuid, text, text, numeric, numeric)",
    "confirm_crypto_intent(uuid, text, timestamptz)",
    "guard_crypto_paid_price()",
    "guard_mining_references()",
    "guard_persona_handle()",
    "handle_new_user()",
    "sync_crypto_subscription_cancel()",
    "sync_persona_name_to_projects()",
    "validate_mind_review()",
    "validate_mind_spec_owner()"
  ]) {
    const fn = "ON FUNCTION public." + signature;
    assert.ok(sql.includes("REVOKE EXECUTE " + fn + " FROM PUBLIC, anon, authenticated;"), signature);
    assert.ok(sql.includes("GRANT EXECUTE " + fn + " TO service_role;"), signature);
  }
});

test("0081 restricts signed-in RPCs", () => {
  for (const signature of [
    "get_mining_status()",
    "set_mining_paused(boolean)",
    "add_room_friend(uuid, uuid)",
    "block_user(uuid)",
    "claim_room_turn(uuid, uuid, text)",
    "complete_room_question(uuid, uuid)",
    "finish_room_turn(uuid, uuid, uuid, text)",
    "join_room_by_code(text, text)",
    "open_dm(uuid)",
    "set_room_member_role(uuid, text)",
    "my_duplicate_persona_ids()",
    "persona_handle_taken(text, uuid)",
    "get_valid_room_mind_ids(uuid[])"
  ]) {
    const fn = "ON FUNCTION public." + signature;
    assert.ok(sql.includes("REVOKE EXECUTE " + fn + " FROM PUBLIC, anon;"), signature);
    assert.ok(sql.includes("GRANT EXECUTE " + fn + " TO authenticated, service_role;"), signature);
  }
});
