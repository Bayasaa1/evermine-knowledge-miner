import { describe, test } from "node:test";
import assert from "node:assert/strict";
import { allKeysResting, miningGateReason, quotaKeyBackoffMs } from "./mining-control";

const now = Date.parse("2026-12-12T01:00:00Z");
describe("mining gate", () => {
  test("paused flag blocks all work", () => assert.equal(miningGateReason({ mining_paused: true, backoff_until: null }, now), "paused"));
  test("missing control row fails closed", () => assert.equal(miningGateReason(null, now), "paused"));
  test("active global backoff blocks", () => assert.equal(miningGateReason({ mining_paused: false, backoff_until: "2026-12-12T01:10:00Z" }, now), "backoff"));
  test("active and no backoff runs", () => assert.equal(miningGateReason({ mining_paused: false, backoff_until: "2026-12-12T00:50:00Z" }, now), null));
});
describe("quota backoff", () => {
  test("first 429 rests 15 minutes", () => assert.equal(quotaKeyBackoffMs(null, now), 15 * 60_000));
  test("repeat 429 within an hour rests 30 minutes", () => assert.equal(quotaKeyBackoffMs("2026-12-12T00:30:00Z", now), 30 * 60_000));
  test("all keys cooling triggers global backoff", () => {
    assert.equal(allKeysResting([{ enabled: true, status: "ok", cooldown_until: "2026-12-12T01:05:00Z" }, { enabled: true, status: "exhausted", cooldown_until: null }], now), true);
    assert.equal(allKeysResting([{ enabled: true, status: "ok", cooldown_until: null }], now), false);
  });
});
