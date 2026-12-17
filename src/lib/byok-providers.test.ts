import { test } from "node:test";
import assert from "node:assert/strict";
import { createClient } from "@supabase/supabase-js";
import type { Database } from "@/integrations/supabase/types";
import { isSafeCustomAiEndpoint } from "./safe-endpoint";
import {
  generateRoleTextOnce,
  generateRoleText,
  listUserAssistantProviders,
  resolveUserAiKey,
  sanitizeModelId,
} from "./user-ai.server";
import { sendAssistantMessage } from "./assistant-chat.server";
const providerId = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa";
const apiKey = "private-token-1234";
const endpoint = "https://llm.example.com/v1";
const resolved = {
  id: providerId,
  provider: "custom",
  apiKey,
  tail: "1234",
  model: "saved",
  endpoint,
  autoFallback: false,
};
const args = { system: "system", prompt: "hello" };
test("custom addresses are checked before network access", async () => {
  for (const url of [endpoint, "https://openrouter.ai/api/v1"])
    assert.ok(isSafeCustomAiEndpoint(url));
  for (const url of [
    "",
    "http://example.com",
    "https://user:pass@example.com",
    ...[
      "localhost",
      "a.localhost",
      "x.internal",
      "x.local",
      "127.0.0.1",
      "169.254.169.254",
      "10.0.0.5",
      "192.168.1.20",
      "172.31.0.1",
      "100.64.0.1",
      "[::1]",
      "[fe80::1]",
      "[fc00::1]",
    ].map((h) => "https://" + h + "/latest/meta-data"),
  ]) {
    assert.equal(isSafeCustomAiEndpoint(url), false);
    await assert.rejects(
      generateRoleTextOnce({
        ...args,
        resolved: { ...resolved, endpoint: url },
        fetchImpl: async () => assert.fail(),
      }),
      { status: 400 },
    );
  }
  for (const bad of ["", "a b", "a\n", "a\u0000", "a".repeat(161)])
    assert.equal(sanitizeModelId(bad), null);
});
for (const [provider, modelOverride, target] of [
  ["openrouter", "anthropic/claude-3.7-sonnet", "https://openrouter.ai/api/v1/chat/completions"],
  ["custom", "new-model", endpoint + "/chat/completions"],
  ["openai", "gpt-5-preview", "https://api.openai.com/v1/chat/completions"],
  ["anthropic", "claude-sonnet-4-0", "https://api.anthropic.com/v1/messages"],
  [
    "gemini",
    "gemini-preview",
    "https://generativelanguage.googleapis.com/v1beta/models/gemini-preview:generateContent",
  ],
] as const)
  test(provider + " directly routes override", async () => {
    let calls = 0;
    const run = await generateRoleTextOnce({
      ...args,
      resolved: { ...resolved, provider, endpoint: provider === "custom" ? target + "///" : null },
      modelOverride,
      fetchImpl: async (url, init) => {
        calls++;
        assert.equal(String(url).split("?")[0], target);
        const headers = new Headers(init?.headers);
        if (provider !== "gemini") {
          assert.equal(JSON.parse(String(init?.body)).model, modelOverride);
          if (provider !== "anthropic")
            assert.equal(headers.get("Authorization"), "Bearer " + apiKey);
        }
        if (provider === "openrouter") {
          assert.equal(headers.get("HTTP-Referer"), "https://ever-mind.dev");
          assert.equal(headers.get("X-Title"), "Evermind");
        }
        return Response.json({
          choices: [{ message: { content: "ok" } }],
          content: [{ text: "ok" }],
          candidates: [{ content: { parts: [{ text: "ok" }] } }],
        });
      },
    });
    assert.equal(calls, 1);
    assert.equal(run.text, "ok");
    assert.equal(run.model, modelOverride);
  });
test("owner-scoped selection, masked metadata and no foreign fallback", async () => {
  const db = createClient<Database>("https://db.example.com", "fake", {
    global: {
      fetch: async (url) => {
        const u = new URL(String(url)),
          p = u.searchParams;
        if (u.pathname.endsWith("chat_messages")) return Response.json([]);
        assert.equal(p.get("enabled"), "eq.true");
        const row = {
          id: providerId,
          provider: "custom",
          api_key: apiKey,
          endpoint: endpoint + "?secret=hidden",
          model: "saved",
        };
        if (p.get("user_id") !== "eq.owner") return Response.json([]);
        return Response.json(p.has("id") ? row : [row]);
      },
    },
  });
  const providers = await listUserAssistantProviders("owner", () => db);
  assert.equal(providers[0]?.endpointHost, "llm.example.com");
  assert.doesNotMatch(JSON.stringify(providers), /private-token|hidden|api_key/);
  const opts = { providerId, supabaseAdmin: db };
  assert.equal((await resolveUserAiKey("owner", "assistant", [], opts)).autoFallback, false);
  await assert.rejects(resolveUserAiKey("foreign", "assistant", [], opts), { httpStatus: 403 });
  await assert.rejects(
    sendAssistantMessage(
      "foreign",
      { message: "hello", providerId },
      { db, generateRoleText: (o) => generateRoleText({ ...o, supabaseAdmin: db }) },
    ),
    { status: 403 },
  );
});
