import assert from "node:assert/strict";
import test from "node:test";
import { buildOAuthRedirectUrl, sanitizeNext } from "./auth-mode";

test("next accepts local paths and avoids auth loops", () => {
  for (const value of [
    null,
    "//evil.com",
    "/\\evil.com",
    "https://evil.com",
    "\t/a",
    "/a\nb",
    "/\x00",
    "/x\x7f",
    "/auth",
    "/auth/?next=/auth",
  ]) {
    assert.equal(sanitizeNext(value), "/");
  }
  assert.equal(sanitizeNext("/feed?q=a#b"), "/feed?q=a#b");
});

test("Supabase callbacks preserve the exact Pages or custom origin and a safe next path", () => {
  for (const host of [
    "ever-mind.dev",
    "dev.ever-mind.dev",
    "evermind.pages.dev",
    "ab123.evermind.pages.dev",
  ]) {
    const origin = "https://" + host;
    assert.equal(
      buildOAuthRedirectUrl(origin, "/feed?q=a#b"),
      origin + "/auth?next=%2Ffeed%3Fq%3Da%23b",
    );
    assert.equal(buildOAuthRedirectUrl(origin, "/auth"), origin + "/auth?next=%2F");
    assert.equal(buildOAuthRedirectUrl(origin, "//evil.test"), origin + "/auth?next=%2F");
  }
});
