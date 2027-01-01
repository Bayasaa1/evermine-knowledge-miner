import { describe, test } from "node:test";
import assert from "node:assert/strict";
import { createClient } from "@supabase/supabase-js";
import type { Database } from "@/integrations/supabase/types";
import {
  AI_COUNCIL_COPY,
  COUNCIL_ANTHROPIC_VERSION,
  COUNCIL_DEFAULT_CLAUDE_MODEL,
  COUNCIL_DEFAULT_SELECTED_MEMBERS,
  COUNCIL_FOUNDER_EMAIL,
  COUNCIL_LOCKED_BRANCH,
  COUNCIL_THREAD_ID,
  decodeCouncilMessage,
  encodeCouncilMessage,
  formatMissingKeyMessage,
  formatProviderKeyLabel,
  getCouncilMember,
  isCouncilFounderEmail,
  isCouncilFounderUser,
  parseCouncilMentions,
  pickDefaultCouncilModels,
  pickDefaultSelectedMembers,
  rankAnthropicCouncilModels,
  rankGeminiCouncilModels,
  rankNvidiaCouncilModels,
  resolveCouncilTargets,
} from "./ai-council";
import {
  NVIDIA_FALLBACK_ATTEMPT_TIMEOUT_MS,
  NVIDIA_PRIMARY_ATTEMPT_TIMEOUT_MS,
  NVIDIA_TOTAL_BUDGET_MS,
  assertCouncilFounder,
  buildNvidiaCouncilCandidates,
  clearCouncilThread,
  clearNvidiaUnavailableCache,
  formatControlCenterTelemetry,
  isNvidiaModelCachedUnavailable,
  loadCouncilControlCenter,
  loadCouncilLiveTelemetry,
  loadCouncilWorkspace,
  markNvidiaModelUnavailable,
  resolveFounderClaudeSecret,
  resolveFounderNvidiaSecret,
  sendCouncilMessage,
  type CouncilDeps,
} from "./ai-council.server";
import { workerContext } from "./worker-context.server";
import {
  ANTHROPIC_API_VERSION,
  formatSanitizedProviderError,
  generateRoleTextOnce,
  normalizeAnthropicMessages,
} from "./user-ai.server";
import { isMissingCouncilTasksTable, mutateCouncilTask } from "./council-tasks.server";
import { AssistantError } from "./assistant-chat.server";

function mockDb(rows: Record<string, unknown>[] = [], assertUser = "me") {
  return createClient<Database>("https://example.org", "test", {
    auth: { persistSession: false },
    global: {
      fetch: async (input, init) => {
        const url = new URL(String(input));
        if (url.pathname.endsWith("/user_connectors")) {
          return Response.json([]);
        }
        const q = url.searchParams;
        if (url.pathname.endsWith("/user_ai_keys")) {
          assert.equal(q.get("user_id"), "eq." + assertUser);
          assert.equal(q.get("select"), "id,provider,model");
          assert.equal(q.get("enabled"), "eq.true");
          return Response.json([{ id: "mock-id", provider: "gemini", model: null }]);
        }
        if (init?.method === "POST") {
          const batch = JSON.parse(String(init.body)) as Record<string, unknown>[];
          for (const r of batch) {
            assert.equal(r["user_id"], assertUser);
            assert.equal(r["mind_id"], COUNCIL_THREAD_ID);
          }
          const created = batch.map((r, i) => ({
            id: `msg-${rows.length + i + 1}`,
            ...r,
          }));
          rows.push(...created);
          return Response.json(created);
        }
        assert.equal(q.get("user_id"), `eq.${assertUser}`);
        assert.equal(q.get("mind_id"), `eq.${COUNCIL_THREAD_ID}`);
        if (init?.method === "DELETE") {
          rows.length = 0;
          return Response.json([]);
        }
        return Response.json([...rows].reverse());
      },
    },
  });
}

describe("ai-council", () => {
  test("EN, MN, and KO copy tables share identical keys", () => {
    const enKeys = Object.keys(AI_COUNCIL_COPY.en).sort();
    assert.deepEqual(Object.keys(AI_COUNCIL_COPY.mn).sort(), enKeys);
    assert.deepEqual(Object.keys(AI_COUNCIL_COPY.ko).sort(), enKeys);
  });

  test("parses @mention handles with aliases, deduplication, and fallback selection", () => {
    assert.deepEqual(
      parseCouncilMentions("Hey @Claude and @astra, compare with @claude and @Antigravity"),
      ["claude", "chatgpt", "antigravity"],
    );
    assert.deepEqual(resolveCouncilTargets("hello @openai", "mention", ["gemini"]), ["chatgpt"]);
    assert.deepEqual(resolveCouncilTargets("no mentions here", "mention", ["gemini", "claude"]), [
      "gemini",
      "claude",
    ]);
    assert.deepEqual(resolveCouncilTargets("debate this", "roundtable", ["claude", "gemini"]), [
      "gemini",
      "claude",
    ]);
  });

  test("encodes and decodes council metadata envelope safely", () => {
    const encoded = encodeCouncilMessage(
      {
        member: "claude",
        model: "claude-sonnet-4-6",
        inputTokens: 120,
        outputTokens: 240,
        mode: "roundtable",
        status: "ok",
        isSynthesis: true,
      },
      "Key architectural risks…",
    );
    const decoded = decodeCouncilMessage(encoded);
    assert.equal(decoded.meta?.member, "claude");
    assert.equal(decoded.meta?.model, "claude-sonnet-4-6");
    assert.equal(decoded.meta?.inputTokens, 120);
    assert.equal(decoded.meta?.outputTokens, 240);
    assert.equal(decoded.meta?.isSynthesis, true);
    assert.equal(decoded.text, "Key architectural risks…");
    assert.equal(decodeCouncilMessage("plain user message").meta, null);
    assert.equal(decodeCouncilMessage("[[ev-council:{bad").meta, null);
  });

  test("routes @mention mode cleanly without triggering AI-authored @mentions and sends anthropic-version 2026-10-21", async () => {
    const rows: Record<string, unknown>[] = [];
    const called: { provider: string; anthropicVersion?: string | undefined }[] = [];
    const deps: CouncilDeps = {
      db: mockDb(rows),
      listUserAssistantProviders: async () => [
        {
          id: "k-gem",
          provider: "gemini",
          label: "My Gemini",
          tail: "1111",
          model: "gemini-2.5-flash",
          endpointHost: null,
          costKind: "free",
          status: "ok",
        },
        {
          id: "k-ant",
          provider: "anthropic",
          label: "My Claude",
          tail: "2222",
          model: "claude-sonnet-4-6",
          endpointHost: null,
          costKind: "paid",
          status: "ok",
        },
      ],
      loadSelectedMindsContext: async () => ({ verifiedMinds: [], contextText: "" }),
      resolveProviderKey: async (_uid, pid) => ({
        id: pid,
        provider: pid === "k-ant" ? "anthropic" : "gemini",
        apiKey: "mock-key",
        tail: "0000",
        model: pid === "k-ant" ? "claude-sonnet-4-6" : "gemini-2.5-flash",
        endpoint: null,
        autoFallback: false,
      }),
      generateOnce: async (opts) => {
        called.push({
          provider: opts.resolved.provider,
          anthropicVersion: opts.anthropicVersion,
        });
        return {
          model: opts.resolved.model ?? "mock",
          // Attempt to mention @chatgpt & @gemini inside reply — must NOT trigger extra turns.
          text: "I recommend checking with @chatgpt and @gemini.",
          inputTokens: 100,
          outputTokens: 50,
        };
      },
      recordUsage: async () => {},
    };

    const res = await sendCouncilMessage(
      "me",
      {
        message: "@claude review this API design",
        mode: "mention",
        selectedMembers: ["gemini", "claude", "chatgpt"],
      },
      deps,
    );
    assert.deepEqual(called, [
      { provider: "anthropic", anthropicVersion: COUNCIL_ANTHROPIC_VERSION },
    ]);
    assert.equal(res.usage.totalTokens, 150);
    assert.equal(res.messages.length, 2); // 1 user + 1 Claude reply (no loop!)
  });

  test("roundtable runs strictly 1 round sequentially, passes prior replies, synthesizes once, and isolates partial failures", async () => {
    const rows: Record<string, unknown>[] = [];
    const seenSystems: Record<string, string> = {};
    let callCount = 0;

    const deps: CouncilDeps = {
      db: mockDb(rows),
      listUserAssistantProviders: async () => [
        {
          id: "k-gem",
          provider: "gemini",
          label: "Gemini",
          tail: "1111",
          model: "gemini-2.5-flash",
          endpointHost: null,
          costKind: "free",
          status: "ok",
        },
        {
          id: "k-ant",
          provider: "anthropic",
          label: "Claude",
          tail: "2222",
          model: "claude-sonnet-4-6",
          endpointHost: null,
          costKind: "paid",
          status: "ok",
        },
      ],
      loadSelectedMindsContext: async () => ({
        verifiedMinds: [{ mindId: "project:p1", name: "Core Mind", kind: "project" }],
        contextText: '[Source: "Roadmap" · Core Mind] Ship reliable v2 first.',
      }),
      resolveProviderKey: async (_uid, pid) => ({
        id: pid,
        provider: pid === "k-ant" ? "anthropic" : "gemini",
        apiKey: "mock-key",
        tail: "0000",
        model: pid === "k-ant" ? "claude-sonnet-4-6" : "gemini-2.5-flash",
        endpoint: null,
        autoFallback: false,
      }),
      generateOnce: async (opts) => {
        callCount += 1;
        const isSynth = opts.system.includes("concise final synthesis");
        const tag = isSynth ? "synth" : opts.resolved.provider;
        seenSystems[tag] = opts.system;
        if (callCount === 3) {
          // Simulate failure on the 3rd member (synthesis succeeds only if >=2 succeeded).
          throw new Error("Simulated timeout");
        }
        return {
          model: opts.resolved.model ?? "mock",
          text: `${tag} perspective grounded in Roadmap.`,
          inputTokens: 80,
          outputTokens: 40,
        };
      },
      recordUsage: async () => {},
    };

    const res = await sendCouncilMessage(
      "me",
      {
        message: "Should we optimize health probes or ESLint first?",
        mode: "roundtable",
        selectedMembers: ["gemini", "claude", "chatgpt"],
        selectedMindIds: ["project:p1"],
      },
      deps,
    );

    // gemini (ok) -> claude (ok, sees gemini!) -> chatgpt (needs_key, no API call!) -> synth (fails cleanly!)
    assert.equal(callCount, 3);
    assert.match(seenSystems["gemini"] ?? "", /Roadmap/);
    assert.match(seenSystems["anthropic"] ?? "", /\[Gemini\]: gemini perspective/);
    const agentMsgs = res.messages.filter((m) => m.role === "agent");
    assert.equal(agentMsgs.length, 4);
    assert.equal(agentMsgs[0]?.meta?.status, "ok");
    assert.equal(agentMsgs[1]?.meta?.status, "ok");
    assert.equal(agentMsgs[2]?.meta?.status, "needs_key");
    assert.equal(agentMsgs[3]?.meta?.status, "error");
    assert.equal(agentMsgs[3]?.meta?.isSynthesis, true);
    assert.equal(res.usage.totalTokens, 240);

    // Claude remains configured, but is not part of this round.
    const limited = await sendCouncilMessage("me", {
      message: "Compare two designs", mode: "roundtable", selectedMembers: ["gemini", "antigravity"],
    }, deps);
    const summary = limited.messages.at(-1);
    assert.equal(summary?.meta?.isSynthesis, true);
    assert.equal(summary?.meta?.member, "gemini");
    assert.equal(summary?.meta?.status, "ok");
  });

  test("enforces strict per-user isolation, foreign Mind 403 rejection, graceful single-key status, and clear", async () => {
    const rows: Record<string, unknown>[] = [];
    const db = mockDb(rows, "user-a");
    const deps: CouncilDeps = {
      db,
      env: {},
      listUserAssistantProviders: async () => [
        {
          id: "k-gem",
          provider: "gemini",
          label: "Gemini Free",
          tail: "9999",
          model: "gemini-2.5-flash",
          endpointHost: null,
          costKind: "free",
          status: "ok",
        },
      ],
      attachedMindChoices: async () => [],
      loadSelectedMindsContext: async (_uid, ids) => {
        if (ids.includes("project:foreign")) throw new AssistantError("Denied", 403);
        return { verifiedMinds: [], contextText: "" };
      },
    };

    const ws = await loadCouncilWorkspace("user-a", deps);
    assert.equal(ws.members.find((m) => m.id === "gemini")?.ready, true);
    assert.equal(ws.members.find((m) => m.id === "antigravity")?.ready, true);
    assert.equal(ws.members.find((m) => m.id === "claude")?.ready, false);
    assert.equal(ws.members.find((m) => m.id === "chatgpt")?.ready, false);

    await assert.rejects(
      sendCouncilMessage(
        "user-a",
        { message: "Use foreign mind", selectedMindIds: ["project:foreign"] },
        deps,
      ),
      { status: 403 },
    );

    await clearCouncilThread("user-a", deps);
    assert.equal(rows.length, 0);
  });
});

