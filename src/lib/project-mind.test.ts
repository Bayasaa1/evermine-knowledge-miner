import { test } from "node:test";
import assert from "node:assert/strict";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/integrations/supabase/types";
import { loadMinedPersona } from "./project-mind.server";

type Row = { id: string; user_id: string; project_id: string | null; kind: string; title: string; updated_at: string; payload: Record<string, unknown> };
const OWNER = "owner-a";
const PROJECT = "project-a";
const mine = (id: string, owner = OWNER, project = PROJECT): Row => ({
  id, user_id: owner, project_id: project, kind: "mine", title: id, updated_at: "2026-12-06T00:00:00Z",
  payload: { sourceLabel: id, result: { subconsciousness: { beliefs: [`belief-${id}`], skills: ["coding"] },
    knowledge: [`fact-${id}`], deepBrain: { mentalModels: [{ name: "Evidence", principle: "Verify", weight: 5 }],
      verbatimQuotes: [{ quote: `quote-${id}`, timestamp: "00:01" }], voice: { tone: ["direct"] } } } },
});

// Execute the real loader against a small in-memory PostgREST contract. Track
// projections so a warm read of even one mine payload makes the test fail.
function database(rows: Row[]) {
  const calls: { columns: string; filters: [string, unknown][]; write: boolean }[] = [];
  let onRead: ((columns: string) => void) | undefined;
  const client = { from(table: string) {
    assert.equal(table, "mind_vaults");
    let columns = "*", limit = Infinity, start = 0, end = Infinity;
    let values: Partial<Row> | undefined;
    let upsert = false;
    const filters: [string, unknown][] = [], excluded: [string, unknown][] = [];
    let includedIds: string[] | undefined;
    const orders: { key: string; ascending: boolean }[] = [];
    const query = {
      select(value: string) { columns = value; return query; },
      eq(key: string, value: unknown) { filters.push([key, value]); return query; },
      neq(key: string, value: unknown) { excluded.push([key, value]); return query; },
      in(key: string, values: string[]) { assert.equal(key, "id"); includedIds = values; return query; },
      order(key: string, options: { ascending: boolean }) { orders.push({ key, ...options }); return query; },
      limit(value: number) { limit = value; return query; },
      range(a: number, b: number) { start = a; end = b; return query; },
      update(value: Partial<Row>) { values = value; return query; },
      upsert(value: Row) { values = value; upsert = true; return query; },
      async maybeSingle() { const result = execute(); return { ...result, data: result.data[0] ?? null }; },
      then(resolve: (result: ReturnType<typeof execute>) => unknown, reject: (error: unknown) => unknown) {
        return Promise.resolve().then(execute).then(resolve, reject);
      },
    };
    function execute() {
      calls.push({ columns, filters: [...filters], write: !!values });
      assert.ok(filters.some(([key]) => key === "user_id") || upsert, "every read/update must be owner scoped");
      const get = (row: Row, key: string) => (row as unknown as Record<string, unknown>)[key];
      let found = rows.filter((row) => filters.every(([key, value]) => get(row, key) === value) && excluded.every(([key, value]) => get(row, key) !== value));
      if (includedIds) found = found.filter((row) => includedIds?.includes(row.id));
      if (columns.includes("payload") && filters.some(([key, value]) => key === "kind" && value === "mine")) {
        assert.ok(includedIds && includedIds.length <= 25, "cold payload reads use bounded primary-key batches");
        assert.equal(orders.length, 0, "never sort full source payloads");
      }
      found.sort((a, b) => {
        for (const order of orders) {
          const delta = String(get(a, order.key)).localeCompare(String(get(b, order.key)));
          if (delta) return order.ascending ? delta : -delta;
        }
        return 0;
      });
      found = found.slice(start, Math.min(end + 1, start + limit));
      if (values) {
        if (upsert) {
          assert.equal(values.user_id, OWNER);
          const existing = rows.find((row) => row.id === values?.id);
          if (existing) Object.assign(existing, values);
          else rows.push({ updated_at: "2026-12-06T02:00:00Z", ...values } as Row);
        } else for (const row of found) Object.assign(row, values, { updated_at: "2026-12-06T02:00:00Z" });
      }
      const data = found.map((row) => Object.fromEntries(columns.split(",").map((key) => [key, structuredClone(get(row, key))])));
      if (!values) onRead?.(columns);
      return { data, error: null };
    }
    return query;
  } } as unknown as SupabaseClient<Database>;
  return { client, calls, setOnRead(callback: typeof onRead) { onRead = callback; } };
}
const payloadReads = (db: ReturnType<typeof database>) => db.calls.filter((c) => !c.write && c.columns.includes("payload") && c.filters.some(([key, value]) => key === "kind" && value === "mine")).length;

