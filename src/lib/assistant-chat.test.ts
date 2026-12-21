import { test } from "node:test";
import assert from "node:assert/strict";
import { createClient } from "@supabase/supabase-js";
import type { Database } from "@/integrations/supabase/types";
import { MINDS } from "./minds";
import {
  ASSISTANT_THREAD_ID,
  sendAssistantMessage,
  clearAssistantThread,
  loadAssistantWorkspace,
  loadSelectedMindsContext,
} from "./assistant-chat.server";
import {
  startAutonomousRun,
  approveAgentAction,
  type AgentDependencies,
} from "./evermind-agent.server";
import type { AgentRunView, AgentStepView } from "./agent-types";
import { parsePendingApproval } from "./agent-runs-db.server";
const id = "aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa";
for (const mode of ["create", "send", "denied"])
  test("room approval " + mode, async () => {
    let run: AgentRunView = {
      id,
      goal: "Chat",
      status: "queued",
      operatorMindId: "builtin:architect",
      connectorIds: [],
      currentStep: 0,
      maxSteps: 4,
      pendingApproval: null,
      finalAnswer: null,
      errorMessage: null,
      createdAt: "",
      updatedAt: "",
    };
    const steps: AgentStepView[] = [],
      calls: string[] = [];
    const toolName = mode === "create" ? "evermind.create_chat_room" : "evermind.send_room_message";
    let planned = false;
    const deps: AgentDependencies = {
      store: {
        createAgentRun: async () => run,
        getAgentRun: async () => run,
        listAgentRunSteps: async () => steps,
        claimRunLease: async () => (run = { ...run, status: "running" }),
        claimApprovalTransition: async () => {
          const approval = parsePendingApproval(run.pendingApproval)!;
          run = { ...run, pendingApproval: null, status: "running" };
          return { run, approval };
        },
        updateRunWithLease: async (_u, _id, _t, patch) =>
          (run = { ...run, ...patch } as AgentRunView),
        appendAgentStep: async (_u, _id, s) => {
          steps.push(s as AgentStepView);
          return s as AgentStepView;
        },
        listConnectorsForExecution: async () => [],
      },
      resolveOperator: async () => ({ id: "builtin:architect", name: "Architect", prompt: "Lens" }),
      resolveRoomForApproval: async (user, room) => {
        assert.equal(user, "me");
        assert.equal(room, id);
        return mode === "denied" ? { ok: false, error: "403" } : { ok: true, title: "Team" };
      },
      planStep: async () => {
        if (planned) return JSON.stringify({ thought: "Done", finalAnswer: "Done" });
        planned = true;
        return JSON.stringify({
          thought: "Chat",
          action: {
            connectorId: "evermind:internal",
            toolName,
            args: mode === "create" ? { title: "Team" } : { roomId: id, body: " hello " },
          },
        });
      },
      executeTool: async (_u, _c, _id, name) => {
        calls.push(name);
        return { ok: true, durationMs: 1 };
      },
    };
    const result = await startAutonomousRun("me", { goal: "Chat" }, deps);
    assert.equal(calls.length, 0);
    if (mode === "denied") {
      assert.equal(result.run.status, "completed");
      assert.ok(
        steps.some((s) => s.kind === "error" && JSON.stringify(s.outputJson).includes("403")),
      );
      return;
    }
    assert.equal(result.run.status, "waiting_approval");
    const approval = parsePendingApproval(result.run.pendingApproval)!;
    if (mode === "send") {
      assert.equal(approval.targetRoomTitle, "Team");
      assert.equal(approval.draftMessage, "hello");
      assert.match(approval.summary, /Team.*hello/);
    }
    const done = await approveAgentAction("me", id, approval.stepIndex, "en", deps);
    assert.equal(done.run.status, "completed");
    assert.deepEqual(calls, [toolName]);
  });
