import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { claimBlock, miningFailure, MAX_ATTEMPTS } from "./mining-jobs";
import {
  workerTurn,
  savePendingMiningMind,
  runOutlineBackfill,
} from "./mining-worker-maintenance.server";
import { uploadVaultId, finalizeMiningJob } from "./finalize-job.server";

function database(...rows: any[]) {
  const calls: any[][] = [];
  const q: any = { maybeSingle: async () => rows.shift() ?? { data: null } };
  for (const name of [
    "from",
    "select",
    "eq",
    "is",
    "gt",
    "in",
    "not",
    "neq",
    "or",
    "order",
    "limit",
    "update",
    "insert",
  ]) {
    q[name] = (...args: any[]) => {
      calls.push([name, ...args]);
      return q;
    };
  }
  return { q, calls };
}

test("claim RPC seeds missing state and replaces expired tokens, wrapped cursors survive mining", async () => {
  const sql = readFileSync("drizzle/migrations/0041_mining_worker_work_lease.sql", "utf8");
  assert.match(sql, /INSERT INTO public.mining_worker_state.*ON CONFLICT DO NOTHING/i);
  assert.match(sql, /SET token = p_token.*lease_until <= now\(\)/i);
  const { q, calls } = database();
  let token = "";
  q.rpc = (name: string, args: any) => {
    assert.equal(name, "claim_mining_worker");
    token = args.p_token;
    return {
      data: [{ phase: 5, cursors: { doneJob: "old", lastWork: "mining", partialSaved: "{}" } }],
    };
  };
  assert.equal(await workerTurn(q, true, false), null);
  assert.deepEqual(calls.find((c) => c[0] === "update")![1].cursors, {
    skipDone: "1",
    lastWork: "mining",
    partialSaved: "{}",
  });
  assert.equal(calls.filter((c) => c[1] === "token" && c[2] === token).length, 2);
});

test("backoff flushes finished jobs even with a queue and never starts outline or batch", async () => {
  const { q, calls } = database({ data: { id: "j" } }, { data: { id: "j" } });
  q.rpc = () => ({ data: [{ phase: 5, cursors: {} }] });
  assert.deepEqual(
    await workerTurn(q, true, true, (db, cursors) =>
      savePendingMiningMind(db, cursors, async (_, opts) => {
        assert.deepEqual(opts, { deferTopics: true });
        return "v";
      }),
    ),
    { saved: 1 },
  );
  assert.deepEqual(await workerTurn(q, false, true), { saved: 0 });
  assert.ok(!calls.some((c) => c[1] === "project_content"));
});

test("unresolvable partial advances its milestone", async () => {
  const { q } = database(null, { data: { id: "j" } }, { data: { id: "j", next_index: 8 } });
  const turn = await savePendingMiningMind(q, {}, async () => null);
  assert.equal(turn.saved, 0);
  assert.deepEqual(JSON.parse((turn.cursors as Record<string, string>)["partialSaved"]!), { j: 8 });
});

test("outline read errors retain position and successful retry clears error", async () => {
  const video = { data: { id: "v" } };
  const { q } = database(video, { error: { message: "offline" } }, video);
  let steps = 0;
  const step = async () => {
    steps++;
    return { done: true as const, contentId: "v", title: "Video", reused: true, inputBytes: 0 };
  };
  const stalled = await runOutlineBackfill(q, { "5": "a" }, step);
  assert.deepEqual(stalled, { "5": "a", outlineError: "offline" });
  assert.equal(steps, 0);
  assert.deepEqual(await runOutlineBackfill(q, stalled, step), { "5": "v" });
});

test("native and browser claim gates enforce terminal, cooldown and stale lease boundaries", () => {
  const stamp = new Date(0).toISOString();
  for (const status of ["paused_user", "abandoned", "done", "stopped", "unknown"])
    assert.equal(claimBlock(status, stamp, null), 409);
  for (const status of ["error", "paused_quota", "queued", "running"]) {
    assert.equal(claimBlock(status, stamp, new Date(400000).toISOString(), 360001), 429);
    assert.equal(claimBlock(status, stamp, null, 360001), null);
  }
  assert.equal(claimBlock("running", stamp, null, 360000), 409);
});