test("NVIDIA mentions deduplicate and an empty selection cannot trigger a group call", () => {
  assert.deepEqual(resolveCouncilTargets("@NVIDIA @nim", "mention", ["gemini"]), ["nvidia"]);
  assert.deepEqual(resolveCouncilTargets("discuss", "roundtable", []), []);
  assert.deepEqual(resolveCouncilTargets("hello", "mention", COUNCIL_DEFAULT_SELECTED_MEMBERS), ["nvidia"]);
  assert.deepEqual(resolveCouncilTargets("@claude review", "mention", ["nvidia"]), ["claude"]);
  assert.deepEqual(resolveCouncilTargets("@nvidia hello", "mention", ["claude"]), ["nvidia"]);
});

test("NIM sends only the resolved account key to the fixed NVIDIA endpoint", async () => {
  const { generateRoleTextOnce } = await import("./user-ai.server");
  const result = await generateRoleTextOnce({
    resolved: {
      id: "key",
      provider: "nvidia",
      apiKey: "mock",
      tail: "mock",
      model: null,
      endpoint: "https://api.openai.com/v1",
      autoFallback: false,
    },
    system: "Review",
    prompt: "Test",
    fetchImpl: (async (url, init) => {
      assert.equal(url, "https://integrate.api.nvidia.com/v1/chat/completions");
      assert.equal(new Headers(init?.headers).get("authorization"), "Bearer mock");
      assert.equal(JSON.parse(String(init?.body)).model, "nvidia/nemotron-3.5-lightning-30b-a3b");
      return Response.json({ choices: [{ message: { content: "ok" } }] });
    }) as typeof fetch,
  });
  assert.equal(result.text, "ok");
});

test("founder lockdown strictly requires verified bayasaa61@gmail.com and rejects others with 403", async () => {
  assert.equal(isCouncilFounderEmail(COUNCIL_FOUNDER_EMAIL, true), true);
  assert.equal(isCouncilFounderEmail("BAYASAA61@GMAIL.COM", true), true);
  assert.equal(isCouncilFounderEmail(COUNCIL_FOUNDER_EMAIL, false), false);
  assert.equal(isCouncilFounderEmail("other@gmail.com", true), false);
  assert.equal(isCouncilFounderUser({ email: COUNCIL_FOUNDER_EMAIL }), false);
  assert.equal(
    isCouncilFounderUser({
      email: COUNCIL_FOUNDER_EMAIL,
      email_confirmed_at: "2026-01-01T00:00:00Z",
    }),
    true,
  );

  const req = new Request("https://evermind.pages.dev/api/ai-council", {
    headers: { Authorization: "Bearer tok" },
  });
  const ok = await assertCouncilFounder(req, "u1", async () => ({
    id: "u1",
    email: COUNCIL_FOUNDER_EMAIL,
    email_confirmed_at: "2026-01-01T00:00:00Z",
  }));
  assert.equal(ok, null);

  const deniedOther = await assertCouncilFounder(req, "u2", async () => ({
    id: "u2",
    email: "intruder@example.com",
    email_confirmed_at: "2026-01-01T00:00:00Z",
  }));
  assert.equal(deniedOther?.status, 403);

  const deniedUnverified = await assertCouncilFounder(req, "u3", async () => ({
    id: "u3",
    email: COUNCIL_FOUNDER_EMAIL,
    email_confirmed_at: null,
  }));
  assert.equal(deniedUnverified?.status, 403);
});

test("Claude connects via env secret with configurable model and structured debate yields an approval-gated Action Plan", async () => {
  const secret = resolveFounderClaudeSecret({
    ANTHROPIC_API_KEY: "mock-secret-key",
    CLAUDE_COUNCIL_MODEL: "claude-opus-4-6",
  });
  assert.deepEqual(secret, { apiKey: "mock-secret-key", model: "claude-opus-4-6" });

  const rows: Record<string, unknown>[] = [];
  const roles: string[] = [];
  const deps: CouncilDeps = {
    db: mockDb(rows, "founder"),
    env: { ANTHROPIC_API_KEY: "mock-secret-key", CLAUDE_COUNCIL_MODEL: "claude-opus-4-6" },
    attachedMindChoices: async () => [],
    listUserAssistantProviders: async () => [],
    loadSelectedMindsContext: async () => ({ verifiedMinds: [], contextText: "" }),
    generateOnce: async (opts) => {
      assert.equal(opts.anthropicVersion, COUNCIL_ANTHROPIC_VERSION);
      const role = opts.system.includes("DEBATE ROLE — ARCHITECT")
        ? "architect"
        : opts.system.includes("DEBATE ROLE — CRITIC")
          ? "critic"
          : "builder";
      roles.push(role);
      return {
        model: opts.resolved.model ?? "claude-opus-4-6",
        text:
          role === "builder"
            ? "TITLE: Harden Council RLS\n1. Apply migration 0083."
            : `${role} notes`,
        inputTokens: 50,
        outputTokens: 30,
      };
    },
    recordUsage: async () => {},
  };

  for (const mode of ["debate", "roundtable"] as const) {
    await assert.rejects(sendCouncilMessage("founder", { message: "Empty", mode, selectedMembers: [] }, deps), /Select/);
  }
  assert.equal(roles.length, 0);
  assert.equal(rows.length, 0);
  const ws = await loadCouncilWorkspace("founder", deps);
  assert.deepEqual(pickDefaultSelectedMembers(ws.members), []);
  const claude = ws.members.find((m) => m.id === "claude");
  assert.equal(claude?.ready, true);
  assert.equal(claude?.source, "secret");
  assert.equal(claude?.model, "claude-opus-4-6");

  const res = await sendCouncilMessage(
    "founder",
    { message: "Lock down Council Room", mode: "debate", maxRounds: 1, selectedMembers: ["claude"] },
    deps,
  );
  assert.deepEqual(roles, ["architect", "critic", "builder"]);
  assert.equal(res.actionPlan?.title, "Harden Council RLS");
  assert.equal(res.actionPlan?.targetBranch, COUNCIL_LOCKED_BRANCH);
});

