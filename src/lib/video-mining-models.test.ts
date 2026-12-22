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
  (await import("./video-mining-models")).resetVideoModelBreaker();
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
});test("a model with 3 consecutive 503s is skipped for 3 minutes", async () => {
  const { resetVideoModelBreaker } = await import("./video-mining-models");
  resetVideoModelBreaker();
  let t = 0;
  const clock = () => t;
  const seen: string[] = [];
  const failFirst = async (model: string) => {
    seen.push(model);
    if (model === VIDEO_MINING_MODELS[0]) throw Object.assign(new Error("busy"), { status: 503 });
    return "ok";
  };
  for (let i = 0; i < 3; i++) await runVideoMiningModels(failFirst, 1000, clock);
  seen.length = 0;
  await runVideoMiningModels(failFirst, 1000, clock);
  assert.deepEqual(seen, [VIDEO_MINING_MODELS[1]]);
  t = 3 * 60_000 + 1;
  seen.length = 0;
  await runVideoMiningModels(failFirst, 1000, clock);
  assert.deepEqual(seen, [...VIDEO_MINING_MODELS]);
  resetVideoModelBreaker();
});

test("congestion cannot turn into a retired fallback 404", async () => {
  const { resetVideoModelBreaker } = await import("./video-mining-models");
  resetVideoModelBreaker();
  const seen: string[] = [];
  const busy = Object.assign(new Error("busy"), { status: 503 });
  const attempt = async (model: string) => {
    seen.push(model);
    if (model === VIDEO_MINING_MODELS[0]) throw busy;
    throw Object.assign(new Error("retired"), { status: 404 });
  };
  await assert.rejects(runVideoMiningModels(attempt), (error) => error === busy);
  seen.length = 0;
  for (let i = 0; i < 3; i++) {
    await assert.rejects(runVideoMiningModels(attempt, 1000, Date.now, async () => false), (error) => error === busy);
  }
  assert.deepEqual(seen, Array(3).fill(VIDEO_MINING_MODELS[0]));
  resetVideoModelBreaker();
});

test("video fallback checks the key's generateContent catalog without sending another video", async () => {
  const { resetVideoModelBreaker } = await import("./video-mining-models");
  resetVideoModelBreaker();
  const paths: string[] = [];
  const fetchImpl: typeof fetch = async (input, init) => {
    const url = new URL(String(input));
    paths.push(url.pathname);
    if (url.pathname.endsWith("/models")) {
      assert.equal(url.searchParams.has("key"), false);
      assert.ok(new Headers(init?.headers).has("x-goog-api-key"));
      return Response.json({ models: [
        { name: "models/" + VIDEO_MINING_MODELS[0], supportedGenerationMethods: ["generateContent"] },
        { name: "models/" + VIDEO_MINING_MODELS[1], supportedGenerationMethods: ["countTokens"] },
      ] });
    }
    return Response.json({ error: { message: "busy" } }, { status: 503 });
  };
  await assert.rejects(geminiGenerate({
    credential: { kind: "gemini_key", value: "fixture" }, videoMining: true, fetchImpl,
    turns: [{ role: "user", parts: [{ text: "checkpoint" }] }],
  }));
  assert.deepEqual(paths, ["/v1beta/models/" + VIDEO_MINING_MODELS[0] + ":generateContent", "/v1beta/models"]);
  resetVideoModelBreaker();
});
