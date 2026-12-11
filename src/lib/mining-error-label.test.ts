import { test } from "node:test";
import assert from "node:assert/strict";
import { latestMiningError, miningErrorCode } from "./mining-error-label";

test("error codes", () => {
  assert.equal(miningErrorCode("Too many requests in one minute"), "429");
  assert.equal(miningErrorCode("Gemini request failed (503)."), "503");
  assert.equal(miningErrorCode("Video mining attempt timed out"), "timeout");
  assert.equal(miningErrorCode("Google changed its free Gemini models and no free model answered"), "404");
});
test("live jobs untouched past the lease mean no active worker", () => {
  const now = Date.parse("2026-12-11T16:00:00Z");
  const r = latestMiningError([{ status: "queued", lastError: null, updatedAt: "2026-12-11T15:00:00Z" }], 6 * 60_000, now);
  assert.equal(r?.code, "no active worker");
});
test("newest error wins", () => {
  const now = Date.parse("2026-12-11T16:00:00Z");
  const r = latestMiningError([
    { status: "error", lastError: "Gemini request failed (503).", updatedAt: "2026-12-11T15:59:00Z" },
    { status: "error", lastError: "quota 429", updatedAt: "2026-12-11T15:00:00Z" },
  ], 6 * 60_000, now);
  assert.equal(r?.code, "503");
});