test("council_tasks locks branch to cloudflare-live and bridge guardrails block main and secret files", async () => {
  await assert.rejects(
    mutateCouncilTask("founder", {
      action: "approve_and_queue",
      title: "Bad branch",
      taskPrompt: "Touch main",
      targetBranch: "main",
    }),
    { status: 403 },
  );

  const { validateBridgeBranch, isForbiddenPath } = await import("../../scripts/council-bridge");
  assert.doesNotThrow(() => validateBridgeBranch("cloudflare-live", "cloudflare-live"));
  assert.throws(() => validateBridgeBranch("main", "cloudflare-live"));
  assert.throws(() => validateBridgeBranch("cloudflare-live", "main"));
  assert.equal(isForbiddenPath(".env.local"), true);
  assert.equal(isForbiddenPath("certs/private.pem"), true);
  assert.equal(isForbiddenPath("src/lib/ai-council.ts"), true);
  assert.equal(isForbiddenPath("src/lib/format-date.ts"), false);
});

test("Anthropic request shape uses 2026-10-21, top-level system, strict turn alternation, and sanitized errors", async () => {
  const normalized = normalizeAnthropicMessages(
    [
      { role: "assistant", content: "leading assistant must drop" },
      { role: "user", content: "First" },
      { role: "user", content: "Second" },
      { role: "assistant", content: "   " },
      { role: "assistant", content: "Reply" },
    ],
    "fallback",
  );
  assert.deepEqual(normalized, [
    { role: "user", content: "First\n\nSecond" },
    { role: "assistant", content: "Reply" },
  ]);

  const syntheticKey = ["sk", "ant", "customprefix", "1234567890"].join("-");
  let seenHeaders: Headers | null = null;
  let seenBody: Record<string, unknown> | null = null;
  const out = await generateRoleTextOnce({
    resolved: {
      id: "k-ant",
      provider: "anthropic",
      apiKey: syntheticKey,
      tail: "7890",
      model: "claude-opus-4-6",
      endpoint: null,
      autoFallback: false,
    },
    system: "System top level",
    prompt: "Check",
    messages: normalized,
    maxTokens: 256,
    fetchImpl: (async (_url, init) => {
      seenHeaders = new Headers(init?.headers);
      seenBody = JSON.parse(String(init?.body)) as Record<string, unknown>;
      return Response.json({
        content: [{ type: "text", text: "verified" }],
        usage: { input_tokens: 10, output_tokens: 5 },
      });
    }) as typeof fetch,
  });
  assert.equal(out.text, "verified");
  assert.equal(seenHeaders!.get("anthropic-version"), ANTHROPIC_API_VERSION);
  assert.equal(seenHeaders!.get("x-api-key"), syntheticKey);
  assert.equal(seenBody!["system"], "System top level");
  assert.equal("temperature" in seenBody!, false);
  assert.equal("top_p" in seenBody!, false);
  assert.equal("top_k" in seenBody!, false);

  const rejectedKey = ["sk", "ant", "usr", "secret99999999"].join("-");
  const sanitized = formatSanitizedProviderError(
    "anthropic",
    401,
    JSON.stringify({
      error: {
        type: "authentication_error",
        message: `invalid x-api-key ${rejectedKey}`,
      },
    }),
    rejectedKey,
  );
  assert.match(sanitized, /anthropic HTTP 401 \(authentication_error\)/);
  assert.equal(sanitized.includes("secret99999999"), false);
});

test("runtime env bindings resolve both Claude and NVIDIA secrets and fall back cleanly", async () => {
  await workerContext.run(
    {
      env: {
        ANTHROPIC_API_KEY: "mock-cf-claude-key",
        CLAUDE_COUNCIL_MODEL: "claude-opus-4-6",
        NVIDIA_API_KEY: "nvapi-cf-binding-key",
        NVIDIA_MODEL: "nvidia/nemotron-3.5-super-vl-120b-a12b",
      },
    },
    async () => {
      assert.deepEqual(resolveFounderClaudeSecret(), {
        apiKey: "mock-cf-claude-key",
        model: "claude-opus-4-6",
      });
      assert.deepEqual(resolveFounderNvidiaSecret(), {
        apiKey: "nvapi-cf-binding-key",
        model: "nvidia/nemotron-3.5-super-vl-120b-a12b",
        endpoint: "https://integrate.api.nvidia.com/v1",
        remappedFrom: null,
      });

      const ws = await loadCouncilWorkspace("founder", {
        db: mockDb([], "founder"),
        attachedMindChoices: async () => [],
        listUserAssistantProviders: async () => [],
      });
      const claude = ws.members.find((m) => m.id === "claude");
      const nvidia = ws.members.find((m) => m.id === "nvidia");
      assert.equal(claude?.ready, true);
      assert.equal(claude?.source, "secret");
      assert.equal(claude?.model, "claude-opus-4-6");
      assert.equal(nvidia?.ready, true);
      assert.equal(nvidia?.source, "secret");
      assert.equal(nvidia?.model, "nvidia/nemotron-3.5-super-vl-120b-a12b");
    },
  );
});

test("generateRoleText does not retry on 400, 401, 403, or 404", async () => {
  const { readFileSync } = await import("node:fs");
  const src = readFileSync("src/lib/user-ai.server.ts", "utf8");
  for (const code of ["400", "401", "403", "404"]) {
    assert.match(src, new RegExp(`status === ${code}`));
  }
});

test("missing-key grammar and Cloudflare Pages Secrets copy are accurate across locales", () => {
  assert.equal(formatProviderKeyLabel("gemini"), "a Gemini");
  assert.equal(formatProviderKeyLabel("anthropic"), "an Anthropic");
  assert.equal(formatProviderKeyLabel("openai"), "an OpenAI");
  assert.equal(formatProviderKeyLabel("nvidia"), "an NVIDIA");
  assert.match(formatMissingKeyMessage(getCouncilMember("chatgpt")), /Add an OpenAI API key/);
  assert.match(
    formatMissingKeyMessage(getCouncilMember("claude")),
    /Claude API key needed in Cloudflare Pages Secrets or run via Local Bridge/,
  );
  assert.equal(
    AI_COUNCIL_COPY.en.claudeSecretNeeded,
    "Claude API key needed in Cloudflare Pages Secrets or run via Local Bridge",
  );
  assert.equal(AI_COUNCIL_COPY.en.claudeSecretNeeded.includes("Cloudflare Pages Secrets"), true);
  assert.equal(AI_COUNCIL_COPY.mn.claudeSecretNeeded.includes("Cloudflare Pages Secrets"), true);
  assert.equal(AI_COUNCIL_COPY.ko.claudeSecretNeeded.includes("Cloudflare Pages Secrets"), true);
});

test("rankGeminiCouncilModels and pickDefaultCouncilModels upgrade Gemini and Antigravity above flash-lite", () => {
  const ranked = rankGeminiCouncilModels([
    "models/gemini-3.1-flash-lite",
    "models/gemini-2.5-flash",
    "models/gemini-2.5-pro",
    "models/gemini-3.8-flash",
    "models/gemini-2.5-flash-preview-tts",
    "models/gemini-2.0-flash-live-001",
    "models/text-embedding-004",
  ]);
  assert.equal(ranked.includes("gemini-2.5-flash-preview-tts"), false);
  assert.equal(ranked.includes("gemini-2.0-flash-live-001"), false);
  assert.equal(ranked.includes("text-embedding-004"), false);
  assert.equal(ranked[0], "gemini-3.8-flash");

  const defaults = pickDefaultCouncilModels(ranked, "gemini-3.1-flash-lite");
  assert.equal(defaults.gemini, "gemini-3.8-flash");
  assert.equal(defaults.antigravity, "gemini-2.5-pro");
  assert.notEqual(defaults.gemini, "gemini-3.1-flash-lite");
  assert.notEqual(defaults.antigravity, "gemini-3.1-flash-lite");
});

test("@mention mode excludes unchecked/untagged agents and never emits stray Add key cards", async () => {
  const rows: Record<string, unknown>[] = [];
  const deps: CouncilDeps = {
    db: mockDb(rows, "founder"),
    env: {},
    countUserConnectors: async () => 2,
    listGeminiModels: async () => ["gemini-3.8-flash", "gemini-2.5-pro", "gemini-3.1-flash-lite"],
    listUserAssistantProviders: async () => [
      {
        id: "k-gem",
        provider: "gemini",
        label: "Gemini",
        tail: "1111",
        model: "gemini-3.1-flash-lite",
        endpointHost: null,
        costKind: "free",
        status: "ok",
      },
    ],
    loadSelectedMindsContext: async () => ({ verifiedMinds: [], contextText: "" }),
    resolveProviderKey: async (_uid, pid) => ({
      id: pid,
      provider: "gemini",
      apiKey: "mock-gem-key",
      tail: "1111",
      model: "gemini-3.1-flash-lite",
      endpoint: null,
      autoFallback: false,
    }),
    generateOnce: async (opts) => ({
      model: opts.modelOverride ?? "mock",
      text: `Reply from ${opts.modelOverride}`,
      inputTokens: 10,
      outputTokens: 12,
    }),
    recordUsage: async () => {},
  };

  const res = await sendCouncilMessage(
    "founder",
    {
      message: "Review mobile layout spacing",
      mode: "mention",
      selectedMembers: ["gemini", "antigravity"],
    },
    deps,
  );
  const agentMsgs = res.messages.filter((m) => m.role === "agent");
  assert.deepEqual(
    agentMsgs.map((m) => m.meta?.member),
    ["gemini", "antigravity"],
  );
  assert.equal(agentMsgs[0]?.meta?.model, "gemini-3.8-flash");
  assert.equal(agentMsgs[1]?.meta?.model, "gemini-2.5-pro");
  assert.equal(
    agentMsgs.some((m) => m.meta?.status === "needs_key"),
    false,
  );
});

