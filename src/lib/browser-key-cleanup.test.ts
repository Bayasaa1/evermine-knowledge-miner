import { test } from "node:test";
import assert from "node:assert/strict";
import { DEFAULT_MINER, testMinerKey } from "./miner-pool";
import { normalizeEnginePreferences } from "./engines";
import { runUnderstandingPass } from "./miner-reason";
import type { ChunkResult } from "./gemini";
import { miningLaneEntries } from "./mining-key-entry";

const accountKey = (id: string, user_id = "owner-a") => ({ id, user_id, api_key: `fixture-${id}`, label: id,
  rank: 1, created_at: "2026-12-06T00:00:00Z" });

test("browser upload keys cannot include another account, even if its id appears in a lane list", () => {
  const keys = miningLaneEntries([accountKey("mine"), accountKey("foreign", "owner-b")], "owner-a", ["foreign", "mine"]);
  assert.deepEqual(keys.map((key) => key.id), ["mine"]);
  assert.deepEqual(miningLaneEntries([accountKey("mine")], "owner-b", ["mine"]), []);
});

test("browser upload keys preserve canonical lane order and never borrow unselected live-job keys", () => {
  const rows = [accountKey("spare"), accountKey("first"), accountKey("chat-only")];
  assert.deepEqual(miningLaneEntries(rows, "owner-a", ["first", "spare"]).map((key) => key.id), ["first", "spare"]);
  assert.deepEqual(miningLaneEntries(rows, "owner-a", []), []);
});

test("Gemini connectivity checks send keys in a header, never a URL", async () => {
  const original = globalThis.fetch;
  const requests: { url: string; headers: Headers }[] = [];
  globalThis.fetch = async (input, init) => {
    requests.push({ url: String(input), headers: new Headers(init?.headers) });
    return new Response("{}", { status: 200 });
  };
  try {
    await testMinerKey(DEFAULT_MINER, "fixture-key-not-a-credential");
    assert.equal(requests.length, 1);
    const request = requests[0];
    assert.ok(request);
    assert.equal(request.url, "https://generativelanguage.googleapis.com/v1/models/gemini-3.1-flash-lite:generateContent");
    assert.equal(request.headers.get("x-goog-api-key"), "fixture-key-not-a-credential");
    assert.equal(new URL(request.url).search, "");
  } finally { globalThis.fetch = original; }
});

test("engine preferences preserve selection but cannot revive legacy credentials or quota state", () => {
  const stack = normalizeEnginePreferences({ llm: "openai-gpt4o", tts: "edge-tts", avatar: "webgl-avatar", billing: "byo",
    keys: { OPENAI_API_KEY: "fixture-legacy-key" }, providers: { OPENAI_API_KEY: { enabled: true, spendUsd: 99 } } });
  assert.equal(stack.llm, "openai-gpt4o");
  assert.equal(stack.billing, "byo");
  assert.deepEqual(stack.keys, {});
  assert.deepEqual(stack.providers, {});
});

test("obsolete browser thinking pass neither spends AI quota nor changes mined evidence", async () => {
  const mined = { knowledge: ["verbatim saved evidence"] } as ChunkResult;
  const original = globalThis.fetch;
  let requests = 0;
  globalThis.fetch = async () => { requests++; throw new Error("No browser thinking request is allowed"); };
  try {
    const result = await runUnderstandingPass(mined, "knowledge");
    assert.strictEqual(result.result, mined);
    assert.deepEqual(result.reports, []);
    assert.equal(requests, 0);
  } finally { globalThis.fetch = original; }
});