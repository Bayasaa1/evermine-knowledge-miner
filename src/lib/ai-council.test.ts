import { describe, test } from "node:test";
import assert from "node:assert/strict";
import { createClient } from "@supabase/supabase-js";
import type { Database } from "@/integrations/supabase/types";
import {
  AI_COUNCIL_COPY,
  COUNCIL_ANTHROPIC_VERSION,
  COUNCIL_FOUNDER_EMAIL,
  COUNCIL_LOCKED_BRANCH,
  COUNCIL_THREAD_ID,
  decodeCouncilMessage,
  encodeCouncilMessage,
  isCouncilFounderEmail,
  isCouncilFounderUser,
  parseCouncilMentions,
  resolveCouncilTargets,
} from "./ai-council";
import {
  assertCouncilFounder,
  clearCouncilThread,
  loadCouncilWorkspace,
  resolveFounderClaudeSecret,
  sendCouncilMessage,
  type CouncilDeps,
} from "./ai-council.server";
import { mutateCouncilTask } from "./council-tasks.server";
import { AssistantError } from "./assistant-chat.server";

function mockDb(rows: Record<string, unknown>[] = [], assertUser = "me") {
  return createClient<Database>("https://example.org", "test", {
    auth: { persistSession: false },
    global: {
      fetch: async (input, init) => {
        const url = new URL(String(input));
        const q = url.searchParams;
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

test("NVIDIA mentions deduplicate and participate once in a full round", () => {
  assert.deepEqual(resolveCouncilTargets("@NVIDIA @nim", "mention", ["gemini"]), ["nvidia"]);
  assert.deepEqual(resolveCouncilTargets("discuss", "roundtable", []), [
    "gemini",
    "claude",
    "chatgpt",
    "antigravity",
    "nvidia",
  ]);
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
        text: role === "builder" ? "TITLE: Harden Council RLS\n1. Apply migration 0083." : `${role} notes`,
        inputTokens: 50,
        outputTokens: 30,
      };
    },
    recordUsage: async () => {},
  };

  const ws = await loadCouncilWorkspace("founder", deps);
  const claude = ws.members.find((m) => m.id === "claude");
  assert.equal(claude?.ready, true);
  assert.equal(claude?.source, "secret");
  assert.equal(claude?.model, "claude-opus-4-6");

  const res = await sendCouncilMessage(
    "founder",
    { message: "Lock down Council Room", mode: "debate", maxRounds: 1 },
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
  assert.equal(isForbiddenPath("src/lib/ai-council.ts"), false);
});
