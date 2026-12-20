import assert from "node:assert/strict";
import test from "node:test";
import { cutover } from "./pages-cutover.mjs";
const env = { CLOUDFLARE_ACCOUNT_ID: "a".repeat(32), CLOUDFLARE_API_TOKEN: "test" };
test("production cutover is scoped to the dedicated Pages project and branch", async () => {
  let p = {
    name: "evermind",
    subdomain: "evermind.pages.dev",
    domains: ["evermind.pages.dev"],
    source: {
      type: "github",
      config: { owner: "Bayasaa1", repo_name: "evermine-knowledge-miner" },
    },
  };
  const calls = [];
  const mock = async (url, init) => {
    calls.push(init.method);
    assert.ok(url.endsWith("/projects/evermind") || url.endsWith("/projects/evermind/deployments"));
    if (init.method === "PATCH") {
      const change = JSON.parse(init.body);
      assert.deepEqual(Object.keys(change).sort(), ["build_config", "production_branch", "source"]);
      assert.equal(change.production_branch, "cloudflare-live");
      assert.equal(change.source.config.preview_deployment_setting, "none");
      p = { ...p, ...change };
    }
    if (init.method === "POST") {
      assert.equal(init.body.get("branch"), "cloudflare-live");
      p.canonical_deployment = { deployment_trigger: { metadata: { branch: "cloudflare-live" } } };
    }
    return Response.json({ success: true, result: p });
  };
  await cutover(env, mock);
  await cutover(env, mock);
  assert.deepEqual(calls, ["GET", "PATCH", "GET", "POST", "GET"]);
  p.domains.push("ever-mind.dev");
  await assert.rejects(cutover(env, mock), /Unexpected Pages/);
  assert.equal(calls.at(-1), "GET");
});