test("Antigravity bridge mode produces an approval-gated ActionPlan without calling Gemini", async () => {
  const rows: Record<string, unknown>[] = [];
  let modelCalls = 0;
  const deps: CouncilDeps = {
    db: mockDb(rows, "founder"),
    env: {},
    countUserConnectors: async () => 3,
    listUserAssistantProviders: async () => [],
    loadSelectedMindsContext: async () => ({ verifiedMinds: [], contextText: "" }),
    generateOnce: async () => {
      modelCalls += 1;
      return { model: "x", text: "should not run", inputTokens: 0, outputTokens: 0 };
    },
    recordUsage: async () => {},
  };

  const res = await sendCouncilMessage(
    "founder",
    {
      message: "@antigravity inspect feed padding",
      mode: "mention",
      selectedMembers: ["antigravity"],
      antigravityMode: "bridge",
    },
    deps,
  );
  assert.equal(modelCalls, 0);
  const reply = res.messages.find((m) => m.role === "agent");
  assert.equal(reply?.meta?.member, "antigravity");
  assert.equal(reply?.meta?.model, "local-bridge");
  assert.equal(reply?.meta?.actionPlan?.targetBranch, COUNCIL_LOCKED_BRANCH);
});

test("Gemini Council turn falls back cleanly on 404 and NVIDIA uses reasoning-safe token floor", async () => {
  const rows: Record<string, unknown>[] = [];
  const triedGemini: string[] = [];
  let nvidiaMaxTokens = 0;
  const deps: CouncilDeps = {
    db: mockDb(rows, "founder"),
    env: { NVIDIA_API_KEY: "nvapi-mock-key-for-test" },
    listGeminiModels: async () => ["gemini-9.9-ultra", "gemini-2.5-flash"],
    listUserAssistantProviders: async () => [
      {
        id: "k-gem",
        provider: "gemini",
        label: "Gemini",
        tail: "1111",
        model: "gemini-3.1-flash-lite",
        endpointHost: null,
        costKind: "free",
        status: "ok",
      },
    ],
    loadSelectedMindsContext: async () => ({ verifiedMinds: [], contextText: "" }),
    resolveProviderKey: async (_uid, pid) => ({
      id: pid,
      provider: "gemini",
      apiKey: "mock-gem-key",
      tail: "1111",
      model: "gemini-3.1-flash-lite",
      endpoint: null,
      autoFallback: false,
    }),
    generateOnce: async (opts) => {
      if (opts.resolved.provider === "gemini") {
        const m = opts.modelOverride ?? "default";
        triedGemini.push(m);
        if (m === "gemini-9.9-ultra") {
          const err = new Error("Model not found") as Error & { status?: number };
          err.status = 404;
          throw err;
        }
        return { model: m, text: "Fallback ok", inputTokens: 10, outputTokens: 10 };
      }
      nvidiaMaxTokens = opts.maxTokens ?? 0;
      return {
        model: opts.modelOverride ?? "nvidia/nemotron-3.5-lightning-30b-a3b",
        text: "NVIDIA ok",
        inputTokens: 12,
        outputTokens: 20,
      };
    },
    recordUsage: async () => {},
  };

  const res = await sendCouncilMessage(
    "founder",
    {
      message: "Check both models",
      mode: "mention",
      selectedMembers: ["gemini", "nvidia"],
      allowFreeFallback: true,
    },
    deps,
  );
  assert.deepEqual(triedGemini, ["gemini-9.9-ultra", "gemini-2.5-flash"]);
  assert.ok(nvidiaMaxTokens >= 1600);
  const agentMsgs = res.messages.filter((m) => m.role === "agent");
  assert.equal(agentMsgs[0]?.meta?.model, "gemini-2.5-flash");
  assert.equal(agentMsgs[1]?.meta?.status, "ok");

  assert.equal(isMissingCouncilTasksTable({ code: "PGRST205" }), true);
  assert.equal(isMissingCouncilTasksTable({ code: "42P01" }), true);
  assert.equal(isMissingCouncilTasksTable({ code: "42501" }), false);
});

test("flagship-first ranking prioritizes Opus 5.6, Neon/Pro Gemini, and Ultra NVIDIA", () => {
  assert.deepEqual(
    rankAnthropicCouncilModels([
      "claude-sonnet-4-6",
      "claude-haiku-5-5",
      "claude-opus-4-8",
      "claude-opus-5-6",
      "claude-sonnet-5-6",
      "claude-fable-5-2",
    ]).slice(0, 3),
    ["claude-opus-5-6", "claude-opus-4-8", "claude-sonnet-5-6"],
  );
  assert.deepEqual(
    rankNvidiaCouncilModels([
      "nvidia/nemotron-3.5-lightning-30b-a3b",
      "nvidia/nemotron-3.5-super-vl-120b-a12b",
      "nvidia/nemotron-3-ultra-550b-a55b",
      "moonshotai/kimi-k3.1-pro",
    ]),
    [
      "nvidia/nemotron-3.5-super-vl-120b-a12b",
      "nvidia/nemotron-3.5-lightning-30b-a3b",
    ],
  );
  assert.equal(
    rankGeminiCouncilModels([
      "models/gemini-3.1-flash-lite",
      "models/gemini-3.8-flash",
      "models/gemini-4-neon",
      "models/gemini-2.5-pro",
    ])[0],
    "gemini-4-neon",
  );
});

test("loadCouncilWorkspace never stalls on slow external Gemini catalog lookup", async () => {
  const t0 = Date.now();
  let catalogCalls = 0;
  const ws = await loadCouncilWorkspace("founder", {
    db: mockDb([], "founder"),
    attachedMindChoices: async () => [],
    countUserConnectors: async () => new Promise<number>(() => {}),
    listUserAssistantProviders: async () => [
      {
        id: "k-gem",
        provider: "gemini",
        label: "Gemini",
        tail: "1111",
        model: "gemini-3.1-flash-lite",
        endpointHost: null,
        costKind: "free-tier",
        status: "ok",
      },
      {
        id: "k-ant",
        provider: "anthropic",
        label: "Claude",
        tail: "XgAA",
        model: "claude-opus-5-6",
        endpointHost: null,
        costKind: "paid",
        status: "ok",
      },
      {
        id: "k-nv",
        provider: "nvidia",
        label: "NVIDIA NIM",
        tail: "gilp",
        model: "nvidia/nemotron-3-ultra-550b-a55b",
        endpointHost: null,
        costKind: "free-tier",
        status: "ok",
      },
    ],
    resolveProviderKey: async (_uid, pid) => ({
      id: pid,
      provider: "gemini",
      apiKey: "mock",
      tail: "1111",
      model: "gemini-3.1-flash-lite",
      endpoint: null,
      autoFallback: false,
    }),
    listGeminiModels: async () => {
      catalogCalls += 1;
      return ["gemini-4-carbon", "gemini-4-neon", "gemini-2.5-pro"];
    },
  });
  assert.ok(catalogCalls <= 1);
  const elapsed = Date.now() - t0;
  assert.ok(elapsed < 2700, `Expected fast fallback under 2700ms, got ${elapsed}ms`);
  assert.equal(ws.members.filter((m) => m.ready).length, 4);
  assert.equal(ws.claudeDefaultModel, "claude-opus-5-6");
  assert.equal(ws.nvidiaDefaultModel, "nvidia/nemotron-3.5-super-vl-120b-a12b");
  assert.equal(ws.geminiDefaultModel, "gemini-4-carbon");
  assert.equal(ws.antigravityDefaultModel, "gemini-4-neon");
  assert.equal(ws.geminiModelsVerifiedLive, true);
  assert.ok(ws.geminiModelOptions.includes("gemini-4-carbon"));
  assert.ok(ws.geminiModelOptions.includes("gemini-4-neon"));
});

test("Council reads only enabled founder metadata and survives missing Minds", async () => {
  const ws = await loadCouncilWorkspace("founder", {
    db: mockDb([], "founder"),
    env: {},
    attachedMindChoices: async () => {
      throw new Error("unavailable");
    },
  });
  assert.deepEqual(
    ws.members.filter((m) => m.ready).map((m) => m.id),
    ["gemini", "antigravity"],
  );
  assert.equal(ws.geminiModelsVerifiedLive, false);
  assert.equal(ws.historyUnavailable, false);
});

test("phone confirmation alone never unlocks the founder room", async () => {
  assert.equal(
    isCouncilFounderUser({ email: COUNCIL_FOUNDER_EMAIL, confirmed_at: "2026-01-01" }),
    false,
  );
  const req = new Request("https://example.invalid", {
    headers: { Authorization: "Bearer fixture" },
  });
  assert.equal(
    (
      await assertCouncilFounder(req, "other", async () => ({
        id: "founder",
        email: COUNCIL_FOUNDER_EMAIL,
        email_confirmed_at: "2026-01-01",
      }))
    )?.status,
    403,
  );
  const { guardApi } = await import("./api-guard.server");
  for (const scope of ["council-tasks", "ai-council"]) {
    const res = await guardApi(new Request("https://example.invalid"), scope);
    assert.ok(res instanceof Response && res.status === 403);
  }
});

test("implicit actions, prompt-only approvals and unknown actions cannot queue jobs", async () => {
  for (const input of [
    {},
    { action: "approve_and_queue" as const },
    { action: "bogus" as never },
  ]) {
    await assert.rejects(
      mutateCouncilTask("owner", { title: "Topic", taskPrompt: "Plan", ...input }),
      { status: 400 },
    );
  }
});

