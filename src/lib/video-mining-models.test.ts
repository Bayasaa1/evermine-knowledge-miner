import { test } from "node:test";
import assert from "node:assert/strict";
import {
  classifyVideoMiningError,
  MODEL_404_BREAKER_OPEN_MS,
  resetVideoModelBreaker,
  runVideoMiningModels,
  SKIPPED_VIDEO_FALLBACK_MODELS,
  VIDEO_MINING_ATTEMPT_MS,
  VIDEO_MINING_MODELS,
} from "./video-mining-models";
import { geminiGenerate } from "./user-ai.server";

test("video mining uses only the approved models in order", () => {
  assert.deepEqual(VIDEO_MINING_MODELS, ["gemini-3.5-flash-lite", "gemini-2.5-flash"]);
  assert.equal(SKIPPED_VIDEO_FALLBACK_MODELS.has("gemini-2.5-flash"), true);
});
test("video attempts have a 25-second deadline", () => {
  assert.equal(VIDEO_MINING_ATTEMPT_MS, 25_000);
});
test("default video mining skips retired gemini-2.5-flash fallback and preserves primary 503/429/404", async () => {
  for (const status of [503, 429, 404]) {
    resetVideoModelBreaker();
    const models: string[] = [];
    await assert.rejects(
      runVideoMiningModels(async (model) => {
        models.push(model);
        throw Object.assign(new Error(`primary ${status}`), { status });
      }),
      (err) => Number((err as { status?: number }).status) === status,
    );
    assert.deepEqual(models, ["gemini-3.5-flash-lite"]);
  }
  resetVideoModelBreaker();
});
for (const status of [503, 429, 404]) {
  test(`video mining immediately fails over on ${status} when fallback is explicitly allowed`, async () => {
    resetVideoModelBreaker();
    const models: string[] = [];
    const result = await runVideoMiningModels(
      async (model) => {
        models.push(model);
        if (models.length === 1) throw Object.assign(new Error("provider failure"), { status });
        return "checkpoint";
      },
      VIDEO_MINING_ATTEMPT_MS,
      Date.now,
      undefined,
      { allowSkippedFallback: true },
    );
    assert.equal(result, "checkpoint");
    assert.deepEqual(models, [...VIDEO_MINING_MODELS]);
  });
}
test("hanging attempt is aborted before starting an allowed fallback model", async () => {
  resetVideoModelBreaker();
  const models: string[] = [];
  let aborted = false;
  const result = await runVideoMiningModels(
    async (model, signal) => {
      models.push(model);
      if (models.length > 1) { assert.equal(aborted, true); return "saved"; }
      return new Promise<string>((_resolve, reject) => {
        signal.addEventListener("abort", () => { aborted = true; reject(signal.reason); }, { once: true });
      });
    },
    10,
    Date.now,
    undefined,
    { allowSkippedFallback: true },
  );
  assert.equal(result, "saved");
  assert.deepEqual(models, [...VIDEO_MINING_MODELS]);
});
test("exhausted video models are not replayed", async () => {
  resetVideoModelBreaker();
  let attempts = 0;
  await assert.rejects(
    runVideoMiningModels(
      async () => {
        attempts += 1;
        throw Object.assign(new Error("busy"), { status: 503 });
      },
      VIDEO_MINING_ATTEMPT_MS,
      Date.now,
      undefined,
      { allowSkippedFallback: true },
    ),
    /busy/,
  );
  assert.equal(attempts, 2);
});
test("provider denial never switches models", async () => {
  resetVideoModelBreaker();
  let attempts = 0;
  await assert.rejects(
    runVideoMiningModels(
      async () => {
        attempts += 1;
        throw Object.assign(new Error("denied"), { status: 403 });
      },
      VIDEO_MINING_ATTEMPT_MS,
      Date.now,
      undefined,
      { allowSkippedFallback: true },
    ),
    /denied/,
  );
  assert.equal(attempts, 1);
});
test("real Gemini video call forwards cancellation, skips gemini-2.5-flash, and reports exact 404 model", async () => {
  resetVideoModelBreaker();
  const originalFetch = globalThis.fetch;
  const urls: string[] = [];
  globalThis.fetch = (async (input: RequestInfo | URL, init?: RequestInit) => {
    urls.push(String(input));
    assert.ok(init?.signal instanceof AbortSignal);
    return new Response('{"error":{"message":"model not found"}}', { status: 404 });
  }) as typeof fetch;
  try {
    await assert.rejects(
      geminiGenerate({
        credential: { kind: "gemini_key", value: "test-only-not-a-real-key" },
        videoMining: true,
        turns: [{ role: "user", parts: [{ text: "video checkpoint" }] }],
      }),
      /gemini-3\.5-flash-lite.*HTTP 404/,
    );
    assert.equal(urls.length, 1);
    assert.ok(urls[0]?.includes("/gemini-3.5-flash-lite:generateContent"));
  } finally { globalThis.fetch = originalFetch; resetVideoModelBreaker(); }
});
test("a model with 3 consecutive 503s is skipped for 3 minutes", async () => {
  resetVideoModelBreaker();
  let t = 0;
  const clock = () => t;
  const seen: string[] = [];
  const failFirst = async (model: string) => {
    seen.push(model);
    if (model === VIDEO_MINING_MODELS[0]) throw Object.assign(new Error("busy"), { status: 503 });
    return "ok";
  };
  const opts = { allowSkippedFallback: true };
  for (let i = 0; i < 3; i++) await runVideoMiningModels(failFirst, 1000, clock, undefined, opts);
  seen.length = 0;
  await runVideoMiningModels(failFirst, 1000, clock, undefined, opts);
  assert.deepEqual(seen, [VIDEO_MINING_MODELS[1]]);
  t = 3 * 60_000 + 1;
  seen.length = 0;
  await runVideoMiningModels(failFirst, 1000, clock, undefined, opts);
  assert.deepEqual(seen, [...VIDEO_MINING_MODELS]);
  resetVideoModelBreaker();
});

