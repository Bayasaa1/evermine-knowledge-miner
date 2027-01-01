import { test } from "node:test";
import assert from "node:assert/strict";
import { miningLeaseState, MINING_POLL_MS } from "./mining-jobs";

const now = Date.parse("2026-10-28T09:00:00Z");
const ago = (s: number) => new Date(now - s * 1000).toISOString();

test("running job updated under 90s ago is held", () => {
  assert.equal(miningLeaseState("running", ago(60), now), "held");
});
test("running job silent over 6 minutes is stale", () => {
  assert.equal(miningLeaseState("running", ago(361), now), "stale");
});
test("stale recovery keeps the lease held at expiry and releases only after it", () => {
  assert.equal(miningLeaseState("running", ago(360), now), "held");
  assert.equal(miningLeaseState("running", ago(360), now + 1), "stale");
});
test("a slow 5-minute Gemini part (300s) is still held, not re-mined", () => {
  assert.equal(miningLeaseState("running", ago(300), now), "held");
});
test("open app polling interval is eight seconds", () => {
  assert.equal(MINING_POLL_MS, 8000);
});
test("queued job is free", () => {
  assert.equal(miningLeaseState("queued", ago(10), now), "free");
});

import { quotaRetryAfter as qra } from "./mining-jobs";
import { geminiCascadeAfter, isGeminiCongestionError } from "./gemini-models";
test("busy Gemini parts retry within 20 seconds", () => {
  const now = new Date("2026-11-02T12:00:00Z");
  for (const m of ["503 high demand", "429 RESOURCE_EXHAUSTED", "Too many requests in one minute"]) {
    assert.equal(Date.parse(qra(m, now)) - now.getTime(), 20_000);
  }
});
test("all job cooldowns are capped at 20 seconds; key cooldowns remain separate", () => {
  const now = new Date("2026-11-02T12:00:00Z");
  assert.equal(Date.parse(qra("Your free Gemini daily quota is used up", now)) - now.getTime(), 20_000);
});
test("cascade order after a congested model", () => {
  assert.deepEqual(geminiCascadeAfter("gemini-2.5-flash"), ["gemini-2.5-flash-lite", "gemini-2.0-flash", "gemini-1.5-flash"]);
  assert.equal(isGeminiCongestionError(503), true);
  assert.equal(isGeminiCongestionError(400, "bad request"), false);
  assert.equal(isGeminiCongestionError(403, "unavailable"), false);
  assert.deepEqual(geminiCascadeAfter("gemini-2.0-flash"), ["gemini-1.5-flash"]);
});

import {
  autoResumeBackoffMs,
  AUTO_RESUME_FAIL_MAX_MS,
  failureRetryAfter,
  isModelUnavailableMessage,
  isQuotaMessage,
} from "./mining-jobs";

test("P0-M1/P0-M2: model 404 is distinct from quota and applies exponential/30m backoff", () => {
  const err404 = 'Gemini model "gemini-3.5-flash-lite" is unavailable (HTTP 404).';
  assert.equal(isModelUnavailableMessage(err404), true);
  assert.equal(isModelUnavailableMessage("Google changed its free Gemini models and no free model answered for this key right now."), true);
  assert.equal(isQuotaMessage(err404), false);
  assert.equal(isQuotaMessage("Gemini model \"gemini-3.5-flash-lite\" is temporarily busy (HTTP 503)."), true);
  assert.equal(autoResumeBackoffMs(1, false), 60_000);
  assert.equal(autoResumeBackoffMs(2, false), 120_000);
  assert.equal(autoResumeBackoffMs(3, false), 240_000);
  assert.equal(autoResumeBackoffMs(10, false), AUTO_RESUME_FAIL_MAX_MS);
  assert.equal(autoResumeBackoffMs(1, true), AUTO_RESUME_FAIL_MAX_MS);

  const base = new Date("2027-01-01T00:00:00Z");
  assert.equal(Date.parse(failureRetryAfter(1, false, true, base)) - base.getTime(), AUTO_RESUME_FAIL_MAX_MS);
  assert.equal(Date.parse(failureRetryAfter(1, true, false, base)) - base.getTime(), 20_000);
  assert.equal(Date.parse(failureRetryAfter(2, false, false, base)) - base.getTime(), 120_000);
});

test("P0-M1: runNextChunk and MiningAutoResume enforce global mining_control pause gate", async () => {
  const { readFileSync } = await import("node:fs");
  const fnSrc = readFileSync("src/lib/mining-jobs.functions.ts", "utf8");
  const resumeSrc = readFileSync("src/components/mining-auto-resume.tsx", "utf8");
  assert.match(fnSrc, /const gate = await readMiningControlGate\(\)/);
  assert.match(fnSrc, /miningGateReason\(data \?\? null\)/);
  assert.match(fnSrc, /paused:\s*true/);
  assert.match(resumeSrc, /getMiningControlGate/);
  assert.match(resumeSrc, /if \(gateRes\.gate\)/);
  assert.match(resumeSrc, /if \(res\.paused\)/);
  assert.match(resumeSrc, /recordAutoResumeFailure/);
});
