import { describe, test } from "node:test";
import assert from "node:assert/strict";
import { activeMiningInterval, startVisibleInterval } from "./use-visible-interval";

class VisibilityTarget extends EventTarget {
  visibilityState = "visible";
  listeners = 0;
  override addEventListener(...args: Parameters<EventTarget["addEventListener"]>) { this.listeners++; super.addEventListener(...args); }
  override removeEventListener(...args: Parameters<EventTarget["removeEventListener"]>) { this.listeners--; super.removeEventListener(...args); }
  set(state: string) { this.visibilityState = state; this.dispatchEvent(new Event("visibilitychange")); }
}
const wait = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

describe("visible polling lifecycle", () => {
  test("hidden tabs run zero callbacks and resume once immediately", async () => {
    const target = new VisibilityTarget(); target.set("hidden");
    let calls = 0;
    const stop = startVisibleInterval(() => { calls++; }, 10, target as unknown as Document);
    try {
      await wait(40); assert.equal(calls, 0);
      target.set("visible"); assert.equal(calls, 1);
      await wait(40); assert.ok(calls > 1);
      target.set("hidden"); const hiddenCalls = calls;
      await wait(40); assert.equal(calls, hiddenCalls);
    } finally { stop(); }
    assert.equal(target.listeners, 0);
  });
  test("unmount removes listener and timer and cannot restart on visibility", async () => {
    const target = new VisibilityTarget(); let calls = 0;
    const stop = startVisibleInterval(() => { calls++; }, 10, target as unknown as Document);
    assert.equal(target.listeners, 1);
    stop(); stop();
    const before = calls; target.set("hidden"); target.set("visible");
    await wait(40); assert.equal(calls, before);
    assert.equal(target.listeners, 0);
  });
  test("repeated visibility events cannot stack interval callbacks", async () => {
    const target = new VisibilityTarget(); let calls = 0;
    const stop = startVisibleInterval(() => { calls++; }, 1000, target as unknown as Document);
    try {
      target.set("visible"); target.set("visible");
      const visibleCalls = calls;
      await wait(1100); assert.equal(calls - visibleCalls, 1);
      target.set("hidden");
      const before = calls; await wait(30); assert.equal(calls, before);
    } finally { stop(); }
  });
});

describe("mining polling activation", () => {
  test("idle or completed/stopped/user-paused jobs do not poll", () => {
    assert.equal(activeMiningInterval([], 4000), false);
    assert.equal(activeMiningInterval(["done", "stopped", "paused_user", "error", "abandoned"].map((status) => ({ status })), 4000), false);
  });
  test("queued or running jobs retain the requested refresh rate", () => {
    assert.equal(activeMiningInterval([{ status: "queued" }], 5000), 5000);
    assert.equal(activeMiningInterval([{ status: "running" }], 8000), 8000);
  });
  test("provider quota waits remain observable without starting AI work", () => {
    assert.equal(activeMiningInterval([{ status: "paused_quota" }], 4000), 4000);
  });
});