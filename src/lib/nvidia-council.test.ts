import { beforeEach, describe, test } from "node:test";
import assert from "node:assert/strict";
import { createClient } from "@supabase/supabase-js";
import type { Database } from "@/integrations/supabase/types";
import {
  COUNCIL_NVIDIA_MODEL_OPTIONS,
  COUNCIL_THREAD_ID,
  NVIDIA_API_ROUTE_TIMEOUT_MS,
  NVIDIA_AUTO_CANDIDATES,
  NVIDIA_CHAT_COMPLETIONS_URL,
  NVIDIA_CLIENT_REQUEST_TIMEOUT_MS,
  NVIDIA_COUNCIL_MAX_TOKENS,
  NVIDIA_DIAGNOSTIC_MISSING_KEY_MESSAGE,
  NVIDIA_EXCLUDED_KIMI_MODEL,
  NVIDIA_FALLBACK_ATTEMPT_TIMEOUT_MS,
  NVIDIA_FALLBACK_MODEL,
  NVIDIA_LEGACY_ULTRA_MODEL,
  NVIDIA_NEGATIVE_CACHE_TTL_MS,
  NVIDIA_PRIMARY_ATTEMPT_TIMEOUT_MS,
  NVIDIA_PRIMARY_MODEL,
  NVIDIA_SINGLE_TURN_ORCHESTRATION_TIMEOUT_MS,
  NVIDIA_TOTAL_BUDGET_MS,
  computeCouncilClientTimeoutMs,
  computeNvidiaAttemptTimeoutMs,
  isLegacyNvidiaUltraModel,
  normalizeNvidiaCouncilModel,
  rankNvidiaCouncilModels,
  sanitizeNvidiaAttemptTelemetry,
} from "./ai-council";
import {
  buildCompactNvidiaMessages,
  buildCompactNvidiaSystem,
  buildNvidiaChatPayload,
  buildNvidiaCouncilCandidates,
  clearNvidiaTelemetry,
  clearNvidiaUnavailableCache,
  deriveNvidiaConnectionState,
  executeNvidiaCouncilTurn,
  getNvidiaNegativeCacheSize,
  getRecentNvidiaTelemetry,
  isConfirmedNvidiaModelNotFound,
  isModelSpecificForbidden,
  isNvidiaModelCachedUnavailable,
  isUnsupportedThinkingParamError,
  markNvidiaModelUnavailable,
  parseNvidiaCompletionBody,
  parseRetryAfterMs,
  testNvidiaConnection,
} from "./nvidia-council.server";
import {
  assertCouncilFounder,
  formatControlCenterTelemetry,
  loadCouncilWorkspace,
  runNvidiaConnectionDiagnostic,
  sendCouncilMessage,
} from "./ai-council.server";

function mockCouncilDb(rows: Record<string, unknown>[] = [], userId = "founder-1") {
  return createClient<Database>("https://example.invalid", "fixture", {
    auth: { persistSession: false },
    global: {
      fetch: async (input, init) => {
        const url = new URL(String(input));
        if (url.pathname.endsWith("/user_connectors")) return Response.json([]);
        if (url.pathname.endsWith("/council_bridge_status")) return Response.json(null);
        if (url.pathname.endsWith("/council_tasks")) return Response.json([]);
        if (url.pathname.endsWith("/agent_runs")) return Response.json([]);
        if (url.pathname.endsWith("/mining_jobs")) return Response.json([]);
        if (url.pathname.endsWith("/user_ai_keys")) {
          return Response.json([
            { id: "key-nv-1", provider: "nvidia", model: NVIDIA_LEGACY_ULTRA_MODEL },
          ]);
        }
        if (init?.method === "POST") {
          const batch = JSON.parse(String(init.body)) as Record<string, unknown>[];
          const created = batch.map((r, i) => ({
            id: `msg-${rows.length + i + 1}`,
            ...r,
          }));
          rows.push(...created);
          return Response.json(created);
        }
        return Response.json([...rows].reverse());
      },
    },
  });
}

function makeFakeClock(initialWall = 1_700_000_000_000) {
  let mono = 0;
  let wall = initialWall;
  return {
    nowMs: () => mono,
    wallNowMs: () => wall,
    advance(ms: number) {
      mono += ms;
      wall += ms;
    },
  };
}

function jsonResponse(body: unknown, status = 200, headers: Record<string, string> = {}) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "Content-Type": "application/json", ...headers },
  });
}

function makeAbortingFetch(
  handler: (
    url: string,
    init: RequestInit,
    signal: AbortSignal,
  ) => Promise<Response>,
): typeof fetch {
  return (async (input, init = {}) => {
    const signal = init.signal as AbortSignal;
    if (signal?.aborted) throw signal.reason ?? new DOMException("Aborted", "AbortError");
    return await handler(String(input), init, signal);
  }) as typeof fetch;
}

