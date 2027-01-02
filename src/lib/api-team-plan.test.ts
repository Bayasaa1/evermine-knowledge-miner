import { test } from "node:test";
import assert from "node:assert/strict";
import { buildFreeTeamPlan, roleEligible } from "./api-team-plan";
const key = (
  id: string,
  provider: string,
  costKind = "free-tier",
  model: string | null = null,
) => ({ id, provider, costKind, model, enabled: true, status: "ok" });
test("free smart teams prefer diverse providers and preserve a separate video lane", () => {
  const rows = [
    key("g", "gemini"),
    key("n", "nvidia"),
    key("r", "groq"),
    key("c", "cerebras"),
    key("o", "openrouter", "free-model", "vendor/model:free"),
    key("p", "anthropic", "paid"),
  ];
  const plan = buildFreeTeamPlan(rows);
  const byRole = Object.fromEntries(plan.map((p) => [p.role, p.keyIds]));
  assert.deepEqual(byRole["mine"], ["g"]);
  assert.equal(byRole["chat"]?.[0], "n");
  assert.ok(byRole["mine_write"]?.includes("o"));
  assert.ok(!JSON.stringify(plan).includes('"p"'));
  assert.equal(roleEligible("mine", rows[1]!), false);
  assert.equal(roleEligible("mine_write", rows[1]!), true);
});
test("sole free Gemini remains available for video and paid or retired keys are not assigned", () => {
  const rows = [
    key("g", "gemini"),
    key("retired", "github"),
    key("p", "openrouter", "free-tier", "vendor/paid"),
  ];
  assert.deepEqual(buildFreeTeamPlan(rows).find((p) => p.role === "mine")?.keyIds, ["g"]);
  assert.ok(!JSON.stringify(buildFreeTeamPlan(rows)).includes('"retired"'));
  assert.equal(roleEligible("mine_write", rows[2]!), false);
});
