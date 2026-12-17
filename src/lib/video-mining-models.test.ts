import { test } from "node:test";
import assert from "node:assert/strict";
import {
  runVideoMiningModels,
  VIDEO_MINING_MODELS,
  VIDEO_MINING_ATTEMPT_MS,
} from "./video-mining-models";
import { geminiGenerate } from "./user-ai.server";

test("video mining uses only the approved models in order", () => {
  assert.deepEqual(VIDEO_MINING_MODELS, ["gemini-2.5-flash-lite", "gemini-2.5-flash"]);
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
    if (models.length > 1) {
      assert.equal(aborted, true);
      return "saved";
    }
    return new Promise<string>((_resolve, reject) => {
      signal.addEventListener(
        "abort",
        () => {
          aborted = true;
          reject(signal.reason);
        },
        { once: true },
      );
    });
  }, 10);
  assert.equal(result, "saved");
  assert.deepEqual(models, [...VIDEO_MINING_MODELS]);
});
test("exhausted video models are not replayed", async () => {
  let attempts = 0;
  await assert.rejects(
    runVideoMiningModels(async () => {
      attempts += 1;
      throw Object.assign(new Error("busy"), { status: 503 });
    }),
    /busy/,
  );
  assert.equal(attempts, 2);
});
test("provider denial never switches models", async () => {
  let attempts = 0;
  await assert.rejects(
    runVideoMiningModels(async () => {
      attempts += 1;
      throw Object.assign(new Error("denied"), { status: 403 });
    }),
    /denied/,
  );
  assert.equal(attempts, 1);
});
test("real Gemini video call forwards cancellation and uses the second default before discovery", async () => {
  (await import("./video-mining-models")).resetVideoModelBreaker();
  const originalFetch = globalThis.fetch;
  const urls: string[] = [];
  globalThis.fetch = (async (input: RequestInfo | URL, init?: RequestInit) => {
    urls.push(String(input));
    assert.ok(init?.signal instanceof AbortSignal);
    if (urls.length === 1)
      return new Response('{"error":{"message":"model not found"}}', { status: 404 });
    return Response.json({ candidates: [{ content: { parts: [{ text: "checkpoint" }] } }] });
  }) as typeof fetch;
  try {
    assert.equal(
      await geminiGenerate({
        credential: { kind: "gemini_key", value: "test-only-not-a-real-key" },
        videoMining: true,
        turns: [{ role: "user", parts: [{ text: "video checkpoint" }] }],
      }),
      "checkpoint",
    );
    assert.equal(urls.length, 2);
    assert.ok(urls[0]?.includes("/gemini-2.5-flash-lite:generateContent"));
    assert.ok(urls[1]?.includes("/gemini-2.5-flash:generateContent"));
  } finally {
    globalThis.fetch = originalFetch;
  }
});
test("a model with 3 consecutive 503s is skipped for 3 minutes", async () => {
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

for (const videoMining of [false, true]) {
  test("404 recovers using cached compatible Flash models, video=" + videoMining, async () => {
    let lists = 0;
    const calls: string[] = [];
    const fetchImpl = (async (input: RequestInfo | URL, init?: RequestInit) => {
      const url = String(input);
      if (url.includes("/v1beta/models?pageSize=200&key=")) {
        lists++;
        return Response.json({
          models: [
            "gemini-4-pro",
            "gemini-4-flash-tts",
            "gemini-4-flash-image",
            "gemini-4-flash-live",
            "gemini-4-flash",
          ]
            .map((id) => ({
              name: "models/" + id,
              supportedGenerationMethods: ["generateContent"],
            }))
            .concat([
              { name: "models/gemini-5-flash", supportedGenerationMethods: ["embedContent"] },
            ]),
        });
      }
      if (videoMining) assert.ok(init?.signal);
      calls.push(url);
      if (!url.includes("/gemini-4-flash:"))
        return Response.json({ error: { message: "retired" } }, { status: 404 });
      return Response.json({ candidates: [{ content: { parts: [{ text: "ok" }] } }] });
    }) as typeof fetch;
    for (let i = 0; i < 2; i++)
      assert.equal(
        await geminiGenerate({
          videoMining,
          fetchImpl,
          credential: { kind: "gemini_key", value: "discovery-" + videoMining },
          turns: [],
        }),
        "ok",
      );
    assert.equal(lists, 1);
    assert.equal(calls.length, 4);
  });
}
test("all models retired pauses the key, without treating source 404s as key failures", async () => {
  const { miningKeyFailure, miningKeyRetryAfter } = await import("./mining-jobs");
  const fetchImpl = (async () =>
    Response.json({ error: { message: "model not found" } }, { status: 404 })) as typeof fetch;
  await assert.rejects(
    geminiGenerate({
      fetchImpl,
      videoMining: true,
      credential: { kind: "gemini_key", value: "all-retired" },
      turns: [],
    }),
    (e) => miningKeyFailure(e) === 404,
  );
  assert.equal(miningKeyFailure({ status: 404 }), undefined);
  for (const httpStatus of [401, 403, 429])
    assert.equal(miningKeyFailure({ httpStatus }), httpStatus);
  assert.equal(Date.parse(miningKeyRetryAfter(0)), 1200000);
});

test("a retired fallback cannot hide a quota failure", async () => {
  const fetchImpl = (async (input: RequestInfo | URL) => {
    const url = String(input);
    if (url.includes("pageSize="))
      return Response.json({
        models: [
          { name: "models/gemini-4-flash", supportedGenerationMethods: ["generateContent"] },
        ],
      });
    return Response.json(
      { error: { message: "provider failure" } },
      {
        status: url.includes("flash-lite:") ? 429 : 404,
      },
    );
  }) as typeof fetch;
  await assert.rejects(
    geminiGenerate({
      videoMining: true,
      fetchImpl,
      credential: { kind: "gemini_key", value: "mixed" },
      turns: [],
    }),
    { httpStatus: 429 },
  );
});
