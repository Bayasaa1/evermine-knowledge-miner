import { test } from "node:test";
import assert from "node:assert/strict";
import { readWithDeadline } from "./read-deadline";

test("retry a transient read once without replaying other responses", async () => {
  for (const status of [200, 400, 401, 403, 404, 429, 500, 502, 503, 504, 520]) {
    let calls = 0;
    const response = await readWithDeadline(
      async () => ({ status: ++calls === 1 ? status : 200 }),
      500,
    );
    const transient = [502, 503, 504].includes(status);
    assert.equal(calls, transient ? 2 : 1);
    assert.equal(response.status, transient ? 200 : status);
  }
});

test("a stalled attempt is aborted and retried with a fresh signal", async () => {
  const signals: AbortSignal[] = [];
  await assert.rejects(
    readWithDeadline((signal) => {
      signals.push(signal);
      return new Promise<never>(() => {});
    }, 15),
    { name: "TimeoutError" },
  );
  assert.equal(signals.length, 2);
  assert.notEqual(signals[0], signals[1]);
  assert.ok(signals.every((signal) => signal.aborted));
});

test("caller cancellation never triggers a retry", async () => {
  const parent = new AbortController();
  let calls = 0;
  const pending = readWithDeadline(
    async () => {
      calls++;
      return new Promise<never>(() => {});
    },
    500,
    parent.signal,
  );
  parent.abort(new Error("cancelled"));
  await assert.rejects(pending, /cancelled/);
  assert.equal(calls, 1);
});
