import assert from "node:assert/strict";
import test from "node:test";
import { isDirectSupabaseAuth } from "./auth-mode";

test("only the exact string true enables direct Supabase OAuth", () => {
  assert.equal(isDirectSupabaseAuth("true"), true);
  for (const flag of [undefined, "", "false", "TRUE", " true", "1"]) {
    assert.equal(isDirectSupabaseAuth(flag), false);
  }
});
