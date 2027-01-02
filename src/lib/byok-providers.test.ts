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
  customEndpointAllowed: true,
};
const owner = "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb";
const foreign = "cccccccc-cccc-4ccc-8ccc-cccccccccccc";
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
          assert.equal(headers.get("HTTP-Referer"), "https://evermind.pages.dev");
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
function keyDatabase(admin: boolean) {
  return createClient<Database>("https://db.example.com", "fake", {
    global: {
      fetch: async (url) => {
        const u = new URL(String(url)),
          p = u.searchParams;
        if (u.pathname.endsWith("rpc/has_role")) return Response.json(admin);
        if (u.pathname.endsWith("rpc/is_banned")) return Response.json(false);
        if (u.pathname.endsWith("chat_messages")) return Response.json([]);
        assert.equal(p.get("enabled"), "eq.true");
        const row = {
          id: providerId,
          provider: "custom",
          api_key: apiKey,
          endpoint: endpoint + "?secret=hidden",
          model: "saved",
        };
        if (p.get("user_id") !== "eq." + owner) return Response.json([]);
        return Response.json(p.has("id") ? row : [row]);
      },
    },
  });
}
test("custom AI addresses are never called for a non-administrator", async () => {
  let calls = 0;
  const fetchImpl = async () => (calls++, Response.json({}));
  const { customEndpointAllowed: _allowed, ...unchecked } = resolved;
  await assert.rejects(generateRoleTextOnce({ ...args, resolved: unchecked, fetchImpl }), {
    httpStatus: 403,
  });
  const db = keyDatabase(false);
  assert.deepEqual(await listUserAssistantProviders(owner, () => db), []);
  const opts = { providerId, supabaseAdmin: db, fetchImpl };
  await assert.rejects(resolveUserAiKey(owner, "assistant", [], opts), { httpStatus: 403 });
  assert.equal(calls, 0);
});
test("owner-scoped selection, masked metadata and no foreign fallback", async () => {
  const db = keyDatabase(true);
  const providers = await listUserAssistantProviders(owner, () => db);
  assert.equal(providers[0]?.endpointHost, "llm.example.com");
  assert.doesNotMatch(JSON.stringify(providers), /private-token|hidden|api_key/);
  const opts = { providerId, supabaseAdmin: db };
  const picked = await resolveUserAiKey(owner, "assistant", [], opts);
  assert.equal(picked.autoFallback, false);
  assert.equal(picked.customEndpointAllowed, true);
  await assert.rejects(resolveUserAiKey(foreign, "assistant", [], opts), { httpStatus: 403 });
  await assert.rejects(
    sendAssistantMessage(
      foreign,
      { message: "hello", providerId },
      { db, generateRoleText: (o) => generateRoleText({ ...o, supabaseAdmin: db }) },
    ),
    { status: 403 },
  );
});

function miningCostDatabase(includeFree: boolean) {
  const row = { provider: "gemini", api_key: "fixture-only", model: null, endpoint: null, enabled: true,
    status: "ok", cooldown_until: null, monthly_limit_usd: 100, spend_usd: 0, updated_at: null };
  const paid = { ...row, id: "paid-key", cost_kind: "paid", rank: 0 };
  const free = { ...row, id: "free-key", cost_kind: "free-tier", rank: 1 };
  return createClient<Database>("https://db.example.com", "fake", { auth: { persistSession: false }, global: {
    fetch: async (input) => {
      const url = new URL(String(input));
      const q = url.searchParams;
      if(url.pathname.endsWith("rpc/api_monthly_key_usage"))return Response.json([{key_id:"paid-key",estimated_cost:0,calls:0}]);
      if (url.pathname.endsWith("user_ai_roles")) {
        const assigned = { role: q.get("role")?.slice(3) ?? "mine", provider: "gemini", key_id: paid.id, auto_fallback: true, team_key_ids: [paid.id, free.id], exclusive: false };
        return Response.json(q.has("role") ? assigned : [assigned]);
      }
      assert.ok(url.pathname.endsWith("user_ai_keys"));
      if (q.has("id")) return Response.json(q.get("id") === "eq.paid-key" ? paid : free);
      // Deliberately ignore the server-side filter so the defensive local check is exercised too.
      return Response.json(includeFree ? [paid, free] : [paid]);
    },
  } });
}

test("background mining and its write-up/Core Brain cannot use a paid key even when assigned", async () => {
  for (const role of ["mine", "mine_write", "core_brain"] as const) {
    const db = miningCostDatabase(true);
    assert.equal((await resolveUserAiKey(owner, role, [], { supabaseAdmin: db })).id, "free-key");
    await assert.rejects(resolveUserAiKey(owner, role, [], { supabaseAdmin: db, providerId: "paid-key" }), { httpStatus: 403 });
    await assert.rejects(resolveUserAiKey(owner, role, [], { supabaseAdmin: miningCostDatabase(false) }), { code: "no_credential" });
    await assert.rejects(resolveUserAiKey(owner, role, ["free-key"], { supabaseAdmin: db }), { code: "no_credential" });
  }
  const db = miningCostDatabase(true);
  assert.equal((await resolveUserAiKey(owner, "assistant", [], { supabaseAdmin: db, providerId: "paid-key" })).id, "paid-key");
});

test("a free-only OpenRouter text job cannot be overridden to paid or fall back to a paid model",async()=>{
 let calls=0;const key={...resolved,provider:"openrouter",endpoint:null,model:"openrouter/free",freeOnly:true,costKind:"free-model"};
 await assert.rejects(generateRoleTextOnce({...args,resolved:key,modelOverride:"openai/gpt-4o",fetchImpl:async()=>{calls++;return Response.json({});}}),{code:"no_credential"});
 assert.equal(calls,0);
 const r=await generateRoleTextOnce({...args,resolved:key,fetchImpl:async(_url,init)=>{calls++;assert.equal(JSON.parse(String(init?.body)).model,"openrouter/free");return Response.json({choices:[{message:{content:"safe"}}]});}});assert.equal(r.text,"safe");assert.equal(calls,1);
});
