import { test } from "node:test";
import assert from "node:assert/strict";
import {
  API_PROVIDERS,
  freeExecutionAllowed,
  isExplicitFreeModel,
  validCostSelection,
} from "./api-provider-catalog";
test("catalog exposes each provider once, and only supported direct YouTube capture is shown", () => {
  assert.equal(API_PROVIDERS.length, 17);
  assert.equal(new Set(API_PROVIDERS.map((p) => p.id)).size, 17);
  assert.deepEqual(
    API_PROVIDERS.filter((p) => "directVideo" in p && p.directVideo).map((p) => p.id),
    ["gemini"],
  );
});
test("model-priced routes cannot escape free policy via a provider-level label", () => {
  for (const model of [
    null,
    "openrouter/auto",
    "openai/gpt-4o",
    "anthropic/claude-sonnet:free:paid",
  ])
    assert.equal(freeExecutionAllowed("openrouter", "free-tier", model), false);
  assert.equal(freeExecutionAllowed("openrouter", "free-model", "openrouter/free"), true);
  assert.equal(isExplicitFreeModel("openrouter", "vendor/model:free"), true);
  assert.equal(validCostSelection("openrouter", "free-model", "vendor/model"), false);
  assert.equal(freeExecutionAllowed("anthropic", "free-tier", "anything"), false);
  assert.equal(freeExecutionAllowed("gemini", "free-tier", "gemini-3.1-flash-lite"), true);
  assert.equal(freeExecutionAllowed("gemini", "free-tier", "gemini-3.8-flash"), false);
  assert.equal(freeExecutionAllowed("nvidia", "free-tier", "nvidia/nemotron"), true);
  assert.equal(freeExecutionAllowed("nvidia", "paid", "nvidia/nemotron"), false);
  assert.equal(validCostSelection("nvidia", "free-tier", "nvidia/nemotron"), true);
});