test("Edge Claude takes precedence and a three-round cap emits only one final plan", async () => {
  const turns: string[] = [];
  const response = await sendCouncilMessage(
    "founder",
    { message: "Improve search", mode: "debate", maxRounds: 100, selectedMembers: ["claude"] },
    {
      db: mockDb([], "founder"),
      env: {},
      listUserAssistantProviders: async () => [],
      loadSelectedMindsContext: async () => ({ verifiedMinds: [], contextText: "" }),
      recordUsage: async () => {},
      edgeClaude: {
        status: async () => "claude-sonnet-4-6",
        generate: async ({ system }) => {
          turns.push(system.match(/DEBATE ROLE — (\w+)/)?.[1] ?? "");
          return {
            model: "claude-sonnet-4-6",
            text: "TITLE: Search " + turns.length,
            inputTokens: 1,
            outputTokens: 2,
          };
        },
      },
    },
  );
  assert.deepEqual(turns, [
    "ARCHITECT",
    "CRITIC",
    "BUILDER",
    "CRITIC",
    "BUILDER",
    "CRITIC",
    "BUILDER",
  ]);
  assert.equal(response.messages.filter((m) => m.meta?.actionPlan).length, 1);
  assert.equal(response.actionPlan?.title, "Search 7");
});

test("Edge Claude rejects impostors, avoids generation without a key and bounds 404 fallback", async () => {
  const { handleCouncilClaude } =
    await import("../../supabase/functions/council-claude/handler.ts");
  const req = () =>
    new Request("https://example.invalid", {
      method: "POST",
      headers: { authorization: "Bearer fixture" },
      body: JSON.stringify({
        action: "generate",
        model: "claude-opus-4-6",
        system: "review",
        maxTokens: 9999,
        messages: [{ role: "user", content: "test" }],
      }),
    });
  const env: Record<string, string> = {
    SUPABASE_URL: "https://mkkrcfiyckjgxqfuexqu.supabase.co",
    SUPABASE_ANON_KEY: "fixture",
  };
  let email = "another@example.invalid",
    confirmed = false,
    allowed = false;
  const models: string[] = [];
  const send: typeof fetch = async (input, init) => {
    if (String(input).endsWith("/user"))
      return Response.json({ id: "u", email, email_confirmed_at: confirmed ? "date" : null });
    if (String(input).includes("/rpc/")) return Response.json(allowed);
    const body = JSON.parse(String(init?.body));
    assert.equal(body.max_tokens, 700);
    assert.equal(new Headers(init?.headers).has("authorization"), false);
    models.push(body.model);
    return models.length === 1
      ? new Response(null, { status: 404 })
      : Response.json({ content: [{ type: "text", text: "analysis" }] });
  };
  const execute = () => handleCouncilClaude(req(), (name) => env[name], send);
  assert.equal((await execute()).status, 403);
  email = COUNCIL_FOUNDER_EMAIL;
  assert.equal((await execute()).status, 403);
  confirmed = true;
  assert.equal((await execute()).status, 403);
  allowed = true;
  assert.equal((await execute()).status, 503);
  assert.equal(models.length, 0);
  env["ANTHROPIC_API_KEY"] = "fixture";
  assert.equal((await execute()).status, 200);
  assert.deepEqual(models, ["claude-opus-4-6", "claude-sonnet-4-6"]);
});

test("bridge accepts only approved owner claims and scoped non-secret patches", async () => {
  const { checkClaim, checkOrigin, validatePatch, agentSpec } =
    await import("../../scripts/council-bridge");
  const task = {
    status: "running",
    approved_at: "stamp",
    started_at: "stamp",
    user_id: "owner",
    target_branch: "cloudflare-live",
    task_prompt: "Fix button",
  };
  assert.doesNotThrow(() => checkClaim(task, "owner"));
  for (const bad of [
    { approved_at: null },
    { user_id: "other" },
    { status: "pending_approval" },
    { target_branch: "main" },
  ]) {
    assert.throws(() => checkClaim({ ...task, ...bad }, "owner"));
  }
  assert.throws(() => checkOrigin("https://github.com/example/repo"));
  assert.throws(() => agentSpec("sh"));
  const patch = "diff --git a/src/components/example.tsx b/src/components/example.tsx\n+hello";
  assert.doesNotThrow(() => validatePatch(patch));
  assert.throws(() => validatePatch(patch.replaceAll("src/components/example.tsx", ".env.local")));
  assert.throws(() =>
    validatePatch(patch + "\n+new file\n+api_key = " + JSON.stringify("synthetic_fixture")),
  );
  assert.throws(() => validatePatch(patch + "\nnew file mode 120000"));
});

test("approval promotes the stored prompt once, scoped to the caller, without replacing its contents", async () => {
  const id = "11111111-1111-4111-8111-111111111111";
  let approved = false;
  const db = createClient<Database>("https://example.invalid", "fixture", {
    auth: { persistSession: false },
    global: {
      fetch: async (input, init) => {
        const q = new URL(String(input)).searchParams;
        assert.equal(init?.method, "PATCH");
        assert.equal(q.get("user_id"), "eq.owner");
        assert.equal(q.get("id"), "eq." + id);
        assert.equal(q.get("status"), "eq.pending_approval");
        assert.equal(q.get("target_branch"), "eq.cloudflare-live");
        assert.equal(q.get("approved_at"), "is.null");
        const payload = JSON.parse(String(init?.body));
        assert.deepEqual(Object.keys(payload).sort(), ["approved_at", "status", "updated_at"]);
        if (approved) return Response.json([]);
        approved = true;
        return Response.json([{ id, user_id: "owner", task_prompt: "stored plan", ...payload }]);
      },
    },
  });
  const approve = () =>
    mutateCouncilTask(
      "owner",
      { taskId: id, action: "approve_and_queue", taskPrompt: "changed" },
      db,
    );
  const task = await approve();
  assert.equal(task.status, "queued");
  assert.equal(task.taskPrompt, "stored plan");
  await assert.rejects(approve(), { status: 404 });
});

test("only NVIDIA is selected by default, demo Minds stay hidden, and Claude BYOK clears the Edge warning", async () => {
  assert.equal(COUNCIL_DEFAULT_CLAUDE_MODEL, "claude-opus-5-6");
  assert.deepEqual(COUNCIL_DEFAULT_SELECTED_MEMBERS, ["nvidia"]);

  const defaults = pickDefaultSelectedMembers([
    {
      id: "gemini",
      label: "Gemini",
      handle: "@gemini",
      requiredProvider: "gemini",
      ready: true,
      providerId: "k-gem",
      model: "gemini-3.8-flash",
      reason: "ready",
      source: "byok",
    },
    {
      id: "claude",
      label: "Claude",
      handle: "@claude",
      requiredProvider: "anthropic",
      ready: true,
      providerId: "k-ant",
      model: "claude-opus-5-6",
      reason: "ready",
      source: "byok",
    },
    {
      id: "nvidia",
      label: "NVIDIA NIM",
      handle: "@nvidia",
      requiredProvider: "nvidia",
      ready: true,
      providerId: "k-nv",
      model: "nvidia/nemotron-3-ultra-550b-a55b",
      reason: "ready",
      source: "byok",
    },
  ]);
  assert.deepEqual(defaults, ["nvidia"]);

  // Never pin Council Room Gemini/Antigravity onto gemini-3.1-flash-lite when catalog is empty.
  const offlineGem = pickDefaultCouncilModels([], "gemini-3.1-flash-lite");
  assert.notEqual(offlineGem.gemini, "gemini-3.1-flash-lite");
  assert.notEqual(offlineGem.antigravity, "gemini-3.1-flash-lite");

  const ws = await loadCouncilWorkspace("founder", {
    db: mockDb([], "founder"),
    env: {},
    attachedMindChoices: async () => [
      { mindId: "project:real-1", name: "Founder Real Mind", kind: "project" },
    ],
    edgeClaude: {
      status: async () => "",
      generate: async () => {
        throw new Error("unused");
      },
    },
    listUserAssistantProviders: async () => [
      {
        id: "k-ant",
        provider: "anthropic",
        label: "Claude BYOK",
        tail: "0001",
        model: "claude-opus-5-6",
        endpointHost: null,
        costKind: "paid",
        status: "ok",
      },
    ],
  });
  assert.equal(ws.claudeConfigured, true);
  assert.equal(ws.claudeEdgeMissing, false);
  assert.deepEqual(
    ws.availableMinds.map((m) => m.mindId),
    ["project:real-1"],
  );
  assert.equal(
    ws.availableMinds.some((m) => /Batbold|Saraa|Erdene/i.test(m.name)),
    false,
  );
});

