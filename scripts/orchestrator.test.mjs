import { test } from "node:test";
import assert from "node:assert/strict";
import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { StdioClientTransport } from "@modelcontextprotocol/sdk/client/stdio.js";
import { skills, skill } from "./orchestrator/skills.mjs";
import { run, safe, reviewResult } from "./orchestrator/worker.mjs";

test("all role mirrors match", () => {
  for (const s of skills) assert.equal(skill(s), skill(s, true));
});
test("review fails closed, critical outranks warnings", () => {
  const f = { severity: "Warning", file: "a", evidence: "b", fix: "c" };
  const verdict = (findings) => JSON.parse(reviewResult(JSON.stringify({ findings }))).verdict;
  assert.equal(verdict([]), "Pass");
  assert.equal(verdict([f]), "Warning");
  assert.equal(verdict([f, { ...f, severity: "Critical" }]), "Critical");
  assert.throws(() => verdict([{}]));
  assert.throws(() => reviewResult("incomplete"));
  assert.throws(() => safe("Bearer " + "x".repeat(20)));
});
test("task size, revision and path checks run before dispatch", async () => {
  for (const args of [
    { task: "a".repeat(66000) },
    { task: "inspect", files: ["src/../package.json"] },
    { review: true, base: "HEAD" },
  ])
    await assert.rejects(run("claude", { ...args, dry: true }));
});
for (const name of ["antigravity", "claude"]) {
  test(name + " bridge negotiates over stdio without any provider credentials", async () => {
    const client = new Client({ name: "studio-test", version: "1.0.0" });
    try {
      await client.connect(
        new StdioClientTransport({
          command: process.execPath,
          args: ["scripts/orchestrator/bridge.mjs", name],
          env: { PATH: process.env.PATH },
        }),
      );
      const tools = await client.listTools();
      assert.deepEqual(
        tools.tools.map((t) => t.name),
        ["consult_" + name],
      );
      const result = await client.callTool({
        name: "consult_" + name,
        arguments: { task: "Check scope" },
      });
      assert.equal(JSON.parse(result.content[0].text).name, name);
    } finally {
      await client.close();
    }
  });
}
test("mock providers enforce model output caps and discard truncated replies", async (t) => {
  const old = process.env;
  process.env = { PATH: old.PATH, GEMINI_API_KEY: "mock", ANTHROPIC_API_KEY: "mock" };
  t.after(() => {
    process.env = old;
  });
  let truncated = false;
  t.mock.method(globalThis, "fetch", async (url, opts) => {
    const body = JSON.parse(opts.body);
    const claude = new URL(url).hostname === "api.anthropic.com";
    assert.equal(opts.redirect, "error");
    assert.equal(
      claude ? body.max_tokens : body.generationConfig.maxOutputTokens,
      claude ? 2048 : 4096,
    );
    const text = "scope verified";
    return Response.json(
      claude
        ? { stop_reason: truncated ? "max_tokens" : "end_turn", content: [{ text }] }
        : { candidates: [{ finishReason: "STOP", content: { parts: [{ text }] } }] },
    );
  });
  for (const name of ["antigravity", "claude"])
    assert.equal(await run(name, { task: "inspect" }), "scope verified");
  truncated = true;
  await assert.rejects(run("claude", { task: "inspect" }));
});
