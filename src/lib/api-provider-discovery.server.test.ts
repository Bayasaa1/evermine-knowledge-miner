import { test } from "node:test";
import assert from "node:assert/strict";
import { discoverApiProvider, normalizeProviderModels } from "./api-provider-discovery.server";
test("OpenRouter checks the key, fetches live prices, and never generates", async () => {
  const calls: string[] = [];
  const key = "synthetic-test-key";
  const result = await discoverApiProvider({
    provider: "openrouter",
    apiKey: key,
    fetchImpl: async (input, init) => {
      const u = String(input);
      calls.push(u);
      assert.equal(init?.method, "GET");
      assert.equal(init?.redirect, "manual");
      return u.endsWith("/key")
        ? Response.json({ data: {} })
        : Response.json({
            data: [
              {
                id: "vendor/vision:free",
                architecture: { input_modalities: ["text", "image"] },
                pricing: { prompt: "0", completion: "0" },
              },
              { id: "vendor/paid", pricing: { prompt: "0.00001", completion: "0.00002" } },
            ],
          });
    },
  });
  assert.equal(result.status, "verified");
  assert.equal(result.models[0]?.price, "free");
  assert.equal(result.models[1]?.price, "paid");
  assert.equal(result.models[1]?.inputPrice, 10);
  assert.deepEqual(result.models[0]?.capabilities, ["text", "image"]);
  assert.deepEqual(calls, [
    "https://openrouter.ai/api/v1/key",
    "https://openrouter.ai/api/v1/models",
  ]);
  assert.doesNotMatch(JSON.stringify(result), /synthetic-test-key/);
});
test("provider rejects arbitrary or redirected endpoints before disclosure", async () => {
  let calls = 0;
  const fetchImpl = async () => {
    calls++;
    return new Response(null, { status: 302, headers: { Location: "https://untrusted.example" } });
  };
  await assert.rejects(
    discoverApiProvider({
      provider: "openai",
      apiKey: "fake-key",
      endpoint: "https://api.groq.com",
      fetchImpl,
    }),
  );
  assert.equal(calls, 0);
  await assert.rejects(
    discoverApiProvider({
      provider: "custom",
      apiKey: "fake-key",
      endpoint: "https://127.0.0.1/v1",
      customAllowed: true,
      fetchImpl,
    }),
  );
  assert.equal(calls, 0);
  await assert.rejects(discoverApiProvider({ provider: "openai", apiKey: "fake-key", fetchImpl }));
  assert.equal(calls, 1);
});
test("no paid inference on unsupported catalog or auth error", async () => {
  let requests = 0;
  const result = await discoverApiProvider({
    provider: "perplexity",
    apiKey: "fixture",
    fetchImpl: async () => {
      requests++;
      return new Response(null, { status: 404 });
    },
  });
  assert.equal(result.status, "unsupported");
  assert.equal(requests, 1);
  await assert.rejects(
    discoverApiProvider({
      provider: "openrouter",
      apiKey: "fixture",
      fetchImpl: async () => {
        requests++;
        return new Response(null, { status: 401 });
      },
    }),
  );
  assert.equal(requests, 2);
  assert.equal(
    normalizeProviderModels("openrouter", {
      data: [{ id: "model:free", pricing: { prompt: "0", completion: "1" } }],
    })[0]?.price,
    "paid",
  );
});
