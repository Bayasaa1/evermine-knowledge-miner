import { test } from "node:test";
import assert from "node:assert/strict";
import { miningRecovery } from "./mining-recovery";
import { MAX_ATTEMPTS, AUTO_RESUME_FAIL_MAX_MS } from "./mining-jobs";

const now = new Date("2026-01-01T00:00:00Z");
const plan = (status: number, message: string, attempts = 1, retryAfterSec = 0) =>
  miningRecovery(
    Object.assign(new Error(message), { httpStatus: status, retryAfterSec }),
    attempts,
    now,
  );
test("429 obeys provider cooldown without spending attempts", () => {
  const result = plan(429, "busy", 2, 95);
  assert.equal(result.status, "paused_quota");
  assert.equal(result.attempts, 2);
  assert.equal(Date.parse(result.retry_after!) - now.getTime(), 95000);
});
test("a short clip is not lost on service or permission failures", () => {
  for (const status of [500, 502, 503, 504, 429, 403, 422]) {
    const result = plan(status, "busy");
    assert.equal(result.invalidClip, false);
    assert.equal(result.status, [403, 422].includes(status) ? "stopped" : "paused_quota");
  }
  assert.equal(plan(400, "INVALID_ARGUMENT").invalidClip, true);
  assert.equal(plan(400, "bad credentials").invalidClip, false);
});
test("ordinary failures slow down and stop at the limit", () => {
  assert.equal(Date.parse(plan(400, "bad input").retry_after!) - now.getTime(), 120000);
  const last = plan(400, "bad input", MAX_ATTEMPTS - 1);
  assert.equal(last.status, "abandoned");
  assert.equal(last.retry_after, null);
  assert.equal(
    Date.parse(plan(404, "model_unavailable").retry_after!) - now.getTime(),
    AUTO_RESUME_FAIL_MAX_MS,
  );
});

test("no eligible free key pauses without consuming the saved job's attempt budget", () => {
  const result = miningRecovery(Object.assign(new Error("No free mining key"), { code: "no_credential", httpStatus: 400 }), 2, now);
  assert.equal(result.status, "paused_quota");
  assert.equal(result.attempts, 2);
  assert.equal(Date.parse(result.retry_after!) - now.getTime(), 300_000);
});
