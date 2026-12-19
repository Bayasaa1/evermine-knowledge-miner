import { test } from "node:test";
import assert from "node:assert/strict";
import { createInMemoryStore, webhookConn } from "./agent-test-store";

import {
  startAutonomousRun,
  rerunAutonomousRun,
  cancelAutonomousRun,
  type AgentDependencies,
} from "./evermind-agent.server";
import {
  createUserConnector,
  updateUserConnector,
  setConnectorAutoApprove,
  recordConnectorHealth,
  extractConnectorAutoApprove,
} from "./connectors-db.server";
import { loadSelectedMindsContext } from "./assistant-chat.server";
import { cancelAgentRun, extractSelectedMindIdsFromSteps } from "./agent-runs-db.server";
const { userId, id } = webhookConn;
const input = { goal: "Publish", connectorIds: [id] };
const done = JSON.stringify({ thought: "Done", finalAnswer: "Published" });
const post = JSON.stringify({
  thought: "Notify",
  action: { connectorId: id, toolName: "webhook.post", args: { body: "update" } },
});
function setup(autoApprove = true) {
  const fixture = createInMemoryStore([{ ...webhookConn, autoApprove }]);
  const deps: AgentDependencies = {
    store: fixture.store,
    resolveOperator: async () => ({ id: "builtin:architect", name: "Architect", prompt: "Review" }),
    executeTool: async () => assert.fail("unexpected tool"),
  };
  return { ...fixture, deps };
}
test("connector config survives editing and rediscovery, without exposing metadata or credentials", async () => {
  const row: Record<string, unknown> = { id };
  let pending: object = {};
  const finish = () => {
    Object.assign(row, pending);
    pending = {};
    return { data: { ...row } };
  };
  const query = {
    from: () => query,
    select: () => query,
    eq: (key: string, value: unknown) => {
      assert.equal(row[key], value);
      return query;
    },
    insert: (patch: object) => {
      pending = patch;
      return query;
    },
    update: (patch: object) => {
      pending = patch;
      return query;
    },
    single: finish,
    maybeSingle: finish,
    rpc: (fn: string) => ({ data: fn === "has_role", error: null }),
  };
  const db = async () => query as never;
  const created = await createUserConnector(
    userId,
    { ...webhookConn, kind: "mcp_server", autoApprove: true },
    db,
  );
  assert.equal(created.autoApprove, true);
  assert.deepEqual(row["allowed_tools"], [{ __config: true, autoApprove: true }]);
  assert.deepEqual(created.allowedTools, []);
  assert.ok(!JSON.stringify(created).includes(webhookConn.authSecret!));
  const tool = { name: "post", description: "Publish", readOnly: false };
  const edited = await updateUserConnector(userId, { id, allowedTools: [tool] }, db);
  assert.equal(edited.autoApprove, true);
  const discovered = { ...tool, name: "submit" };
  const health = await recordConnectorHealth(userId, id, "ok", null, [discovered], db);
  assert.deepEqual(health?.allowedTools, [discovered]);
  assert.equal(health?.autoApprove, true);
  assert.equal((await setConnectorAutoApprove(userId, id, false, db)).autoApprove, false);
  assert.deepEqual(row["allowed_tools"], [discovered]);
  assert.equal(
    (await updateUserConnector(userId, { id, autoApprove: true }, db)).autoApprove,
    true,
  );
  assert.equal(extractConnectorAutoApprove([{ __config: true, autoApprove: "true" }]), false);
});
test("guided context is bounded, persisted only as IDs and resolved on rerun", async () => {
  const { deps } = setup();
  const selectedMindIds = ["project:" + id];
  let loads = 0;
  deps.resolveMindsContext = async (owner, ids) => {
    assert.equal(owner, userId);
    assert.deepEqual(ids, selectedMindIds);
    loads++;
    return { names: ["Founder"], context: "Vault evidence" + "x".repeat(8000) + "overflow" };
  };
  deps.planStep = async ({ system }) => {
    assert.match(system, /Founder/);
    assert.match(system, /Vault evidence/);
    assert.match(system, /execute the project end-to-end/);
    assert.doesNotMatch(system, /overflow/);
    return done;
  };
  const first = await startAutonomousRun(userId, { ...input, selectedMindIds }, deps);
  assert.deepEqual(first.run.selectedMindIds, selectedMindIds);
  assert.equal(first.steps[0]?.stepIndex, -1);
  assert.deepEqual(first.steps[0]?.outputJson, { thought: "Guided by: Founder" });
  assert.deepEqual(extractSelectedMindIdsFromSteps(first.steps), selectedMindIds);
  assert.ok(!JSON.stringify(first.steps).includes("Vault evidence"));
  const second = await rerunAutonomousRun(userId, first.run.id, undefined, deps);
  assert.deepEqual(second.run.selectedMindIds, selectedMindIds);
  assert.equal(loads, 2);
});
test("foreign project is rejected before creation", async () => {
  const { deps, store } = setup();
  const query = {
    from: () => query,
    select: () => query,
    eq: () => query,
    maybeSingle: () => ({ data: null }),
  };
  store.createAgentRun = async () => assert.fail("created run");
  deps.resolveMindsContext = async (owner, ids) => {
    await loadSelectedMindsContext(owner, ids, { db: query as never });
    return assert.fail("accepted foreign Mind");
  };
  await assert.rejects(
    startAutonomousRun(userId, { ...input, selectedMindIds: ["project:" + id] }, deps),
    { statusCode: 403 },
  );
});
test("trusted external writes execute and record timings", async () => {
  const { deps } = setup();
  let calls = 0;
  deps.planStep = async () => (calls ? done : post);
  deps.executeTool = async () => {
    calls++;
    return { ok: true, data: { sent: true }, durationMs: 23 };
  };
  const { run, steps } = await startAutonomousRun(userId, input, deps);
  assert.equal(run.status, "completed");
  assert.equal(calls, 1);
  assert.ok(steps.some((s) => s.kind === "tool_call"));
  assert.equal(steps.find((s) => s.kind === "tool_result")?.durationMs, 23);
});
for (const internal of [true, false])
  test(
    internal
      ? "trusted external connector cannot approve room messages"
      : "untrusted webhook pauses",
    async () => {
      const { deps, hasLease } = setup(internal);
      deps.resolveRoomForApproval = async () => ({ ok: true, title: "Team" });
      deps.planStep = async () =>
        internal
          ? JSON.stringify({
              thought: "Notify",
              action: {
                connectorId: "evermind:internal",
                toolName: "evermind.send_room_message",
                args: { roomId: id, body: "Update" },
              },
            })
          : post;
      const { run } = await startAutonomousRun(userId, input, deps);
      assert.equal(run.status, "waiting_approval");
      const cancelled = await cancelAutonomousRun(userId, run.id, deps);
      assert.equal(cancelled?.status, "cancelled");
      assert.equal(cancelled?.pendingApproval, null);
      assert.equal(hasLease(run.id), false);
    },
  );