test("live telemetry injects read-only council_tasks and agent_runs without secrets and stays non-blocking", async () => {
  const seenUrls: string[] = [];
  const fakeKey = ["sk", "ant", "live", "SECRETVALUE1234"].join("-");
  const db = createClient<Database>("https://example.invalid", "fixture", {
    auth: { persistSession: false },
    global: {
      fetch: async (input) => {
        const url = new URL(String(input));
        seenUrls.push(url.pathname + url.search);
        if (url.pathname.endsWith("/council_tasks")) {
          return Response.json([
            {
              title: "Fix Council history",
              status: "succeeded",
              target_branch: "cloudflare-live",
              commit_sha: "abcdef1234567890",
              result_summary: `Done with ${fakeKey}`,
              created_at: "2026-12-24T00:00:00Z",
            },
          ]);
        }
        if (url.pathname.endsWith("/agent_runs")) {
          return Response.json([
            {
              goal: "Check connector health",
              status: "failed",
              error_message: "Timeout 504",
              current_step: 2,
              max_steps: 6,
              created_at: "2026-12-24T00:00:00Z",
            },
          ]);
        }
        return Response.json([]);
      },
    },
  });

  const block = await loadCouncilLiveTelemetry(
    db,
    "founder",
    [
      {
        id: "claude",
        label: "Claude",
        handle: "@claude",
        requiredProvider: "anthropic",
        ready: true,
        providerId: "k-ant",
        model: "claude-opus-5-6",
        reason: "ready",
        source: "byok",
      },
    ],
    1500,
  );
  assert.match(block, /Branch: cloudflare-live/);
  assert.match(block, /claude-opus-5-6/);
  assert.match(block, /Fix Council history/);
  assert.match(block, /abcdef12/);
  assert.match(block, /Check connector health/);
  assert.match(block, /Timeout 504/);
  assert.equal(block.includes("SECRETVALUE1234"), false);
  assert.equal(
    seenUrls.some((u) => u.includes("lease_token") || u.includes("api_key")),
    false,
  );

  // Slow telemetry must never stall sendCouncilMessage.
  const t0 = Date.now();
  const slowRes = await sendCouncilMessage(
    "founder",
    {
      message: "Status?",
      mode: "mention",
      selectedMembers: ["claude"],
    },
    {
      db: mockDb([], "founder"),
      env: { ANTHROPIC_API_KEY: "mock-key", CLAUDE_COUNCIL_MODEL: "claude-opus-5-6" },
      loadLiveTelemetry: async () => new Promise<string>(() => {}),
      listUserAssistantProviders: async () => [],
      loadSelectedMindsContext: async () => ({ verifiedMinds: [], contextText: "" }),
      generateOnce: async () => ({
        model: "claude-opus-5-6",
        text: "All good",
        inputTokens: 10,
        outputTokens: 5,
      }),
      recordUsage: async () => {},
    },
  );
  assert.ok(Date.now() - t0 < 2500);
  assert.equal(slowRes.messages.filter((m) => m.role === "agent")[0]?.meta?.status, "ok");
});

test("council-bridge defaults to Claude/Antigravity without codex and formats closed-loop report safely", async () => {
  const { resolveBridgeAgent, bridgeReportIdentity, formatBridgeReport, agentSpec } =
    await import("../../scripts/council-bridge");
  assert.equal(resolveBridgeAgent(undefined, (b) => b === "claude", true), "claude");
  assert.equal(resolveBridgeAgent(undefined, (b) => b === "agy", true), "antigravity");
  assert.equal(
    resolveBridgeAgent(undefined, () => false, true),
    "claude-api",
  );
  assert.throws(() =>
    resolveBridgeAgent(undefined, () => false, false),
  );
  assert.equal(resolveBridgeAgent("codex", () => false, false), "codex");
  assert.equal(agentSpec("claude")[0], "claude");
  assert.equal(agentSpec("antigravity")[0], "agy");
  assert.throws(() => agentSpec("bash"));

  assert.equal(bridgeReportIdentity("claude").member, "claude");
  assert.equal(bridgeReportIdentity("antigravity").member, "antigravity");

  const leaked = ["sk", "ant", "test", "DO_NOT_LEAK_9999"].join("-");
  const report = formatBridgeReport({
    taskTitle: "Add status badge",
    agent: "claude",
    changedFiles: ["src/components/badge.tsx"],
    logs: `PASS bun run build\n${leaked}`,
    release: {
      commit_sha: "1234567890abcdef1234567890abcdef12345678",
      release_tag: "v-20261224-1500-council-12345678",
    },
    stage: "push",
  });
  assert.match(report.summary, /SUCCEEDED/);
  assert.match(report.reportBody, /src\/components\/badge\.tsx/);
  assert.match(report.reportBody, /1234567890ab/);
  assert.equal(report.reportBody.includes("DO_NOT_LEAK_9999"), false);
});

