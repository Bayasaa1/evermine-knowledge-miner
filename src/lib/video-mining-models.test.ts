import { test } from "node:test";
import assert from "node:assert/strict";
import { runVideoMiningModels, VIDEO_MINING_MODELS, VIDEO_MINING_ATTEMPT_MS } from "./video-mining-models";
import { geminiGenerate } from "./user-ai.server";

test("video mining uses only the approved models in order", () => {
  assert.deepEqual(VIDEO_MINING_MODELS, ["gemini-3.5-flash-lite", "gemini-2.5-flash"]);
});
test("video attempts have a 25-second deadline", () => {
  assert.equal(VIDEO_MINING_ATTEMPT_MS, 25_000);
});
for (const status of [503, 429, 404]) {
  test(`video mining immediately fails over on ${status}`, async () => {
    const models: string[] = [];
    const result = await runVideoMiningModels(async (model) => {
      models.push(model);
      if (models.length === 1) throw Object.assign(new Error("provider failure"), { status });
      return "checkpoint";
    });
    assert.equal(result, "checkpoint");
    assert.deepEqual(models, [...VIDEO_MINING_MODELS]);
  });
}
test("hanging attempt is aborted before starting the next model", async () => {
  const models: string[] = [];
  let aborted = false;
  const result = await runVideoMiningModels(async (model, signal) => {
    models.push(model);
    if (models.length > 1) { assert.equal(aborted, true); return "saved"; }
    return new Promise<string>((_resolve, reject) => {
      signal.addEventListener("abort", () => { aborted = true; reject(signal.reason); }, { once: true });
    });
  }, 10);
  assert.equal(result, "saved");
  assert.deepEqual(models, [...VIDEO_MINING_MODELS]);
});
test("exhausted video models are not replayed", async () => {
  let attempts = 0;
  await assert.rejects(runVideoMiningModels(async () => {
    attempts += 1;
    throw Object.assign(new Error("busy"), { status: 503 });
  }), /busy/);
  assert.equal(attempts, 2);
});
test("provider denial never switches models", async () => {
  let attempts = 0;
  await assert.rejects(runVideoMiningModels(async () => {
    attempts += 1;
    throw Object.assign(new Error("denied"), { status: 403 });
  }), /denied/);
  assert.equal(attempts, 1);
});
test("real Gemini video call forwards cancellation and bypasses legacy discovery on 404", async () => {
  const originalFetch = globalThis.fetch;
  const urls: string[] = [];
  globalThis.fetch = (async (input: RequestInfo | URL, init?: RequestInit) => {
    urls.push(String(input));
    assert.ok(init?.signal instanceof AbortSignal);
    if (urls.length === 1) return new Response('{"error":{"message":"model not found"}}', { status: 404 });
    return Response.json({ candidates: [{ content: { parts: [{ text: "checkpoint" }] } }] });
  }) as typeof fetch;
  try {
    assert.equal(await geminiGenerate({
      credential: { kind: "gemini_key", value: "test-only-not-a-real-key" },
      videoMining: true,
      turns: [{ role: "user", parts: [{ text: "video checkpoint" }] }],
    }), "checkpoint");
    assert.equal(urls.length, 2);
    assert.ok(urls[0]?.includes("/gemini-3.5-flash-lite:generateContent"));
    assert.ok(urls[1]?.includes("/gemini-2.5-flash:generateContent"));
  } finally { globalThis.fetch = originalFetch; }
});