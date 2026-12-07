import { test } from "node:test";
import assert from "node:assert/strict";
import { isAllowedAiEndpoint } from "./safe-endpoint";
test("custom AI address must be a known provider", () => {
  assert.equal(isAllowedAiEndpoint("https://api.openai.com/v1"), true);
  assert.equal(isAllowedAiEndpoint("https://myres.openai.azure.com/openai"), true);
  assert.equal(isAllowedAiEndpoint("https://attacker.example.com/v1"), false);
  assert.equal(isAllowedAiEndpoint("https://api.openai.com.evil.com/v1"), false);
  assert.equal(isAllowedAiEndpoint("http://api.openai.com/v1"), false);
  assert.equal(isAllowedAiEndpoint(null), true);
});
