import { test } from "node:test";
import assert from "node:assert/strict";
import { maintenanceTurn, runMiningMaintenance, runOutlineBackfill, savePendingMiningMind } from "./mining-worker-maintenance.server";

test("maintenance scans one lightweight row and wraps its durable cursor", async () => {
  const calls: [string, unknown][]=[];
  const query: any = {};
  for(const method of ["select","eq","is","not","neq","contains","gt","order","limit"]) {
    query[method]=(...args:unknown[])=>{calls.push([method,args]);return query;};
  }
  query.maybeSingle=async()=>({data:null,error:null});
  const admin={from:(table:string)=>{calls.push(["from",table]);return query;}};
  const next=await runMiningMaintenance(admin,{phase:2,cursors:{"2":"last-video","3":"other-video"}});
  assert.deepEqual(calls.filter(c=>c[0]==="from"), [["from","mining_jobs"]]);
  assert.deepEqual(calls.find(c=>c[0]==="select")?.[1], ["id"]);
  assert.deepEqual(calls.find(c=>c[0]==="limit")?.[1], [1]);
  assert.deepEqual(calls.find(c=>c[0]==="gt")?.[1], ["id","last-video"]);
  assert.deepEqual(next, {phase:3,cursors:{"3":"other-video"}});
});

test("all six automatic maintenance phases rotate without bulk JSON reads",async()=>{
  const query:any={maybeSingle:async()=>({data:null,error:null})};
  for(const m of ["select","eq","is","not","neq","contains","gt","order","limit"])query[m]=()=>query;
  const admin={from:()=>query};
  let state={phase:0,cursors:{}};
  for(let i=0;i<6;i++) {
    state=await runMiningMaintenance(admin,state);
    assert.equal(state.phase, (i+1)%6);
  }
});

function pendingAdmin(rows: unknown[]) {
  const calls: [string, unknown[]][] = [];
  const query: any = { maybeSingle: async () => ({ data: rows.shift() ?? null, error: null }) };
  for (const method of ["select", "eq", "is", "in", "gt", "neq", "or", "order", "limit"]) {
    query[method] = (...args: unknown[]) => { calls.push([method, args]); return query; };
  }
  return { admin: { from: () => query }, calls };
}

test("an active playlist alternates saving and mining rather than waiting for idle", () => {
  assert.equal(maintenanceTurn({}, true), false);
  assert.equal(maintenanceTurn({ lastWork: "mining" }, true), true);
  assert.equal(maintenanceTurn({ lastWork: "maintenance" }, true), false);
  assert.equal(maintenanceTurn({ lastWork: "maintenance" }, false), true);
});

test("finished Minds save before partial Minds regardless of repair phase", async () => {
  const job = { id: "finished", status: "done", next_index: 2, chunks: [{}, {}] };
  const { admin, calls } = pendingAdmin([{ id: job.id, updated_at: "lease" }, job]);
  const finalized: unknown[] = [];
  const result = await savePendingMiningMind(admin, { lastWork: "mining", "0": "old-cursor" }, async (row, opts) => {
    finalized.push([row, opts]); return "vault-finished";
  });
  assert.equal(result.saved, 1);
  assert.deepEqual(finalized, [[job, { deferTopics: true }]]);
  assert.equal(calls.some(([method]) => method === "in"), false);
  assert.equal(calls.some(([method]) => method === "gt"), false);
  assert.deepEqual(calls.filter(([method]) => method === "select").map(([, args]) => args), [["id,updated_at"], ["*"]]);
});

test("partial Mind refresh uses saved progress without completing or claiming the job", async () => {
  const job = { id: "partial", status: "queued", next_index: 2, chunks: [{}, {}, {}, {}] };
  const { admin, calls } = pendingAdmin([null, { id: job.id, updated_at: "lease" }, job]);
  const finalized: unknown[] = [];
  const result = await savePendingMiningMind(admin, {}, async (row, opts) => {
    finalized.push([row, opts]); return "vault-partial";
  });
  assert.equal(result.saved, 1);
  assert.deepEqual(finalized, [[job, { deferTopics: true, partial: { done: 2, total: 4 } }]]);
  assert.deepEqual(result.cursors, { partialSaved: '{"partial":2}' });
  assert.deepEqual(calls.find(([method]) => method === "in")?.[1], ["status", ["queued", "paused_quota", "error"]]);
});

test("partial saves exclude unchanged progress but allow the next checkpoint", async () => {
  const { admin, calls } = pendingAdmin([null, null]);
  let finalized = false;
  const result = await savePendingMiningMind(admin, { partialJob: "previous", partialIndex: "2" }, async () => {
    finalized = true; return null;
  });
  assert.equal(finalized, false);
  assert.equal(result.handled, false);
  assert.deepEqual(calls.find(([method]) => method === "or")?.[1], ["id.not.in.(previous),and(id.eq.previous,next_index.gte.8)"]);
});

test("several waiting videos never take turns rewriting unchanged Minds", async () => {
  const cursors = { partialSaved: '{"a":2,"b":3}' };
  const idle = pendingAdmin([null, null]);
  const none = await savePendingMiningMind(idle.admin, cursors, async () => "unexpected");
  assert.equal(none.handled, false);
  assert.deepEqual(idle.calls.find(([method]) => method === "or")?.[1], [
    "id.not.in.(a,b),and(id.eq.a,next_index.gte.8),and(id.eq.b,next_index.gte.9)",
  ]);
  const job = { id: "c", status: "queued", next_index: 1, chunks: [{}, {}] };
  const fresh = pendingAdmin([null, { id: "c", updated_at: "lease" }, job]);
  const saved = await savePendingMiningMind(fresh.admin, cursors, async () => "vault-c");
  assert.deepEqual(saved.cursors, { partialSaved: '{"a":2,"b":3,"c":1}' });
});