test("congestion cannot turn into a retired fallback 404 and 404 opens 1-hour breaker", async () => {
  resetVideoModelBreaker();
  let t = 0;
  const clock = () => t;
  const seen: string[] = [];
  const busy = Object.assign(new Error("busy"), { status: 503 });
  const attempt = async (model: string) => {
    seen.push(model);
    if (model === VIDEO_MINING_MODELS[0]) throw busy;
    throw Object.assign(new Error("retired"), { status: 404 });
  };
  await assert.rejects(
    runVideoMiningModels(attempt, 1000, clock, undefined, { allowSkippedFallback: true }),
    (error) => error === busy,
  );
  // Next call within 1 hour skips the 404 fallback immediately.
  seen.length = 0;
  t = MODEL_404_BREAKER_OPEN_MS - 1000;
  await assert.rejects(
    runVideoMiningModels(attempt, 1000, clock, undefined, { allowSkippedFallback: true }),
    (error) => error === busy,
  );
  assert.deepEqual(seen, [VIDEO_MINING_MODELS[0]]);
  assert.equal(classifyVideoMiningError(busy), "congested_503");
  assert.equal(classifyVideoMiningError(Object.assign(new Error("quota"), { status: 429 })), "quota_429");
  assert.equal(classifyVideoMiningError(Object.assign(new Error("gone"), { status: 404 })), "model_404");
  resetVideoModelBreaker();
});

test("video mining fails closed without calling deprecated gemini-2.5-flash when primary returns 503", async () => {
  resetVideoModelBreaker();
  const paths: string[] = [];
  const fetchImpl: typeof fetch = async (input) => {
    const url = new URL(String(input));
    paths.push(url.pathname);
    return Response.json({ error: { message: "busy" } }, { status: 503 });
  };
  await assert.rejects(
    geminiGenerate({
      credential: { kind: "gemini_key", value: "fixture" },
      videoMining: true,
      fetchImpl,
      turns: [{ role: "user", parts: [{ text: "checkpoint" }] }],
    }),
    /gemini-3\.5-flash-lite.*HTTP 503/,
  );
  assert.deepEqual(paths, ["/v1beta/models/" + VIDEO_MINING_MODELS[0] + ":generateContent"]);
  resetVideoModelBreaker();
});