test("persistent hub isolates users and saves only successful general and selected Mind pairs", async () => {
  const rows: Record<string, unknown>[] = [];
  const db = createClient<Database>("https://example.org", "test", {
    auth: { persistSession: false },
    global: {
      fetch: async (input, init) => {
        const url = new URL(String(input)),
          q = url.searchParams;
        if (init?.method === "POST") {
          const batch = JSON.parse(String(init.body));
          for (const r of batch) {
            assert.equal(r.user_id, "me");
            assert.equal(r.mind_id, "assistant:hub");
          }
          rows.push(...batch);
          return Response.json(batch);
        }
        assert.equal(q.get("user_id"), "eq.me");
        if (url.pathname.endsWith("projects"))
          return Response.json(q.get("id") === "eq." + id ? [{ title: "Alpha" }] : []);
        if (!url.pathname.endsWith("chat_messages"))
          return Response.json([{ summary: "Evidence" }]);
        assert.equal(q.get("mind_id"), "eq." + ASSISTANT_THREAD_ID);
        if (init?.method === "DELETE") rows.length = 0;
        return Response.json([...rows].reverse());
      },
    },
  });
  const project = "project:" + id;
  const catalog = MINDS.filter((m) => m.access === "public").map((m) => m.id);
  for (const selectedMindIds of [[], [project, project], [project, ...catalog]]) {
    const result = await sendAssistantMessage(
      "me",
      { message: " hi ", selectedMindIds },
      {
        db,
        generateRoleText: async (opts) => {
          assert.equal(opts.messages?.length, rows.length + 1);
          assert.equal(opts.role, "assistant");
          assert.match(
            opts.system,
            selectedMindIds.length ? /Alpha.*|Evidence/ : /General assistant/,
          );
          assert.deepEqual(opts.messages?.at(-1), { role: "user", content: "hi" });
          return { text: " ok " };
        },
      },
    );
    assert.equal(result.usedMinds.length, new Set(selectedMindIds).size);
    assert.equal(result.assistantMessage.body, "ok");
  }
  await assert.rejects(
    sendAssistantMessage(
      "me",
      { message: "hi", selectedMindIds: [project.replaceAll("a", "b")] },
      { db },
    ),
    { status: 403 },
  );
  await assert.rejects(
    sendAssistantMessage(
      "me",
      { message: "hi" },
      { db, generateRoleText: async () => ({ text: " " }) },
    ),
    { status: 502 },
  );
  const workspace = await loadAssistantWorkspace("me", {
    db,
    listUserAssistantProviders: async () => [],
    attachedMindChoices: async () => [],
  });
  assert.deepEqual(
    workspace.messages.map((m) => m.role),
    ["user", "agent", "user", "agent", "user", "agent"],
  );
  await clearAssistantThread("me", { db });
  assert.equal(rows.length, 0);
});

test("ranks older matching vault sources within tight budget and excludes foreign records", async () => {
  const db = createClient<Database>("https://example.org", "test", {
    auth: { persistSession: false },
    global: {
      fetch: async (input) => {
        const url = new URL(String(input));
        const q = url.searchParams;
        assert.equal(q.get("user_id"), "eq.me");
        if (url.pathname.endsWith("projects")) {
          return Response.json([{ title: "Strategy Mind" }]);
        }
        if (url.pathname.endsWith("project_outlines")) {
          return Response.json([]);
        }
        if (q.get("kind") === "eq.core_brain") {
          return Response.json([]);
        }
        // Newer items are noisy filler; older item matches query "distribution moat" cleanly.
        const recentFiller = Array.from({ length: 6 }, (_, i) => ({
          user_id: "me",
          title: `Recent filler ${i + 1}`,
          summary: "Unrelated daily check-in note ".repeat(8),
        }));
        return Response.json([
          ...recentFiller,
          {
            user_id: "other-user",
            title: "Leaked Foreign Strategy",
            summary: "distribution moat confidential secret",
          },
          {
            user_id: "me",
            title: "Archived Moat Playbook",
            summary: "Building a durable distribution moat through compounding creator channels.",
          },
        ]);
      },
    },
  });

  const { contextText } = await loadSelectedMindsContext(
    "me",
    ["project:" + id],
    { db },
    550,
    "How do we build a distribution moat?",
  );
  assert.match(contextText, /Archived Moat Playbook/);
  assert.match(contextText, /distribution moat/i);
  assert.equal(contextText.includes("Leaked Foreign Strategy"), false);
  assert.ok(contextText.length <= 550);
});