test("a concurrently changed candidate is not hydrated or finalized from stale data", async () => {
  const { admin, calls } = pendingAdmin([{ id: "changed", updated_at: "old-lease" }, null]);
  let finalized = false;
  const result = await savePendingMiningMind(admin, {}, async () => { finalized = true; return "unexpected"; });
  assert.equal(finalized, false);
  assert.equal(result.saved, 0);
  assert.deepEqual(calls.find(([method, args]) => method === "eq" && args[0] === "updated_at")?.[1], ["updated_at", "old-lease"]);
});
test("an unsaveable finished job does not block maintenance forever", async () => {
  const stuck = { id: "stuck", status: "done", next_index: 1, chunks: [{}] };
  const a = pendingAdmin([{ id: "stuck", updated_at: "t" }, stuck]);
  const first = await savePendingMiningMind(a.admin, {}, async () => null);
  assert.equal((first.cursors as Record<string,string>)["doneJob"], "stuck");
  const b = pendingAdmin([null]);
  const second = await savePendingMiningMind(b.admin, first.cursors, async () => null);
  assert.equal(second.handled, false);
  assert.deepEqual(b.calls.find(([m]) => m === "gt")?.[1], ["id", "stuck"]);
  const c = pendingAdmin([null]);
  const third = await savePendingMiningMind(c.admin, second.cursors, async () => null);
  assert.equal(c.calls.some(([m]) => m === "in"), true);
  assert.equal((third.cursors as Record<string,string>)["skipDone"], undefined);
});

function outlineAdmin(rows: unknown[], outlines: Record<string, unknown>) {
  let current: any = null; let table = ""; let cols = "";
  // Emulates PostgREST's per-video JSON path select, so tests prove no whole-outline read.
  const narrow = () => {
    const vid = /outline->videos->([^-]+)->/.exec(cols)?.[1] ?? "";
    const entry = (outlines[current] as any)?.outline?.videos?.[vid];
    if (!outlines[current]) return null;
    const ver = entry?.coverage?.extractionVersion;
    return { ver: ver == null ? null : String(ver), code: entry?.codeSnippets ?? null, av: entry?.artifactsVersion == null ? null : String(entry.artifactsVersion) };
  };
  const query: any = { maybeSingle: async () => table === "project_content" ? { data: rows.shift() ?? null, error: null } : { data: narrow(), error: null } };
  query.select = (c: string) => { cols = c; return query; };
  for (const m of ["not", "gt", "order", "limit"]) query[m] = () => query;
  query.eq = (_c: string, v: string) => { current = v; return query; };
  return { from: (t: string) => { table = t; return query; } };
}

test("outline backfill skips covered videos and stays on an unfinished one", async () => {
  const { OUTLINE_EXTRACTION_VERSION } = await import("./project-outline-backfill");
  const { ARTIFACTS_VERSION } = await import("./outline-artifacts");
  const admin = outlineAdmin([{ id: "a", project_id: "p", user_id: "u" }, { id: "b", project_id: "p", user_id: "u" }],
    { p: { outline: { videos: { a: { coverage: { extractionVersion: OUTLINE_EXTRACTION_VERSION }, codeSnippets: [], artifactsVersion: ARTIFACTS_VERSION } } } } });
  const seen: string[] = [];
  const next = await runOutlineBackfill(admin, {}, async (_u, _p, c) => { seen.push(c); return { done: false } as never; });
  assert.deepEqual(seen, ["b"]);
  assert.equal(next["5"], "a");
});

test("outline backfill keeps its place when free keys are exhausted", async () => {
  const admin = outlineAdmin([{ id: "c", project_id: "p", user_id: "u" }], {});
  const next = await runOutlineBackfill(admin, { "5": "b" }, async () => { throw new Error("All Gemini keys hit quota"); });
  assert.equal(next["5"], "b");
});

test("audited outlines without code artifacts are revisited for the zero-AI upgrade", async () => {
  const { OUTLINE_EXTRACTION_VERSION } = await import("./project-outline-backfill");
  const admin = outlineAdmin([{ id: "a", project_id: "p", user_id: "u" }],
    { p: { outline: { videos: { a: { coverage: { extractionVersion: OUTLINE_EXTRACTION_VERSION } } } } } });
  const seen: string[] = [];
  await runOutlineBackfill(admin, {}, async (_u, _p, c) => { seen.push(c); return { done: true } as never; });
  assert.deepEqual(seen, ["a"]);
});

test("outlines from older extraction rules are revisited for a zero-AI re-derive", async () => {
  const { OUTLINE_EXTRACTION_VERSION } = await import("./project-outline-backfill");
  const admin = outlineAdmin([{ id: "a", project_id: "p", user_id: "u" }],
    { p: { outline: { videos: { a: { coverage: { extractionVersion: OUTLINE_EXTRACTION_VERSION }, codeSnippets: [] } } } } });
  const seen: string[] = [];
  await runOutlineBackfill(admin, {}, async (_u, _p, c) => { seen.push(c); return { done: true } as never; });
  assert.deepEqual(seen, ["a"]);
});