test("quota preserves budget, persistent errors stop and polling cannot reset them", () => {
  assert.deepEqual(miningFailure(2, true), { attempts: 2, status: "paused_quota" });
  for (let i = 0; i < MAX_ATTEMPTS; i++)
    assert.deepEqual(miningFailure(i, false), {
      attempts: i + 1,
      status: i + 1 === MAX_ATTEMPTS ? "abandoned" : "error",
    });
  const source = readFileSync("src/lib/mining-jobs.functions.ts", "utf8");
  assert.doesNotMatch(
    source.split("export const listMiningJobs")[1]!.split("export const")[0]!,
    /\.update\(/,
  );
  assert.match(
    source,
    /let lease = claimed[^]*update\(\{ chunks:[^]*eq\("updated_at", lease\)[^]*lease = planned.updated_at/,
  );
});

const project = { data: { persona_id: "p" } };
const job: any = {
  project_id: "project",
  id: "j",
  user_id: "owner",
  updated_at: "stamp",
  status: "done",
  source_kind: "upload",
  source_url: "owner/file",
  source_label: "Video",
  results: [{ transcript: [], journal: [], knowledgeNodes: [], screenItems: [] }],
};

test("upload identity is stable per owner and source, stale done CAS stops before vault writes", async () => {
  const id = await uploadVaultId("a", "file");
  assert.equal(id, await uploadVaultId("a", "file"));
  assert.notEqual(id, await uploadVaultId("b", "file"));
  const { q, calls } = database(null, null, project);
  assert.equal(await finalizeMiningJob(q, job), null);
  for (const guard of [
    ["eq", "status", "done"],
    ["is", "vault_id", null],
    ["eq", "updated_at", "stamp"],
  ])
    assert.ok(calls.some((c) => JSON.stringify(c) === JSON.stringify(guard)));
  assert.ok(!calls.some((c) => c[1] === "mind_vaults"));
});

test("partial uses upload card link and atomically excludes mined vaults", async () => {
  const opts = { partial: { done: 1, total: 2 } };
  const { q, calls } = database(
    null,
    { data: { mind_id: "linked" } },
    project,
    { data: { id: "linked" } },
    { data: job },
  );
  assert.equal(await finalizeMiningJob(q, job, opts), null);
  assert.equal(calls.length, 0);
  assert.equal(await finalizeMiningJob(q, { ...job, status: "queued" }, opts), null);
  assert.ok(calls.some((c) => c[2] === "linked"));
  assert.ok(calls.some((c) => c[0] === "or" && c[1].includes("payload->>status.neq.mined")));
  assert.ok(!calls.some((c) => c[0] === "insert"));
});

test("upload falls back to exact source and skips a partial when the job advanced", async () => {
  const { q, calls } = database(null, null, project, { data: { id: "existing" } }, null);
  await finalizeMiningJob(q, { ...job, status: "error" }, { partial: { done: 2, total: 3 } });
  assert.ok(calls.some((c) => c[1] === "payload->source->>url" && c[2] === job.source_url));
  assert.ok(calls.some((c) => c[0] === "in" && c[1] === "status" && !c[2].includes("done")));
  assert.ok(!calls.some((c) => c[0] === "update" || c[0] === "insert"));
});

test("native writes require owner and snapshot and leave vault linking to the finalizer", () => {
  const native = readFileSync("src/routes/api/native-mine.ts", "utf8");
  assert.match(native, /claimBlock\(job.status, job.updated_at, job.retry_after\)/);
  assert.match(native, /eq\("status", job.status\).eq\("updated_at", job.updated_at\)/);
  assert.match(
    native,
    /eq\("user_id", auth.userId\).eq\("status", "done"\)\s*.is\("vault_id", null\).eq\("updated_at", saved.updated_at\)/,
  );
  assert.doesNotMatch(native, /update\(\{ vault_id:/);
});
