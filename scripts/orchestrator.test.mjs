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
  process.env = {
    PATH: old.PATH,
    GEMINI_API_KEY: "mock",
    GEMINI_MODEL: "ignored",
    ANTHROPIC_API_KEY: "mock",
  };
  t.after(() => {
    process.env = old;
  });
  let truncated = false;
  t.mock.method(globalThis, "fetch", async (url, opts) => {
    const body = JSON.parse(opts.body);
    if (url.includes("anthropic.com"))
      assert.equal(opts.headers["anthropic-version"], "2026-10-21");
    const claude = new URL(url).hostname === "api.anthropic.com";
    if (!claude) assert.match(url, /models\/helium:generateContent$/);
    assert.equal(opts.redirect, "error");
    assert.equal(
      claude ? body.max_tokens : body.generationConfig.maxOutputTokens,
      claude ? 1200 : 4096,
    );
    const text = "scope verified";
    return Response.json(
      claude
        ? {
            stop_reason: truncated ? "max_tokens" : "end_turn",
            usage: { input_tokens: 7, output_tokens: 2 },
            content: [{ type: "text", text }],
          }
        : { candidates: [{ finishReason: "STOP", content: { parts: [{ text }] } }] },
    );
  });
  assert.equal(await run("antigravity", { task: "inspect" }), "scope verified");
  const body = payload("system", "inspect");
  assert.equal(await messages(body), "scope verified");
  truncated = true;
  await assert.rejects(messages(body));
});

import { payload, messages, reserve, loadAnthropicApiKey } from "./orchestrator/claude.mjs";
import { allowed } from "./orchestrator/worker.mjs";
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
test("Claude context and tiers", () => {
  for (const path of [
    "package-lock.json",
    "a/pnpm-lock.yaml",
    "bun.lock",
    "dist/test.ts",
    ".qa-artifacts/x",
    "src/routeTree.gen.ts",
    "src/generated/q.ts",
  ])
    assert.equal(allowed(path), false);
  assert.ok(allowed("scripts/orchestrator/worker.mjs"));
  assert.throws(() => payload("a", "b".repeat(18000)));
  assert.equal(payload("a", "b").system[0].cache_control.type, "ephemeral");
  const deep = payload("a", "b", { deep: true });
  assert.equal(deep.model, "claude-opus-5-5");
  assert.equal(deep.max_tokens, 2048);
  const ping = payload("a", "b", { ping: true });
  assert.equal(ping.max_tokens, 32);
  assert.equal(ping.system, undefined);
});
test("Claude refuses duplicate, retry and third call", (t) => {
  const dir = mkdtempSync(join(tmpdir(), "claude-test-"));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  reserve(dir, "phase", "first", {});
  assert.throws(() => reserve(dir, "phase", "first", {}));
  assert.throws(() => reserve(dir, "phase", "retry", { GITHUB_RUN_ATTEMPT: "2" }));
  reserve(dir, "phase", "second", {});
  assert.throws(() => reserve(dir, "phase", "third", {}));
});
test("Claude loads ANTHROPIC_API_KEY from .env.local without overriding explicit env", (t) => {
  const dir = mkdtempSync(join(tmpdir(), "claude-env-"));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  const envFile = join(dir, ".env.local");
  writeFileSync(envFile, '# comment\nANTHROPIC_API_KEY="mock-anthropic-key-123"\n');
  const env = {};
  assert.equal(loadAnthropicApiKey(envFile, env), "mock-anthropic-key-123");
  assert.equal(env.ANTHROPIC_API_KEY, "mock-anthropic-key-123");
  const presetEnv = { ANTHROPIC_API_KEY: "mock-override-key" };
  assert.equal(loadAnthropicApiKey(envFile, presetEnv), "mock-override-key");
  const emptyFile = join(dir, ".env.empty");
  writeFileSync(emptyFile, "ANTHROPIC_API_KEY=\n");
  assert.equal(loadAnthropicApiKey(emptyFile, {}), "");
});

import { plan, route } from "./orchestrator/router.mjs";
import { models, consult } from "./orchestrator/nvidia.mjs";
test("Astra routes sequential advice and keeps deployment", async (t) => {
  const old = process.env;
  process.env = { PATH: old.PATH };
  t.after(() => {
    process.env = old;
  });
  const calls = [];
  t.mock.method(globalThis, "fetch", async (url, opts) => {
    assert.equal(url, "https://integrate.api.nvidia.com/v1/chat/completions");
    calls.push(JSON.parse(opts.body).model);
    return Response.json({ choices: [{ finish_reason: "stop", message: { content: "ok" } }] });
  });
  assert.match(await consult("inspect"), /skipped/);
  assert.equal(calls.length, 0);
  assert.equal(plan("x".repeat(8001)).length, 3);
  assert.equal(plan("Safari UI")[0].worker, "antigravity");
  process.env.NVIDIA_API_KEY = "mock";
  const steps = await route("1. inspect\n2. security audit\n3. deploy");
  assert.deepEqual(calls, [models.fast, models.deep]);
  assert.equal(steps[2].worker, "astra");
  assert.throws(() => plan("nvapi-" + "a".repeat(20)));
});