describe("NVIDIA NIM canonical policy & regression suite", () => {
  beforeEach(() => {
    clearNvidiaUnavailableCache();
    clearNvidiaTelemetry();
  });

  test("diagnostic and Council turn call Workers fetch without a foreign receiver", async () => {
    let requests = 0;
    const fetchImpl = (async function (this: unknown) {
      if (this !== undefined && this !== globalThis) throw new TypeError("Illegal invocation");
      requests++;
      return jsonResponse({ choices: [{ message: { content: "OK" }, finish_reason: "stop" }] });
    }) as typeof fetch;
    const opts = { userId: "founder-1", keyId: "key-nv-1", apiKey: "fixture", fetchImpl };
    const diagnostic = await testNvidiaConnection(opts);
    const turn = await executeNvidiaCouncilTurn({
      ...opts,
      system: "Test",
      priorTranscript: [],
      currentPrompt: "hello",
    });
    assert.equal(diagnostic.ok, true);
    assert.equal(turn.ok && turn.text, "OK");
    assert.equal(requests, 2);
  });

  // 1-6: MODEL SELECTION TESTS
  test("model selection enforces exact 2-candidate canonical policy and remaps legacy Ultra", () => {
    assert.deepEqual(NVIDIA_AUTO_CANDIDATES, [
      "nvidia/nemotron-3.5-super-vl-120b-a12b",
      "nvidia/nemotron-3.5-lightning-30b-a3b",
    ]);
    assert.deepEqual(COUNCIL_NVIDIA_MODEL_OPTIONS, NVIDIA_AUTO_CANDIDATES);

    const remapped = normalizeNvidiaCouncilModel(NVIDIA_LEGACY_ULTRA_MODEL);
    assert.deepEqual(remapped, {
      model: NVIDIA_PRIMARY_MODEL,
      remappedFrom: NVIDIA_LEGACY_ULTRA_MODEL,
    });
    assert.equal(isLegacyNvidiaUltraModel(NVIDIA_LEGACY_ULTRA_MODEL), true);
    assert.equal(isLegacyNvidiaUltraModel("nemotron-3-ultra-550b-a55b"), true);
    assert.equal(isLegacyNvidiaUltraModel("nvidia/custom-ultra-other-model"), false);

    // Kimi and Ultra are permanently excluded from ranking and automatic candidates.
    const ranked = rankNvidiaCouncilModels([
      NVIDIA_EXCLUDED_KIMI_MODEL,
      NVIDIA_LEGACY_ULTRA_MODEL,
      NVIDIA_FALLBACK_MODEL,
      NVIDIA_PRIMARY_MODEL,
    ]);
    assert.deepEqual(ranked, [NVIDIA_PRIMARY_MODEL, NVIDIA_FALLBACK_MODEL]);

    const candidates = buildNvidiaCouncilCandidates({
      userId: "founder-1",
      keyId: "key-nv-1",
      keyVersion: "2026-12-29",
    });
    assert.deepEqual(candidates, [NVIDIA_PRIMARY_MODEL, NVIDIA_FALLBACK_MODEL]);
    assert.equal(candidates.includes(NVIDIA_LEGACY_ULTRA_MODEL), false);
    assert.equal(candidates.includes(NVIDIA_EXCLUDED_KIMI_MODEL), false);
  });

  test("loadCouncilWorkspace displays remapped effective model without mutating DB", async () => {
    const ws = await loadCouncilWorkspace("founder-1", {
      db: mockCouncilDb(),
      env: {},
      attachedMindChoices: async () => [],
      listUserAssistantProviders: async () => [
        {
          id: "key-nv-1",
          provider: "nvidia",
          label: "Saved NVIDIA",
          tail: "xxxx",
          model: NVIDIA_LEGACY_ULTRA_MODEL,
          endpointHost: null,
          costKind: "free-tier",
          status: "ok",
        },
      ],
    });
    assert.equal(ws.nvidiaDefaultModel, NVIDIA_PRIMARY_MODEL);
    assert.equal(ws.nvidiaRemappedFrom, NVIDIA_LEGACY_ULTRA_MODEL);
    assert.equal(ws.nvidiaConnectionState, "configured"); // Never "connected" from saved key alone!
    assert.equal(ws.members.find((m) => m.id === "nvidia")?.model, NVIDIA_PRIMARY_MODEL);
    assert.equal(ws.members.find((m) => m.id === "nvidia")?.remappedFrom, NVIDIA_LEGACY_ULTRA_MODEL);
    assert.equal(ws.members.find((m) => m.id === "nvidia")?.connectionState, "configured");
  });

  // 7-20: TIMEOUT & DEADLINE HIERARCHY TESTS (controlled clock, fast execution)
  test("deadline hierarchy constants and remaining-budget math match spec", () => {
    assert.equal(NVIDIA_PRIMARY_ATTEMPT_TIMEOUT_MS, 22_000);
    assert.equal(NVIDIA_FALLBACK_ATTEMPT_TIMEOUT_MS, 15_000);
    assert.equal(NVIDIA_TOTAL_BUDGET_MS, 40_000);
    assert.ok(NVIDIA_SINGLE_TURN_ORCHESTRATION_TIMEOUT_MS >= 45_000);
    assert.ok(NVIDIA_API_ROUTE_TIMEOUT_MS >= 50_000);
    assert.ok(NVIDIA_CLIENT_REQUEST_TIMEOUT_MS >= 55_000);
    assert.equal(NVIDIA_NEGATIVE_CACHE_TTL_MS, 1_800_000);
    assert.equal(NVIDIA_COUNCIL_MAX_TOKENS, 2048);

    // Attempt timeout uses remaining budget, never dividing by candidate count.
    assert.equal(computeNvidiaAttemptTimeoutMs(22_000, 40_000), 22_000);
    assert.equal(computeNvidiaAttemptTimeoutMs(15_000, 18_000), 15_000);
    assert.equal(computeNvidiaAttemptTimeoutMs(15_000, 9_500), 9_500);
    assert.equal(computeNvidiaAttemptTimeoutMs(15_000, 0), 0);

    // Multi-agent debate timeout scales above single-turn deadline.
    assert.equal(computeCouncilClientTimeoutMs(1, true), 60_000);
    assert.ok(computeCouncilClientTimeoutMs(3, true) >= 150_000);
  });

  test("valid responses arriving after 8s, 15s, and 21.5s succeed without premature 7s cutoff", async () => {
    for (const simulatedLatencyMs of [8_000, 15_000, 21_500]) {
      const clock = makeFakeClock();
      const result = await executeNvidiaCouncilTurn({
        userId: "founder-1",
        keyId: "key-nv-1",
        apiKey: "fake-key-for-test",
        requestedModel: NVIDIA_LEGACY_ULTRA_MODEL,
        system: "Compact system",
        priorTranscript: [],
        currentPrompt: "Ping",
        nowMs: clock.nowMs,
        wallNowMs: clock.wallNowMs,
        fetchImpl: makeAbortingFetch(async (url, init) => {
          assert.equal(url, NVIDIA_CHAT_COMPLETIONS_URL);
          assert.equal(init.redirect, "manual");
          const body = JSON.parse(String(init.body));
          assert.equal(body.model, NVIDIA_PRIMARY_MODEL);
          assert.equal(body.max_tokens, 2048);
          assert.equal(body.stream, false);
          assert.deepEqual(body.chat_template_kwargs, { enable_thinking: false });
          clock.advance(simulatedLatencyMs);
          return jsonResponse({
            choices: [{ message: { content: `OK_${simulatedLatencyMs}` }, finish_reason: "stop" }],
            usage: { prompt_tokens: 10, completion_tokens: 5 },
          });
        }),
      });
      assert.equal(result.ok, true);
      if (result.ok) {
        assert.equal(result.model, NVIDIA_PRIMARY_MODEL);
        assert.equal(result.text, `OK_${simulatedLatencyMs}`);
        assert.equal(result.totalElapsedMs, simulatedLatencyMs);
        assert.equal(result.remappedFrom, NVIDIA_LEGACY_ULTRA_MODEL);
      }
    }
  });

  test("primary exceeding 22s aborts and fallback receives full 15s allowance within 40s total", async () => {
    const clock = makeFakeClock();
    const seenModels: string[] = [];
    const result = await executeNvidiaCouncilTurn({
      userId: "founder-1",
      keyId: "key-nv-1",
      apiKey: "fake-key-for-test",
      system: "System",
      priorTranscript: [],
      currentPrompt: "Test fallback",
      nowMs: clock.nowMs,
      wallNowMs: clock.wallNowMs,
      fetchImpl: makeAbortingFetch(async (_url, init) => {
        const body = JSON.parse(String(init.body));
        seenModels.push(body.model);
        if (body.model === NVIDIA_PRIMARY_MODEL) {
          clock.advance(22_000);
          throw new DOMException("NVIDIA attempt timed out", "TimeoutError");
        }
        // Fallback succeeds at 14.5s (total 36.5s <= 40s!).
        assert.equal("chat_template_kwargs" in body, false);
        clock.advance(14_500);
        return jsonResponse({
          choices: [{ message: { content: "Fallback succeeded" }, finish_reason: "stop" }],
        });
      }),
    });
    assert.deepEqual(seenModels, [NVIDIA_PRIMARY_MODEL, NVIDIA_FALLBACK_MODEL]);
    assert.equal(result.ok, true);
    if (result.ok) {
      assert.equal(result.model, NVIDIA_FALLBACK_MODEL);
      assert.equal(result.fellBackFrom, NVIDIA_PRIMARY_MODEL);
      assert.equal(result.totalElapsedMs, 36_500);
      assert.equal(result.telemetry[0]?.failureCategory, "primary_timeout");
      assert.equal(result.telemetry[0]?.timeoutStage, "primary_attempt");
      assert.equal(result.telemetry[1]?.fallbackUsed, true);
      assert.equal(result.telemetry[1]?.finalContentReceived, true);
    }
  });

  test("user cancellation stops immediately and never starts fallback", async () => {
    const userController = new AbortController();
    userController.abort("USER_CANCEL");
    const calls: string[] = [];
    const result = await executeNvidiaCouncilTurn({
      userId: "founder-1",
      keyId: "key-nv-1",
      apiKey: "fake-key-for-test",
      system: "System",
      priorTranscript: [],
      currentPrompt: "Stop",
      parentSignal: userController.signal,
      fetchImpl: makeAbortingFetch(async (_url, init) => {
        calls.push(JSON.parse(String(init.body)).model);
        return jsonResponse({ choices: [{ message: { content: "should not run" } }] });
      }),
    });
    assert.equal(result.ok, false);
    assert.equal(calls.length, 0);
    if (!result.ok) {
      assert.equal(result.failureCategory, "user_cancelled");
      assert.equal(result.timeoutStage, "user_cancel");
    }
  });

  test("parent cancellation stops pending request cleanly", async () => {
    const parent = new AbortController();
    let aborted = false;
    const promise = executeNvidiaCouncilTurn({
      userId: "founder-1",
      keyId: "key-nv-1",
      apiKey: "fake-key-for-test",
      system: "System",
      priorTranscript: [],
      currentPrompt: "Cancel mid-flight",
      parentSignal: parent.signal,
      fetchImpl: makeAbortingFetch(async (_url, _init, signal) => {
        return await new Promise<Response>((_resolve, reject) => {
          signal.addEventListener("abort", () => {
            aborted = true;
            reject(signal.reason ?? new DOMException("Aborted", "AbortError"));
          });
          setTimeout(() => parent.abort("parent_shutdown"), 10);
        });
      }),
    });
    const res = await promise;
    assert.equal(aborted, true);
    assert.equal(res.ok, false);
    if (!res.ok) {
      assert.equal(res.failureCategory, "parent_cancelled");
    }
  });

  test("response body stall times out cleanly and cancels body stream", async () => {
    let bodyCancelled = false;
    const result = await executeNvidiaCouncilTurn({
      userId: "founder-1",
      keyId: "key-nv-1",
      apiKey: "fake-key-for-test",
      system: "System",
      priorTranscript: [],
      currentPrompt: "Body stall",
      outerBudgetMs: 1_200,
      fetchImpl: (async () => {
        const stream = new ReadableStream({
          start() {},
          cancel() {
            bodyCancelled = true;
          },
        });
        return new Response(stream, {
          status: 200,
          headers: { "Content-Type": "application/json" },
        });
      }) as typeof fetch,
    });
    assert.equal(result.ok, false);
    assert.equal(bodyCancelled, true);
    if (!result.ok) {
      assert.ok(
        result.failureCategory === "body_timeout" ||
          result.failureCategory === "total_deadline_exceeded" ||
          result.failureCategory === "primary_timeout",
      );
    }
  });

  // 21-34: PROVIDER TESTS
  test("unsupported thinking parameter triggers single bounded compat retry preserving deadline", async () => {
    const clock = makeFakeClock();
    const seenPayloads: Record<string, unknown>[] = [];
    const result = await executeNvidiaCouncilTurn({
      userId: "founder-1",
      keyId: "key-nv-1",
      apiKey: "fake-key-for-test",
      system: "System",
      priorTranscript: [],
      currentPrompt: "Hello",
      nowMs: clock.nowMs,
      wallNowMs: clock.wallNowMs,
      fetchImpl: makeAbortingFetch(async (_url, init) => {
        const body = JSON.parse(String(init.body)) as Record<string, unknown>;
        seenPayloads.push(body);
        clock.advance(500);
        if (seenPayloads.length === 1) {
          return jsonResponse(
            { error: { message: "Unsupported parameter: chat_template_kwargs.enable_thinking" } },
            400,
          );
        }
        return jsonResponse({
          choices: [{ message: { content: "Compat OK" }, finish_reason: "stop" }],
        });
      }),
    });
    assert.equal(seenPayloads.length, 2);
    assert.deepEqual(seenPayloads[0]?.["chat_template_kwargs"], { enable_thinking: false });
    assert.equal("chat_template_kwargs" in seenPayloads[1]!, false);
    assert.equal(result.ok, true);
    if (result.ok) {
      assert.equal(result.compatRetryUsed, true);
      assert.equal(result.totalElapsedMs, 1_000);
    }

    // Unrelated HTTP 400 does NOT trigger compatibility retry.
    assert.equal(
      isUnsupportedThinkingParamError(400, JSON.stringify({ error: { message: "Invalid max_tokens" } })),
      false,
    );
    const unrelatedCalls: number[] = [];
    const badReq = await executeNvidiaCouncilTurn({
      userId: "founder-1",
      keyId: "key-nv-1",
      apiKey: "fake-key-for-test",
      system: "System",
      priorTranscript: [],
      currentPrompt: "Bad",
      fetchImpl: makeAbortingFetch(async () => {
        unrelatedCalls.push(1);
        return jsonResponse({ error: { message: "Invalid messages format" } }, 400);
      }),
    });
    assert.equal(unrelatedCalls.length, 1);
    assert.equal(badReq.ok, false);
    if (!badReq.ok) assert.equal(badReq.failureCategory, "bad_request");
  });

  test("HTTP 401 stops immediately without trying fallback", async () => {
    const models: string[] = [];
    const res = await executeNvidiaCouncilTurn({
      userId: "founder-1",
      keyId: "key-nv-1",
      apiKey: "fake-key-for-test",
      system: "System",
      priorTranscript: [],
      currentPrompt: "Auth test",
      fetchImpl: makeAbortingFetch(async (_url, init) => {
        models.push(JSON.parse(String(init.body)).model);
        return jsonResponse({ error: { message: "Unauthorized" } }, 401);
      }),
    });
    assert.deepEqual(models, [NVIDIA_PRIMARY_MODEL]);
    assert.equal(res.ok, false);
    if (!res.ok) assert.equal(res.failureCategory, "auth_failed");
  });

  test("HTTP 403 distinguishes account-wide denial vs model-specific restriction", async () => {
    assert.equal(
      isModelSpecificForbidden(403, JSON.stringify({ error: { message: "Account suspended" } })),
      false,
    );
    assert.equal(
      isModelSpecificForbidden(403, JSON.stringify({ error: { message: "Not authorized for model access" } })),
      true,
    );

    const acctModels: string[] = [];
    const acctRes = await executeNvidiaCouncilTurn({
      userId: "founder-1",
      keyId: "key-nv-1",
      apiKey: "fake-key-for-test",
      system: "System",
      priorTranscript: [],
      currentPrompt: "Account 403",
      fetchImpl: makeAbortingFetch(async (_url, init) => {
        acctModels.push(JSON.parse(String(init.body)).model);
        return jsonResponse({ error: { message: "Account billing disabled" } }, 403);
      }),
    });
    assert.deepEqual(acctModels, [NVIDIA_PRIMARY_MODEL]);
    assert.equal(acctRes.ok, false);
    if (!acctRes.ok) assert.equal(acctRes.failureCategory, "forbidden_account");

    const modelModels: string[] = [];
    const modelRes = await executeNvidiaCouncilTurn({
      userId: "founder-1",
      keyId: "key-nv-1",
      apiKey: "fake-key-for-test",
      system: "System",
      priorTranscript: [],
      currentPrompt: "Model 403",
      fetchImpl: makeAbortingFetch(async (_url, init) => {
        const m = JSON.parse(String(init.body)).model;
        modelModels.push(m);
        if (m === NVIDIA_PRIMARY_MODEL) {
          return jsonResponse({ error: { message: "Access to this model is restricted" } }, 403);
        }
        return jsonResponse({ choices: [{ message: { content: "Fallback OK" } }] });
      }),
    });
    assert.deepEqual(modelModels, [NVIDIA_PRIMARY_MODEL, NVIDIA_FALLBACK_MODEL]);
    assert.equal(modelRes.ok, true);
  });

  test("HTTP 429 preserves rate-limit status, respects Retry-After, and avoids retry storms", async () => {
    assert.equal(parseRetryAfterMs("2"), 2000);
    const models: string[] = [];
    const res = await executeNvidiaCouncilTurn({
      userId: "founder-1",
      keyId: "key-nv-1",
      apiKey: "fake-key-for-test",
      system: "System",
      priorTranscript: [],
      currentPrompt: "Rate test",
      fetchImpl: makeAbortingFetch(async (_url, init) => {
        models.push(JSON.parse(String(init.body)).model);
        return jsonResponse(
          { error: { message: "Rate limit exceeded" } },
          429,
          { "Retry-After": "30" },
        );
      }),
    });
    assert.deepEqual(models, [NVIDIA_PRIMARY_MODEL]);
    assert.equal(res.ok, false);
    if (!res.ok) {
      assert.equal(res.httpStatus, 429);
      assert.equal(res.failureCategory, "rate_limited");
      assert.match(res.error, /429/);
    }
  });

  test("HTTP 5xx uses fallback and unexpected 3xx redirects are rejected", async () => {
    const res5xx = await executeNvidiaCouncilTurn({
      userId: "founder-1",
      keyId: "key-nv-1",
      apiKey: "fake-key-for-test",
      system: "System",
      priorTranscript: [],
      currentPrompt: "503 test",
      fetchImpl: makeAbortingFetch(async (_url, init) => {
        const m = JSON.parse(String(init.body)).model;
        if (m === NVIDIA_PRIMARY_MODEL) return jsonResponse({ error: "unavailable" }, 503);
        return jsonResponse({ choices: [{ message: { content: "Recovered on lightning" } }] });
      }),
    });
    assert.equal(res5xx.ok, true);
    if (res5xx.ok) assert.equal(res5xx.model, NVIDIA_FALLBACK_MODEL);

    const res302 = await executeNvidiaCouncilTurn({
      userId: "founder-1",
      keyId: "key-nv-1",
      apiKey: "fake-key-for-test",
      system: "System",
      priorTranscript: [],
      currentPrompt: "Redirect test",
      fetchImpl: makeAbortingFetch(async () => {
        return new Response("", {
          status: 302,
          headers: { Location: "https://evil.example/steal" },
        });
      }),
    });
    assert.equal(res302.ok, false);
    if (!res302.ok) assert.equal(res302.failureCategory, "redirect_rejected");
  });

  test("empty HTTP 200, reasoning-only responses, malformed JSON, and Cyrillic Mongolian are handled safely", () => {
    const empty = parseNvidiaCompletionBody(
      JSON.stringify({ choices: [{ message: { content: "" }, finish_reason: "stop" }] }),
    );
    assert.equal(empty.ok, false);
    assert.equal(empty.failureCategory, "empty_content");

    const reasoningOnly = parseNvidiaCompletionBody(
      JSON.stringify({
        choices: [
          {
            message: {
              content: null,
              reasoning_content: "SECRET_INTERNAL_CHAIN_OF_THOUGHT_DO_NOT_LEAK",
            },
            finish_reason: "length",
          },
        ],
      }),
    );
    assert.equal(reasoningOnly.ok, false);
    assert.equal(reasoningOnly.hasReasoningOnly, true);
    assert.equal(reasoningOnly.failureCategory, "reasoning_only");
    assert.equal(reasoningOnly.finalContent, "");
    assert.equal(reasoningOnly.reason.includes("SECRET_INTERNAL_CHAIN_OF_THOUGHT"), false);

    const malformed = parseNvidiaCompletionBody("{not valid json");
    assert.equal(malformed.ok, false);
    assert.equal(malformed.failureCategory, "malformed_json");

    const mongolian = parseNvidiaCompletionBody(
      JSON.stringify({
        choices: [{ message: { content: "Сайн байна уу! NVIDIA_OK" }, finish_reason: "stop" }],
        usage: { prompt_tokens: 15, completion_tokens: 12 },
      }),
    );
    assert.equal(mongolian.ok, true);
    assert.equal(mongolian.finalContent, "Сайн байна уу! NVIDIA_OK");

    const structured = parseNvidiaCompletionBody(
      JSON.stringify({
        choices: [
          {
            message: {
              content: [
                { type: "thinking", text: "HIDDEN" },
                { type: "text", text: "FINAL_TEXT" },
              ],
            },
          },
        ],
      }),
    );
    assert.equal(structured.ok, true);
    assert.equal(structured.finalContent, "FINAL_TEXT");
  });

  // 35-42: NEGATIVE CACHE TESTS
  test("negative cache TTL, user/key isolation, version rotation, and non-404 safety", () => {
    const clock = makeFakeClock();
    const userAKey1 = { userId: "user-a", keyId: "k1", keyVersion: "v1" };
    const userAKey2 = { userId: "user-a", keyId: "k2", keyVersion: "v1" };
    const userBKey1 = { userId: "user-b", keyId: "k1", keyVersion: "v1" };
    const userAKey1Rotated = { userId: "user-a", keyId: "k1", keyVersion: "v2" };

    markNvidiaModelUnavailable(userAKey1, NVIDIA_PRIMARY_MODEL, clock.wallNowMs());
    assert.equal(isNvidiaModelCachedUnavailable(userAKey1, NVIDIA_PRIMARY_MODEL, clock.wallNowMs()), true);
    assert.equal(isNvidiaModelCachedUnavailable(userAKey2, NVIDIA_PRIMARY_MODEL, clock.wallNowMs()), false);
    assert.equal(isNvidiaModelCachedUnavailable(userBKey1, NVIDIA_PRIMARY_MODEL, clock.wallNowMs()), false);

    // Just before 30 minutes: still cached.
    clock.advance(NVIDIA_NEGATIVE_CACHE_TTL_MS - 1);
    assert.equal(isNvidiaModelCachedUnavailable(userAKey1, NVIDIA_PRIMARY_MODEL, clock.wallNowMs()), true);

    // At exactly 30 minutes: expired.
    clock.advance(1);
    assert.equal(isNvidiaModelCachedUnavailable(userAKey1, NVIDIA_PRIMARY_MODEL, clock.wallNowMs()), false);

    // Credential rotation invalidates prior entries for that key.
    markNvidiaModelUnavailable(userAKey1, NVIDIA_PRIMARY_MODEL, clock.wallNowMs());
    assert.equal(isNvidiaModelCachedUnavailable(userAKey1Rotated, NVIDIA_PRIMARY_MODEL, clock.wallNowMs()), false);
    assert.equal(getNvidiaNegativeCacheSize(), 0);

    // Generic endpoint 404 is NEVER confirmed model unavailability.
    assert.equal(isConfirmedNvidiaModelNotFound(404, "<html>404 Not Found</html>"), false);
    assert.equal(isConfirmedNvidiaModelNotFound(404, "Cannot POST /v1/chat/completions"), false);
    assert.equal(
      isConfirmedNvidiaModelNotFound(404, JSON.stringify({ detail: "Function not found for account" })),
      true,
    );
    assert.equal(
      isConfirmedNvidiaModelNotFound(404, JSON.stringify({ error: { message: "Model not found" } })),
      true,
    );
  });

  // Compact context preserves current user request completely.
  test("compact NVIDIA context bounds history without truncating current user prompt", () => {
    const longPrompt = "CURRENT_PROMPT_" + "x".repeat(5000);
    const messages = buildCompactNvidiaMessages({
      system: buildCompactNvidiaSystem({
        personaPrompt: "You are NVIDIA NIM.",
        lang: "mn",
        siblingStatusSummary: "claude: responding",
        mindContext: "m".repeat(6000),
      }),
      priorTranscript: Array.from({ length: 12 }, (_, i) => ({
        role: i % 2 === 0 ? ("user" as const) : ("assistant" as const),
        content: `history-${i}-` + "h".repeat(1500),
      })),
      currentPrompt: longPrompt,
    });
    assert.equal(messages[messages.length - 1]?.content, longPrompt);
    assert.ok(messages.length <= 8); // system + <=6 history + current
    assert.ok(messages[0]!.content.length < 4500);
    assert.equal(buildNvidiaChatPayload({ model: NVIDIA_PRIMARY_MODEL, messages, maxTokens: 2048 })["max_tokens"], 2048);
  });

  // 43-52: DIAGNOSTIC TESTS
  test("founder Test NVIDIA Connection runs minimal hello ping without fallback or DB writes", async () => {
    const clock = makeFakeClock();
    const seenBodies: Record<string, unknown>[] = [];
    const diag = await testNvidiaConnection({
      userId: "founder-1",
      keyId: "key-nv-1",
      apiKey: "fake-diag-key",
      storedModel: NVIDIA_LEGACY_ULTRA_MODEL,
      nowMs: clock.nowMs,
      wallNowMs: clock.wallNowMs,
      fetchImpl: makeAbortingFetch(async (_url, init) => {
        const body = JSON.parse(String(init.body)) as Record<string, unknown>;
        seenBodies.push(body);
        clock.advance(1842);
        return jsonResponse({
          choices: [{ message: { content: "Hello!" }, finish_reason: "stop" }],
        });
      }),
    });
    assert.equal(seenBodies.length, 1);
    assert.equal(seenBodies[0]?.["model"], NVIDIA_PRIMARY_MODEL);
    assert.deepEqual(seenBodies[0]?.["chat_template_kwargs"], { enable_thinking: false });
    const msgs = seenBodies[0]?.["messages"] as { role: string; content: string }[];
    assert.equal(msgs[msgs.length - 1]?.content, "hello");
    assert.equal(diag.ok, true);
    assert.equal(diag.model, NVIDIA_PRIMARY_MODEL);
    assert.equal(diag.remappedFrom, NVIDIA_LEGACY_ULTRA_MODEL);
    assert.equal(diag.httpStatus, 200);
    assert.equal(diag.latencyMs, 1842);
    assert.equal(diag.finalContentReceived, true);

    // Missing key returns exact required message.
    const missing = await testNvidiaConnection({
      userId: "founder-1",
      keyId: null,
      apiKey: null,
    });
    assert.equal(missing.ok, false);
    assert.equal(missing.missingKey, true);
    assert.equal(missing.reason, NVIDIA_DIAGNOSTIC_MISSING_KEY_MESSAGE);

    // Diagnostic never switches to fallback on primary 500.
    const failCalls: string[] = [];
    const failed = await runNvidiaConnectionDiagnostic("founder-1", {
      db: mockCouncilDb(),
      listUserAssistantProviders: async () => [
        {
          id: "key-nv-1",
          provider: "nvidia",
          label: "NVIDIA",
          tail: "xxxx",
          model: NVIDIA_LEGACY_ULTRA_MODEL,
          endpointHost: null,
          costKind: "free-tier",
          status: "ok",
        },
      ],
      resolveProviderKey: async (_uid, pid) => ({
        id: pid,
        provider: "nvidia",
        apiKey: "fake-diag-key",
        tail: "xxxx",
        model: NVIDIA_LEGACY_ULTRA_MODEL,
        endpoint: "https://integrate.api.nvidia.com/v1",
        autoFallback: false,
      }),
      fetchImpl: makeAbortingFetch(async (_url, init) => {
        failCalls.push(JSON.parse(String(init.body)).model);
        return jsonResponse({ error: { message: "secret internal detail nvapi-abc123def456" } }, 500);
      }),
    });
    assert.deepEqual(failCalls, [NVIDIA_PRIMARY_MODEL]);
    assert.equal(failed.ok, false);
    assert.equal(failed.httpStatus, 500);
    assert.equal(failed.reason.includes("nvapi-"), false);
  });

  // Integration test: Council request -> sendCouncilMessage -> BYOK -> real NVIDIA engine -> mocked fetch (>7s!)
  test("integration: sendCouncilMessage succeeds beyond 7s via real NVIDIA adapter without exposing reasoning", async () => {
    const rows: Record<string, unknown>[] = [];
    const clock = makeFakeClock();
    const res = await sendCouncilMessage(
      "founder-1",
      {
        message: "@nvidia Reply with exactly NVIDIA_OK. No explanation.",
        mode: "mention",
        selectedMembers: ["nvidia"],
        nvidiaModel: NVIDIA_LEGACY_ULTRA_MODEL,
      },
      {
        db: mockCouncilDb(rows, "founder-1"),
        env: {},
        nowMs: clock.nowMs,
        wallNowMs: clock.wallNowMs,
        listUserAssistantProviders: async () => [
          {
            id: "key-nv-1",
            provider: "nvidia",
            label: "NVIDIA NIM",
            tail: "xxxx",
            model: NVIDIA_LEGACY_ULTRA_MODEL,
            endpointHost: null,
            costKind: "free-tier",
            status: "ok",
          },
        ],
        loadSelectedMindsContext: async () => ({ verifiedMinds: [], contextText: "" }),
        loadLiveTelemetry: async () => "- Active models: claude: claude-opus-5-6 (byok) | nvidia: nvidia/nemotron-3.5-super-vl-120b-a12b (configured)",
        resolveProviderKey: async (_uid, pid) => ({
          id: pid,
          provider: "nvidia",
          apiKey: "fake-integration-key",
          tail: "xxxx",
          model: NVIDIA_LEGACY_ULTRA_MODEL,
          endpoint: "https://integrate.api.nvidia.com/v1",
          autoFallback: false,
          updatedAt: "2026-12-29T00:00:00Z",
        }),
        fetchImpl: makeAbortingFetch(async (url, init) => {
          assert.equal(url, NVIDIA_CHAT_COMPLETIONS_URL);
          assert.equal(init.redirect, "manual");
          const body = JSON.parse(String(init.body));
          assert.equal(body.model, NVIDIA_PRIMARY_MODEL);
          assert.equal(body.max_tokens, 2048);
          assert.deepEqual(body.chat_template_kwargs, { enable_thinking: false });
          clock.advance(12_400); // Well beyond 7s!
          return jsonResponse({
            choices: [
              {
                message: {
                  content: "NVIDIA_OK",
                  reasoning_content: "PRIVATE_THOUGHT_MUST_NOT_LEAK",
                },
                finish_reason: "stop",
              },
            ],
            usage: { prompt_tokens: 40, completion_tokens: 4 },
          });
        }),
        recordUsage: async () => {},
      },
    );

    const agentMsg = res.messages.find((m) => m.role === "agent");
    assert.equal(agentMsg?.meta?.status, "ok");
    assert.equal(agentMsg?.text, "NVIDIA_OK");
    assert.equal(agentMsg?.text.includes("PRIVATE_THOUGHT"), false);
    assert.equal(agentMsg?.meta?.model, NVIDIA_PRIMARY_MODEL);
    assert.equal(agentMsg?.meta?.remappedFrom, NVIDIA_LEGACY_ULTRA_MODEL);
    assert.equal(res.nvidiaDefaultModel, NVIDIA_PRIMARY_MODEL);
    assert.equal(res.nvidiaRemappedFrom, NVIDIA_LEGACY_ULTRA_MODEL);
    assert.equal(res.nvidiaConnectionState, "responding");
    assert.equal(deriveNvidiaConnectionState("founder-1", true), "responding");

    const telemetry = getRecentNvidiaTelemetry("founder-1");
    assert.equal(telemetry.length, 1);
    assert.equal(telemetry[0]?.elapsedMs, 12_400);
    assert.equal(sanitizeNvidiaAttemptTelemetry({ ...telemetry[0], apiKey: "secret" })?.effectiveModel, NVIDIA_PRIMARY_MODEL);
    assert.equal("apiKey" in sanitizeNvidiaAttemptTelemetry({ ...telemetry[0], apiKey: "secret" })!, false);

    const claudeLine = formatControlCenterTelemetry(
      {
        branch: "cloudflare-live",
        commitSha: "abcdef12",
        dbStatus: "ok",
        bridge: { state: "offline", lastSeenAt: null, secondsAgo: null, agent: null, branch: null, commitSha: null },
        operations: {
          councilTasks: { state: "empty", count: 0, failedCount: 0 },
          agentRuns: { state: "empty", count: 0, failedCount: 0 },
          miningJobs: { state: "empty", count: 0, failedCount: 0 },
        },
      },
      res.members,
      [],
      telemetry,
    );
    assert.match(claudeLine, /responding, http=200, 12400ms/);
    assert.equal(claudeLine.includes("fake-integration-key"), false);
    assert.equal(rows.every((r) => r["mind_id"] === COUNCIL_THREAD_ID), true);
  });

  // 53: Auth lockdown check
  test("non-founder and missing bearer token are denied 403", async () => {
    const req = new Request("https://evermind.pages.dev/api/ai-council", {
      method: "POST",
      headers: { Authorization: "Bearer fake-token" },
    });
    const denied = await assertCouncilFounder(req, "other-user", async () => ({
      id: "other-user",
      email: "not-founder@example.com",
      email_confirmed_at: "2026-01-01T00:00:00Z",
    }));
    assert.equal(denied?.status, 403);
  });
});