test("cancel during planning prevents execution and releases lease", async () => {
  const { deps, store, hasLease } = setup();
  const create = store.createAgentRun!;
  let runId = "";
  store.createAgentRun = async (...args) => {
    const run = await create(...args);
    runId = run.id;
    return run;
  };
  deps.planStep = async () => {
    assert.ok(hasLease(runId));
    await cancelAutonomousRun(userId, runId, deps);
    return post;
  };
  const { run, steps } = await startAutonomousRun(userId, input, deps);
  assert.equal(run.status, "cancelled");
  assert.equal(hasLease(run.id), false);
  assert.equal(steps.length, 0);
});

test("database cancellation is owner scoped and clears lease and pending approval atomically", async () => {
  const filters: Record<string, unknown> = {};
  let patch: Record<string, unknown> = {};
  const query = {
    from: () => query,
    update: (values: Record<string, unknown>) => {
      patch = values;
      return query;
    },
    eq: (key: string, value: string) => {
      filters[key] = value;
      return query;
    },
    in: (key: string, values: string[]) => {
      filters[key] = values;
      return query;
    },
    select: () => query,
    maybeSingle: () => ({ data: { id, ...patch } }),
  };
  const result = await cancelAgentRun(userId, id, async () => query as never);
  assert.deepEqual(filters, {
    id,
    user_id: userId,
    status: ["queued", "running", "waiting_approval"],
  });
  assert.equal(result?.status, "cancelled");
  for (const key of ["lease_token", "leased_until", "pending_approval"])
    assert.equal(patch[key], null);
});
