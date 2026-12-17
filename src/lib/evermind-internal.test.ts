import { test } from "node:test";
import assert from "node:assert/strict";
import { createClient } from "@supabase/supabase-js";
import type { Database } from "@/integrations/supabase/types";
import { executeEvermindInternalTool as execute } from "./connectors/evermind-internal";
import { resolveAvailableTools } from "./connectors/registry";
import { startAutonomousRun } from "./evermind-agent.server";
import type { AgentRunView, AgentStepView } from "./agent-types";

const a = "aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa",
  b = a.replaceAll("a", "b"),
  c = a.replaceAll("a", "c");
const project = "project:" + a,
  persona = "persona:" + b,
  foreign = "project:" + c;
const search = "evermind.search_vault_knowledge",
  compare = "evermind.compare_minds",
  health = "evermind.get_mining_health";
type Row = Record<string, unknown>;
const many = Array.from({ length: 12 }, (_, i) => "fact " + i + "x".repeat(400));
const tables: Record<string, Row[]> = {
  projects: [
    { id: a, title: "Alpha" },
    { id: c, title: "PRIVATE", user_id: "other-user" },
  ],
  creator_personas: [{ id: b, name: "Beta" }],
  project_outlines: [
    {
      project_id: a,
      keywords: many,
      outline: { summary: "outline detail" + "x".repeat(500) + "needle" },
    },
  ],
  mind_qa: [{ project_id: a, question: "How?", answer: "topic answer" }],
  mind_vaults: [
    {
      project_id: a,
      kind: "mine",
      payload: {
        video: { videoId: "abc", title: "T".repeat(150) },
        result: {
          summary: "citation one",
          subconsciousness: { beliefs: [...many, "topic belief"], decisionLogic: many },
        },
      },
    },
    {
      persona_id: b,
      kind: "core_brain",
      payload: {
        source: { label: "Interview", url: "https://example.org" },
        core_brain: { beliefs: ["citation two"] },
      },
    },
    {
      project_id: a,
      kind: "topics",
      payload: { topics: Array(10).fill("size " + '"'.repeat(350)) },
    },
  ],
  mining_jobs: [
    "running",
    "queued",
    "paused_quota",
    "paused_user",
    "done",
    "error",
    "abandoned",
    "stopped",
  ].map((status, i) => ({
    id: String(i),
    project_id: a,
    status,
    updated_at: String(i),
    last_error: "e".repeat(300),
    attempts: 2,
  })),
};
const db = createClient<Database>("https://example.org", "test", {
  auth: { persistSession: false },
  global: {
    fetch: async (input) => {
      const url = new URL(String(input)),
        q = url.searchParams;
      assert.equal(q.get("user_id"), "eq.me");
      const name = url.pathname.split("/").pop()!;
      const rows = tables[name]!;
      let data: Row[] = rows.flatMap((row) => [
        { user_id: "me", ...row },
        {
          ...row,
          user_id: "other-user",
          title: "PRIVATE",
          keywords: ["PRIVATE"],
          answer: "PRIVATE",
          payload: { result: { summary: "PRIVATE" } },
          last_error: "PRIVATE",
        },
      ]);
      for (const [key, val] of q) {
        if (val.startsWith("eq.")) data = data.filter((r) => r[key] === val.slice(3));
        if (val.startsWith("in."))
          data = data.filter((r) => val.slice(4, -1).split(",").includes(String(r[key])));
      }
      if (name === "mining_jobs") {
        assert.equal(q.get("limit"), "200");
        assert.equal(q.get("order"), "updated_at.desc");
        data.reverse();
      }
      if (name === "mind_vaults") assert.equal(q.get("limit"), "30");
      return Response.json(data.slice(0, Number(q.get("limit") ?? 1000)));
    },
  },
});
async function read(name: string, args: Row = {}) {
  const r = await execute("me", name, args, { db });
  assert.equal(r.ok, true, r.error);
  assert.doesNotMatch(JSON.stringify(r), /PRIVATE/);
  return JSON.parse(JSON.stringify(r.data));
}
test("search caps, scopes, citations and no matches", async () => {
  for (const [limit, n] of [
    [undefined, 6],
    [0, 1],
    [99, 8],
  ] as const) {
    const r = await read(search, { query: "fact", limit });
    assert.equal(r.snippets.length, n);
    assert.ok(r.truncated);
    assert.equal(r.snippets[0].snippet.length, 300);
  }
  const late = await read(search, { query: "needle" });
  assert.ok(late.truncated && late.snippets[0].snippet.endsWith("needle"));
  const size = await read(search, { query: "size", limit: 8 });
  assert.ok(
    size.truncated &&
      size.snippets.length > 0 &&
      size.snippets.length < 8 &&
      JSON.stringify(size.snippets).length <= 6000,
  );
  const r = await read(search, { query: "citation" });
  assert.equal(r.totalMatches, 2);
  assert.equal(r.snippets[0].sourceTitle.length, 120);
  assert.equal(r.snippets[0].videoUrl, "https://www.youtube.com/watch?v=abc");
  const scoped = await read(search, { query: "citation", mindId: persona });
  assert.equal(scoped.totalMatches, 1);
  assert.equal(scoped.snippets[0].videoUrl, "https://example.org");
  assert.equal(scoped.snippets[0].sourceTitle, "Interview");
  for (const [query, mindId] of [
    ["absent", project],
    ["fact", foreign],
  ]) {
    assert.deepEqual(await read(search, { query, mindId }), {
      query,
      totalMatches: 0,
      snippets: [],
      truncated: false,
    });
  }
  assert.equal((await execute("me", search, { query: "fact", mindId: "bad" }, { db })).ok, false);
});
test("comparison requires distinct owned IDs and prioritizes topic evidence", async () => {
  for (const mindIds of [
    [project],
    [project, project],
    [project, "bad"],
    [project, persona, foreign, persona, project],
  ])
    assert.equal((await execute("me", compare, { mindIds }, { db })).ok, false);
  assert.equal(
    (await execute("me", compare, { mindIds: [project, foreign] }, { db })).error,
    "At least 2 owned Minds are required to compare.",
  );
  const r = await read(compare, { mindIds: [project, persona, foreign], topic: "topic" });
  assert.deepEqual(r.missingMindIds, [foreign]);
  assert.equal(r.minds.length, 2);
  const m = r.minds[0];
  assert.equal(m.beliefs[0], "topic belief");
  assert.equal(m.beliefs.length, 5);
  assert.equal(m.decisionLogic.length, 4);
  assert.equal(m.keywords.length, 10);
  assert.equal(m.keywords[0].length, 220);
  assert.match(m.keyPoints[0], /topic answer/);
  assert.equal(r.minds[1].citations[0].url, "https://example.org");
});
test("health maps statuses and limits recent errors", async () => {
  const r = await read(health, { projectId: a });
  assert.deepEqual(r.counts, {
    active: 1,
    queued: 1,
    paused: 2,
    completed: 1,
    failed: 2,
    stopped: 1,
    total: 8,
  });
  assert.equal(r.recentFailures.length, 2);
  assert.equal(r.recentFailures[0].status, "abandoned");
  assert.equal(r.recentFailures[0].lastError.length, 200);
  const empty = await read(health, { projectId: b });
  assert.equal(empty.counts.total, 0);
  assert.deepEqual(empty.recentFailures, []);
  assert.equal((await execute("me", health, { projectId: "bad" }, { db })).ok, false);
});
test("six internal reads fit the catalog and the agent executes three without approval", async () => {
  const tools = resolveAvailableTools([]);
  assert.equal(tools.length, 6);
  assert.ok(tools.every((t) => t.tool.readOnly));
  assert.ok(JSON.stringify(tools).length < 4000);
  const actions = [
    { toolName: search, args: { query: "citation" } },
    { toolName: compare, args: { mindIds: [project, persona] } },
    { toolName: health, args: {} },
  ];
  const calls: string[] = [];
  let run: AgentRunView = {
    id: a,
    goal: "Compare",
    status: "queued",
    operatorMindId: "builtin:architect",
    connectorIds: [],
    currentStep: 0,
    maxSteps: 6,
    pendingApproval: null,
    finalAnswer: null,
    errorMessage: null,
    createdAt: "",
    updatedAt: "",
  };
  const bundle = await startAutonomousRun(
    "me",
    { goal: run.goal },
    {
      store: {
        createAgentRun: async () => run,
        getAgentRun: async () => run,
        listAgentRunSteps: async () => [],
        claimRunLease: async () => (run = { ...run, status: "running" }),
        updateRunWithLease: async (_u, _id, _t, patch) =>
          (run = { ...run, ...patch } as AgentRunView),
        appendAgentStep: async (_u, _id, step) => step as AgentStepView,
        listConnectorsForExecution: async () => [],
      },
      resolveOperator: async () => ({ id: "builtin:architect", name: "Architect", prompt: "Lens" }),
      planStep: async () => {
        const action = actions.shift();
        return JSON.stringify(
          action
            ? { thought: "Read", action: { connectorId: "evermind:internal", ...action } }
            : { thought: "Done", finalAnswer: "Done" },
        );
      },
      executeTool: async (user, _, _id, name, args) => {
        const result = await execute(user, name, args, { db });
        if (result.ok) calls.push(name);
        return { ...result, durationMs: 1 };
      },
    },
  );
  assert.deepEqual(calls, [search, compare, health]);
  assert.equal(bundle.run.status, "completed");
  assert.equal(bundle.run.pendingApproval, null);
});
