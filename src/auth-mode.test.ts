import assert from "node:assert/strict";
import test from "node:test";
import { buildOAuthRedirectUrl, isDirectSupabaseAuth, sanitizeNext } from "./auth-mode";

test("only the exact string true enables direct Supabase OAuth", () => {
  assert.equal(isDirectSupabaseAuth("true"), true);
  for (const flag of [undefined, "", "false", "TRUE", " true", "1"]) {
    assert.equal(isDirectSupabaseAuth(flag), false);
  }
});

test("next accepts local paths and avoids auth loops", () => {
  for (const value of [null, "//evil.com", "/\\evil.com", "https://evil.com", "\t/a", "/a\nb", "/\x00", "/x\x7f", "/auth", "/auth/?next=/auth"]) {
    assert.equal(sanitizeNext(value), "/");
  }
  assert.equal(sanitizeNext("/feed?q=a#b"), "/feed?q=a#b");
});

test("direct OAuth visits onboarding while Lovable keeps the destination", () => {
  const origin = "https://example.org";
  const next = "/feed?q=a#b";
  assert.equal(buildOAuthRedirectUrl(origin, next, true), origin + "/auth?next=%2Ffeed%3Fq%3Da%23b");
  assert.equal(buildOAuthRedirectUrl(origin, next, false), origin + next);
  assert.equal(buildOAuthRedirectUrl(origin, "/auth", true), origin + "/auth?next=%2F");
});