test("cold 701-video project is synthesized once; warm chat reads no mine payloads", async () => {
  const rows = Array.from({ length: 701 }, (_, i) => mine(String(i).padStart(4, "0")));
  const oldest = rows[0];
  if (oldest) Object.assign(oldest.payload, { result: { knowledge: ["oldest-video-evidence"], subconsciousness: { beliefs: ["oldest-belief"] } } });
  const db = database(rows);
  const cold = await loadMinedPersona(PROJECT, OWNER, db.client);
  assert.equal(payloadReads(db), 29);
  assert.equal(cold.coreBrain?.core_mental_models[0]?.mentions, 700);
  const cache = rows.find((row) => row.kind === "core_brain");
  assert.ok(cache);
  assert.equal(cache.title, `core_brain:${PROJECT}`);
  assert.deepEqual(cache.payload["core_brain"], cold.coreBrain);
  db.calls.length = 0;
  const warm = await loadMinedPersona(PROJECT, OWNER, db.client);
  assert.deepEqual(warm, cold);
  assert.equal(payloadReads(db), 0);
  assert.equal(db.calls.filter((c) => c.write).length, 0);
});

test("new source revisions rebuild the snapshot even if its write time is newer", async () => {
  const row = mine("source");
  const rows = [row], db = database(rows);
  await loadMinedPersona(PROJECT, OWNER, db.client);
  row.updated_at = "2026-12-06T01:00:00Z";
  row.payload = { result: { knowledge: ["new evidence"] } };
  db.calls.length = 0;
  const next = await loadMinedPersona(PROJECT, OWNER, db.client);
  assert.ok(next.facts.includes("new evidence"));
  assert.equal(payloadReads(db), 1);
  assert.equal(rows.filter((r) => r.kind === "core_brain").length, 1);
});

test("cache reads and writes never borrow another owner or project's evidence", async () => {
  const rows = [mine("ours"), mine("foreign-owner", "owner-b"), mine("foreign-project", OWNER, "project-b"),
    { ...mine("foreign-cache", "owner-b"), kind: "core_brain", title: `core_brain:${PROJECT}`, payload: { version: 1, persona: { facts: ["private"] } } }];
  const db = database(rows), before = JSON.stringify(rows.slice(1));
  const result = await loadMinedPersona(PROJECT, OWNER, db.client);
  assert.ok(result.facts.includes("fact-ours"));
  assert.ok(!result.facts.some((f) => /foreign|private/.test(f)));
  assert.equal(JSON.stringify(rows.slice(1, 4)), before);
});

test("concurrent cold reads converge on one snapshot row", async () => {
  const rows = [mine("one")], db = database(rows);
  await Promise.all([loadMinedPersona(PROJECT, OWNER, db.client), loadMinedPersona(PROJECT, OWNER, db.client)]);
  assert.equal(rows.filter((r) => r.kind === "core_brain").length, 1);
});

test("an update during synthesis remains stale rather than being hidden by cache write time", async () => {
  const row = mine("one"), rows = [row], db = database(rows);
  db.setOnRead((columns) => {
    if (columns === "id,payload,updated_at") { row.updated_at = "2026-12-06T01:00:00Z"; row.payload = { result: { knowledge: ["concurrent evidence"] } }; db.setOnRead(undefined); }
  });
  await loadMinedPersona(PROJECT, OWNER, db.client);
  db.calls.length = 0;
  const result = await loadMinedPersona(PROJECT, OWNER, db.client);
  assert.equal(payloadReads(db), 1);
  assert.ok(result.facts.includes("concurrent evidence"));
});

test("legacy topic rows without project_id still invalidate the chat snapshot", async () => {
  const topic: Row = { id: "topics", user_id: OWNER, project_id: null, kind: "topics", title: `topics:${PROJECT}`,
    updated_at: "2026-12-06T00:00:00Z", payload: { version: 1, projectId: PROJECT, topics: [], filed: [] } };
  const rows = [mine("one"), topic], db = database(rows);
  await loadMinedPersona(PROJECT, OWNER, db.client);
  topic.updated_at = "2026-12-06T01:00:00Z";
  db.calls.length = 0;
  await loadMinedPersona(PROJECT, OWNER, db.client);
  assert.equal(payloadReads(db), 1);
});