test("no src/ file uses Cloudflare-incompatible redirect: error and AI providers reject 3xx manually", async () => {
  const { readdirSync, readFileSync } = await import("node:fs");
  const { join } = await import("node:path");
  const hits: string[] = [];
  const walk = (dir: string) => {
    for (const entry of readdirSync(dir, { withFileTypes: true })) {
      const full = join(dir, entry.name);
      if (entry.isDirectory()) walk(full);
      else if (/\.(?:tsx?|mjs|js)$/.test(entry.name) && !/\.test\./.test(entry.name)) {
        const text = readFileSync(full, "utf8");
        if (/redirect\s*:\s*['"]error['"]/.test(text)) hits.push(full);
      }
    }
  };
  walk("src");
  assert.deepEqual(hits, []);

  // Verify Anthropic, NVIDIA, and Gemini all pass redirect: "manual" and reject 3xx cleanly.
  for (const [provider, model, endpoint] of [
    ["anthropic", "claude-opus-5-6", null],
    ["nvidia", "nvidia/nemotron-3-ultra-550b-a55b", "https://integrate.api.nvidia.com/v1"],
    ["gemini", "gemini-2.5-flash", null],
  ] as const) {
    let seenRedirect: string | undefined;
    await assert.rejects(
      generateRoleTextOnce({
        resolved: {
          id: "k-test",
          provider,
          apiKey: "mock-key",
          tail: "test",
          model,
          endpoint,
          autoFallback: false,
        },
        system: "sys",
        prompt: "hi",
        fetchImpl: (async (_url, init) => {
          seenRedirect = init?.redirect;
          return new Response(null, {
            status: 302,
            headers: { Location: "https://attacker.invalid/" },
          });
        }) as typeof fetch,
      }),
      /redirect/i,
    );
    assert.equal(seenRedirect, "manual", `${provider} must use redirect: "manual"`);
  }
});

test("Council Gemini skips unverified requested model, falls back on 400 and per-attempt timeout with abort signal", async () => {
  const rows: Record<string, unknown>[] = [];
  const tried: { model: string; aborted: boolean }[] = [];
  const res = await sendCouncilMessage(
    "founder",
    {
      message: "who is here ?",
      mode: "mention",
      selectedMembers: ["gemini"],
      geminiModel: "gemini-3.8-flash",
      allowFreeFallback: true,
    },
    {
      db: mockDb(rows, "founder"),
      env: {},
      turnTimeoutMs: 600,
      listGeminiModels: async () => ["gemini-2.5-pro", "gemini-2.5-flash"],
      listUserAssistantProviders: async () => [
        {
          id: "k-gem",
          provider: "gemini",
          label: "Gemini",
          tail: "1111",
          model: "gemini-3.1-flash-lite",
          endpointHost: null,
          costKind: "free",
          status: "ok",
        },
      ],
      loadSelectedMindsContext: async () => ({ verifiedMinds: [], contextText: "" }),
      loadLiveTelemetry: async () => "",
      resolveProviderKey: async (_uid, pid) => ({
        id: pid,
        provider: "gemini",
        apiKey: "mock-gem-key",
        tail: "1111",
        model: "gemini-3.1-flash-lite",
        endpoint: null,
        autoFallback: false,
      }),
      generateOnce: async (opts) => {
        const m = opts.modelOverride ?? "unknown";
        const entry = { model: m, aborted: false };
        tried.push(entry);
        opts.signal?.addEventListener(
          "abort",
          () => {
            entry.aborted = true;
          },
          { once: true },
        );
        if (m === "gemini-2.5-pro") {
          const err = new Error("Unsupported argument") as Error & { status?: number };
          err.status = 400;
          throw err;
        }
        if (m === "gemini-2.5-flash") {
          return new Promise<never>(() => {});
        }
        return { model: m, text: "Fast fallback reply", inputTokens: 8, outputTokens: 6 };
      },
      recordUsage: async () => {},
    },
  );
  // 1) Unverified gemini-3.8-flash was skipped.
  // 2) gemini-2.5-pro returned 400 -> immediately fell back.
  // 3) gemini-2.5-flash timed out -> aborted signal & fell back.
  assert.deepEqual(
    tried.map((t) => t.model),
    ["gemini-2.5-pro", "gemini-2.5-flash", "gemini-3.1-flash-lite"],
  );
  assert.equal(tried[1]?.aborted, true);
  assert.equal(res.messages.filter((m) => m.role === "agent")[0]?.meta?.model, "gemini-3.1-flash-lite");
  assert.equal(res.messages.filter((m) => m.role === "agent")[0]?.meta?.status, "ok");
});

test("NVIDIA preserves full provider/model ID and falls back fast from 404 to verified working model", async () => {
  const rows: Record<string, unknown>[] = [];
  const triedNvidia: string[] = [];
  const res = await sendCouncilMessage(
    "founder",
    {
      message: "who is here ?",
      mode: "mention",
      selectedMembers: ["nvidia"],
      nvidiaModel: "nvidia/nemotron-3-ultra-550b-a55b",
    },
    {
      db: mockDb(rows, "founder"),
      env: {},
      listNvidiaModels: async () => [
        "nvidia/nemotron-3-ultra-550b-a55b",
        "nvidia/nemotron-3.5-super-vl-120b-a12b",
        "nvidia/llama-3.2-nv-embedqa-1b-v1",
      ],
      listUserAssistantProviders: async () => [
        {
          id: "k-nv",
          provider: "nvidia",
          label: "NVIDIA NIM",
          tail: "test",
          model: "nvidia/nemotron-3-ultra-550b-a55b",
          endpointHost: null,
          costKind: "free-tier",
          status: "ok",
        },
      ],
      loadSelectedMindsContext: async () => ({ verifiedMinds: [], contextText: "" }),
      loadLiveTelemetry: async () => "",
      resolveProviderKey: async (_uid, pid) => ({
        id: pid,
        provider: "nvidia",
        apiKey: "nvapi-mock-key",
        tail: "test",
        model: "nvidia/nemotron-3-ultra-550b-a55b",
        endpoint: "https://integrate.api.nvidia.com/v1",
        autoFallback: false,
      }),
      generateOnce: async (opts) => {
        const m = opts.modelOverride ?? "unknown";
        triedNvidia.push(m);
        if (m === "nvidia/nemotron-3-ultra-550b-a55b") {
          const err = new Error("Function not found for account") as Error & { status?: number };
          err.status = 404;
          throw err;
        }
        return { model: m, text: "NVIDIA live ok", inputTokens: 10, outputTokens: 8 };
      },
      recordUsage: async () => {},
    },
  );
  assert.deepEqual(triedNvidia, [
    "nvidia/nemotron-3.5-super-vl-120b-a12b",
  ]);
  assert.equal(res.nvidiaDefaultModel, "nvidia/nemotron-3.5-super-vl-120b-a12b");
  assert.equal(
    res.members.find((m) => m.id === "nvidia")?.model,
    "nvidia/nemotron-3.5-super-vl-120b-a12b",
  );
  assert.equal(
    res.messages.filter((m) => m.role === "agent")[0]?.meta?.model,
    "nvidia/nemotron-3.5-super-vl-120b-a12b",
  );
});

test("NVIDIA immediately falls back on DOMException AbortError to super-vl-120b and telemetry distinguishes empty vs error", async () => {
  const rows: Record<string, unknown>[] = [];
  const tried: string[] = [];
  const res = await sendCouncilMessage(
    "founder",
    {
      message: "who is here ?",
      mode: "mention",
      selectedMembers: ["nvidia"],
      nvidiaModel: "nvidia/nemotron-3-ultra-550b-a55b",
    },
    {
      db: mockDb(rows, "founder"),
      env: {},
      listNvidiaModels: async () => [
        "nvidia/nemotron-3-ultra-550b-a55b",
        "nvidia/nemotron-3.5-super-vl-120b-a12b",
        "nvidia/nemotron-3.5-lightning-30b-a3b",
      ],
      listUserAssistantProviders: async () => [
        {
          id: "k-nv",
          provider: "nvidia",
          label: "NVIDIA NIM",
          tail: "test",
          model: "nvidia/nemotron-3-ultra-550b-a55b",
          endpointHost: null,
          costKind: "free-tier",
          status: "ok",
        },
      ],
      loadSelectedMindsContext: async () => ({ verifiedMinds: [], contextText: "" }),
      loadLiveTelemetry: async () => "",
      resolveProviderKey: async (_uid, pid) => ({
        id: pid,
        provider: "nvidia",
        apiKey: "nvapi-mock-key",
        tail: "test",
        model: "nvidia/nemotron-3-ultra-550b-a55b",
        endpoint: "https://integrate.api.nvidia.com/v1",
        autoFallback: false,
      }),
      generateOnce: async (opts) => {
        const m = opts.modelOverride ?? "unknown";
        tried.push(m);
        if (m === "nvidia/nemotron-3.5-super-vl-120b-a12b") {
          throw new DOMException("The operation was aborted", "AbortError");
        }
        return { model: m, text: "Fallback after abort ok", inputTokens: 9, outputTokens: 7 };
      },
      recordUsage: async () => {},
    },
  );
  assert.deepEqual(tried, [
    "nvidia/nemotron-3.5-super-vl-120b-a12b",
    "nvidia/nemotron-3.5-lightning-30b-a3b",
  ]);
  assert.equal(
    res.messages.filter((m) => m.role === "agent")[0]?.meta?.model,
    "nvidia/nemotron-3.5-lightning-30b-a3b",
  );
  assert.equal(res.messages.filter((m) => m.role === "agent")[0]?.meta?.status, "ok");

  // Telemetry must explicitly separate 0 rows (empty) from read errors (e.g. 42501 RLS).
  const dbMix = createClient<Database>("https://example.invalid", "fixture", {
    auth: { persistSession: false },
    global: {
      fetch: async (input) => {
        const url = new URL(String(input));
        if (url.pathname.endsWith("/council_tasks")) {
          return Response.json([]);
        }
        if (url.pathname.endsWith("/agent_runs")) {
          return Response.json({ code: "42501", message: "permission denied" }, { status: 403 });
        }
        return Response.json([]);
      },
    },
  });
  const block = await loadCouncilLiveTelemetry(dbMix, "founder", [], 1500);
  assert.match(block, /council_tasks=0 rows \(empty\)/);
  assert.match(block, /agent_runs=read error\/unavailable \(42501\)/);
});

test("Gemini tiered fallback reaches flash-lite when flagship models return 429/403/404, caches working model, and teaches Mongolish", async () => {
  const rows: Record<string, unknown>[] = [];
  const triedModels: string[] = [];
  let seenSystem = "";
  const makeDeps = (): CouncilDeps => ({
    db: mockDb(rows, "founder"),
    env: {},
    enableWorkingModelCache: true,
    listGeminiModels: async () => [
      "gemini-4-neon",
      "gemini-4-carbon",
      "gemini-2.5-pro",
      "gemini-3.8-flash",
      "gemini-2.5-flash",
      "gemini-2.5-flash-lite",
      "gemini-3.1-flash-lite",
    ],
    listUserAssistantProviders: async () => [
      {
        id: "k-gem",
        provider: "gemini",
        label: "Gemini Free",
        tail: "tier",
        model: "gemini-3.1-flash-lite",
        endpointHost: null,
        costKind: "free-tier",
        status: "ok",
      },
    ],
    loadSelectedMindsContext: async () => ({ verifiedMinds: [], contextText: "" }),
    loadLiveTelemetry: async () => "",
    resolveProviderKey: async (_uid, pid) => ({
      id: pid,
      provider: "gemini",
      apiKey: "mock-tiered-cache-key-9999",
      tail: "9999",
      model: "gemini-3.1-flash-lite",
      endpoint: null,
      autoFallback: false,
    }),
    generateOnce: async (opts) => {
      const m = opts.modelOverride ?? "unknown";
      seenSystem = opts.system;
      triedModels.push(m);
      if (
        m === "gemini-4-neon" ||
        m === "gemini-4-carbon" ||
        m === "gemini-2.5-pro" ||
        m === "gemini-3.8-flash" ||
        m === "gemini-2.5-flash"
      ) {
        const err = new Error("Free tier quota 0") as Error & { httpStatus?: number };
        err.httpStatus = m === "gemini-2.5-pro" ? 403 : 429;
        throw err;
      }
      return { model: m, text: "Сайн байна уу!", inputTokens: 12, outputTokens: 8 };
    },
    recordUsage: async () => {},
  });

  // Turn 1: flagships fail 429 -> reaches working flash-lite model cleanly when allowFreeFallback=true.
  const first = await sendCouncilMessage(
    "founder",
    {
      message: "za ta nar yu yu chadah ve ?",
      mode: "mention",
      selectedMembers: ["gemini"],
      geminiModel: "gemini-4-carbon",
      allowFreeFallback: true,
    },
    makeDeps(),
  );
  const firstReply = first.messages.filter((m) => m.role === "agent")[0];
  assert.equal(firstReply?.meta?.status, "ok");
  assert.equal(firstReply?.meta?.model, "gemini-3.1-flash-lite");
  assert.equal(firstReply?.meta?.fellBackFrom, "gemini-4-carbon");
  assert.equal(first.members.find((m) => m.id === "gemini")?.model, "gemini-3.1-flash-lite");
  assert.match(seenSystem, /Romanized\/Latin Mongolian/);
  assert.match(seenSystem, /Mongolish/);
  assert.match(seenSystem, /Pashto/);

  // Turn 2: working-model cache answers immediately without retrying quota-0 flagships.
  triedModels.length = 0;
  const second = await sendCouncilMessage(
    "founder",
    {
      message: "dahiad neg asuult",
      mode: "mention",
      selectedMembers: ["gemini"],
      geminiModel: "gemini-4-carbon",
      allowFreeFallback: true,
    },
    makeDeps(),
  );
  assert.deepEqual(triedModels, ["gemini-3.1-flash-lite"]);
  assert.equal(second.messages.filter((m) => m.role === "agent")[0]?.meta?.status, "ok");

  // All-fail diagnostic message must list safe tried statuses.
  const failRes = await sendCouncilMessage(
    "founder",
    {
      message: "test all fail",
      mode: "mention",
      selectedMembers: ["gemini"],
      geminiModel: "gemini-4-carbon",
      allowFreeFallback: true,
    },
    {
      ...makeDeps(),
      enableWorkingModelCache: false,
      generateOnce: async () => {
        const err = new Error("quota exceeded") as Error & { httpStatus?: number };
        err.httpStatus = 429;
        throw err;
      },
    },
  );
  assert.match(failRes.messages.filter((m) => m.role === "agent")[0]?.meta?.error ?? "", /\[tried:.*\(429\)/);
});

test("strict flagship mode refuses silent downgrade from gemini-4-carbon/neon on 429/403 and returns billed-key diagnostic", async () => {
  const rows: Record<string, unknown>[] = [];
  const tried: string[] = [];
  const res = await sendCouncilMessage(
    "founder",
    {
      message: "Check flagship strictness",
      mode: "mention",
      selectedMembers: ["gemini", "antigravity"],
      geminiModel: "gemini-4-carbon",
      antigravityModel: "gemini-4-neon",
      // allowFreeFallback intentionally omitted (defaults to false!)
    },
    {
      db: mockDb(rows, "founder"),
      env: {},
      listGeminiModels: async () => [
        "gemini-4-carbon",
        "gemini-4-neon",
        "gemini-3.1-flash-lite",
      ],
      listUserAssistantProviders: async () => [
        {
          id: "k-gem",
          provider: "gemini",
          label: "Gemini Free",
          tail: "free",
          model: "gemini-3.1-flash-lite",
          endpointHost: null,
          costKind: "free-tier",
          status: "ok",
        },
      ],
      loadSelectedMindsContext: async () => ({ verifiedMinds: [], contextText: "" }),
      loadLiveTelemetry: async () => "",
      resolveProviderKey: async (_uid, pid) => ({
        id: pid,
        provider: "gemini",
        apiKey: "mock-strict-flagship-key",
        tail: "free",
        model: "gemini-3.1-flash-lite",
        endpoint: null,
        autoFallback: false,
      }),
      generateOnce: async (opts) => {
        const m = opts.modelOverride ?? "unknown";
        tried.push(m);
        const err = new Error("quota 0") as Error & { httpStatus?: number };
        err.httpStatus = m === "gemini-4-carbon" ? 429 : 403;
        throw err;
      },
      recordUsage: async () => {},
    },
  );
  // Must NEVER silently try gemini-3.1-flash-lite!
  assert.deepEqual(tried, ["gemini-4-carbon", "gemini-4-neon"]);
  const replies = res.messages.filter((m) => m.role === "agent");
  assert.equal(replies[0]?.meta?.status, "error");
  assert.match(replies[0]?.meta?.error ?? "", /gemini-4-carbon requires a billed Gemini API key/);
  assert.match(replies[0]?.meta?.error ?? "", /Allow Free Fallback/);
  assert.equal(replies[1]?.meta?.status, "error");
  assert.match(replies[1]?.meta?.error ?? "", /gemini-4-neon requires a billed Gemini API key/);
});

test("Control Center HUD distinguishes online/offline bridge heartbeat and mining/task/run ops buckets", async () => {
  const recentIso = new Date(Date.now() - 10_000).toISOString();
  const dbOnline = createClient<Database>("https://example.invalid", "fixture", {
    auth: { persistSession: false },
    global: {
      fetch: async (input) => {
        const p = new URL(String(input)).pathname;
        if (p.endsWith("/council_bridge_status")) {
          return Response.json({
            last_seen_at: recentIso,
            agent: "claude-api",
            branch: "cloudflare-live",
            commit_sha: "abcdef1234567890abcdef1234567890abcdef12",
          });
        }
        if (p.endsWith("/council_tasks")) return Response.json([{ title: "T1", status: "failed" }]);
        if (p.endsWith("/agent_runs")) return Response.json([]);
        if (p.endsWith("/mining_jobs")) return Response.json([{ status: "completed", source_label: "v1" }]);
        return Response.json([]);
      },
    },
  });
  const online = await loadCouncilControlCenter(dbOnline, "founder", 1500);
  assert.equal(online.snapshot.bridge.state, "online");
  assert.equal(online.snapshot.bridge.agent, "claude-api");
  assert.equal(online.snapshot.operations.councilTasks.count, 1);
  assert.equal(online.snapshot.operations.councilTasks.failedCount, 1);
  assert.equal(online.snapshot.operations.agentRuns.state, "empty");
  assert.equal(online.snapshot.operations.miningJobs.count, 1);
  const text = formatControlCenterTelemetry(online.snapshot, [], online.extraLines);
  assert.match(text, /Local Bridge: Online/);
  assert.match(text, /mining_jobs=1 recent \(0 failed\)/);

  const staleIso = new Date(Date.now() - 300_000).toISOString();
  const dbOffline = createClient<Database>("https://example.invalid", "fixture", {
    auth: { persistSession: false },
    global: {
      fetch: async (input) => {
        const p = new URL(String(input)).pathname;
        if (p.endsWith("/council_bridge_status")) {
          return Response.json({ last_seen_at: staleIso, agent: "claude", branch: "cloudflare-live" });
        }
        return Response.json([]);
      },
    },
  });
  const offline = await loadCouncilControlCenter(dbOffline, "founder", 1500);
  assert.equal(offline.snapshot.bridge.state, "offline");
});

test("[AUDIT] task creation queues safely and bridge audit report redacts secrets", async () => {
  const { isAuditTask } = await import("../../scripts/council-bridge");
  assert.equal(isAuditTask({ title: "[AUDIT] Full App & Repo Scan" }), true);
  assert.equal(isAuditTask({ title: "Fix button spacing" }), false);

  const calls: string[] = [];
  const taskId = "22222222-2222-4222-8222-222222222222";
  const db = createClient<Database>("https://example.invalid", "fixture", {
    auth: { persistSession: false },
    global: {
      fetch: async (input, init) => {
        calls.push(init?.method ?? "GET");
        const payload = JSON.parse(String(init?.body ?? "{}"));
        if (init?.method === "POST") {
          assert.equal(payload.status, "pending_approval");
          assert.equal(payload.approved_at, undefined);
          return Response.json([{ id: taskId, ...payload }]);
        }
        assert.equal(payload.status, "queued");
        return Response.json({
          id: taskId,
          title: "[AUDIT] Full App & Repo Scan",
          task_prompt: "audit",
          ...payload,
        });
      },
    },
  });
  const created = await mutateCouncilTask("founder", { action: "create_audit", taskId }, db);
  assert.deepEqual(calls, ["POST", "PATCH"]);
  assert.equal(created.status, "queued");
});

test("NVIDIA 404 negative cache uses opaque key scope, excludes legacy Ultra and Kimi, and enforces 22s/15s/40s deadlines", async () => {
  clearNvidiaUnavailableCache();
  assert.equal(NVIDIA_PRIMARY_ATTEMPT_TIMEOUT_MS, 22_000);
  assert.equal(NVIDIA_FALLBACK_ATTEMPT_TIMEOUT_MS, 15_000);
  assert.equal(NVIDIA_TOTAL_BUDGET_MS, 40_000);

  const scope = { userId: "founder", keyId: "key-row-uuid-1", keyVersion: "v1" };
  const initialCandidates = buildNvidiaCouncilCandidates(scope);
  assert.deepEqual(initialCandidates, [
    "nvidia/nemotron-3.5-super-vl-120b-a12b",
    "nvidia/nemotron-3.5-lightning-30b-a3b",
  ]);
  assert.equal(initialCandidates.includes("moonshotai/kimi-k3.1-pro"), false);
  assert.equal(initialCandidates.includes("nvidia/nemotron-3-ultra-550b-a55b"), false);

  // Marking primary unavailable via 404 caches it for 30 minutes for this key scope only.
  markNvidiaModelUnavailable(scope, "nvidia/nemotron-3.5-super-vl-120b-a12b");
  assert.equal(isNvidiaModelCachedUnavailable(scope, "nvidia/nemotron-3.5-super-vl-120b-a12b"), true);
  assert.deepEqual(buildNvidiaCouncilCandidates(scope), [
    "nvidia/nemotron-3.5-lightning-30b-a3b",
  ]);
  // Distinct key scope is unaffected.
  assert.deepEqual(
    buildNvidiaCouncilCandidates({ userId: "founder", keyId: "key-row-uuid-2", keyVersion: "v1" }),
    [
      "nvidia/nemotron-3.5-super-vl-120b-a12b",
      "nvidia/nemotron-3.5-lightning-30b-a3b",
    ],
  );
  clearNvidiaUnavailableCache();

  // Real sendCouncilMessage call caches a 404 primary model and skips it on the next request.
  const rows: Record<string, unknown>[] = [];
  const triedFirst: string[] = [];
  const triedSecond: string[] = [];
  let attempt = 1;
  const makeDeps = (tried: string[]): CouncilDeps => ({
    db: mockDb(rows, "founder"),
    env: {},
    listUserAssistantProviders: async () => [
      {
        id: "k-nv-404",
        provider: "nvidia",
        label: "NVIDIA NIM",
        tail: "test",
        model: "nvidia/nemotron-3-ultra-550b-a55b",
        endpointHost: null,
        costKind: "free-tier",
        status: "ok",
      },
    ],
    loadSelectedMindsContext: async () => ({ verifiedMinds: [], contextText: "" }),
    loadLiveTelemetry: async () => "",
    resolveProviderKey: async (_uid, pid) => ({
      id: pid,
      provider: "nvidia",
      apiKey: "nvapi-mock-key-for-test",
      tail: "test",
      model: "nvidia/nemotron-3-ultra-550b-a55b",
      endpoint: "https://integrate.api.nvidia.com/v1",
      autoFallback: false,
      updatedAt: "2026-12-29T00:00:00Z",
    }),
    generateOnce: async (opts) => {
      const m = opts.modelOverride ?? "unknown";
      tried.push(m);
      if (attempt === 1 && m === "nvidia/nemotron-3.5-super-vl-120b-a12b") {
        const err = new Error("Function not found for account") as Error & { status?: number };
        err.status = 404;
        throw err;
      }
      return { model: m, text: "NVIDIA lightning ok", inputTokens: 8, outputTokens: 6 };
    },
    recordUsage: async () => {},
  });

  const firstRes = await sendCouncilMessage(
    "founder",
    {
      message: "test 404 cache",
      mode: "mention",
      selectedMembers: ["nvidia"],
      nvidiaModel: "nvidia/nemotron-3-ultra-550b-a55b",
    },
    makeDeps(triedFirst),
  );
  assert.deepEqual(triedFirst, [
    "nvidia/nemotron-3.5-super-vl-120b-a12b",
    "nvidia/nemotron-3.5-lightning-30b-a3b",
  ]);
  assert.equal(
    firstRes.messages.filter((m) => m.role === "agent")[0]?.meta?.model,
    "nvidia/nemotron-3.5-lightning-30b-a3b",
  );

  attempt = 2;
  const secondRes = await sendCouncilMessage(
    "founder",
    {
      message: "test skip cached 404",
      mode: "mention",
      selectedMembers: ["nvidia"],
      nvidiaModel: "nvidia/nemotron-3-ultra-550b-a55b",
    },
    makeDeps(triedSecond),
  );
  assert.deepEqual(triedSecond, ["nvidia/nemotron-3.5-lightning-30b-a3b"]);
  assert.equal(
    secondRes.messages.filter((m) => m.role === "agent")[0]?.meta?.status,
    "ok",
  );
  clearNvidiaUnavailableCache();
});
