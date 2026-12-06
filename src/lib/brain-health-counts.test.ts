import { test } from "node:test";
import assert from "node:assert/strict";
import { deepBrainCounts } from "./brain-health-counts";

test("health counts camelCase deepBrain evidence", () => {
  assert.deepEqual(deepBrainCounts({ result: { deepBrain: {
    mentalModels: [{}, {}], verbatimQuotes: [{}], frameworks: [{}, {}, {}],
  } } }), { models: 2, quotes: 1, rules: 3 });
});
test("health retains legacy snake_case evidence", () => {
  assert.deepEqual(deepBrainCounts({ result: { deep: {
    mental_models: [{}], core_mental_models: [{}], verbatim_quotes: [{}, {}],
    signature_quotes_and_stories: [{}], decision_rules: [{}], decision_playbooks: [{}],
  } } }), { models: 2, quotes: 3, rules: 2 });
});
test("health adds rebuilt layers beside original evidence without mutation", () => {
  const payload = { result: { deepBrain: { mentalModels: [{}] } }, deepBrainRebuild: [
    { mentalModels: [{}], verbatimQuotes: [{}, {}], frameworks: [{}] },
    { mental_models: [{}], decision_rules: [{}] }, null,
  ] };
  const before = JSON.stringify(payload);
  assert.deepEqual(deepBrainCounts(payload), { models: 3, quotes: 2, rules: 2 });
  assert.equal(JSON.stringify(payload), before);
});
test("health handles empty or malformed layers", () => {
  assert.deepEqual(deepBrainCounts({ result: null, deepBrainRebuild: "bad" }), { models: 0, quotes: 0, rules: 0 });
});