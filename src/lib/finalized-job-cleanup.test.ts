import { test } from "node:test";
import assert from "node:assert/strict";
import type { SupabaseClient } from "@supabase/supabase-js";
import { clearFinalizedJobResults } from "./finalized-job-cleanup.server";
import { packMiningCheckpoints, unpackMiningCheckpoints } from "./mining-checkpoint-archive";
import { loadMiningCheckpoints } from "./mining-checkpoints.server";

test("cleanup removes only the finished owner's durably linked job results", async () => {
  const rows = [
    { id: "job", user_id: "owner", status: "done", vault_id: "vault", results: [1] },
    { id: "job", user_id: "owner", status: "queued", vault_id: "vault", results: [2] },
    { id: "job", user_id: "owner", status: "done", vault_id: null, results: [3] },
    { id: "job", user_id: "foreign", status: "done", vault_id: "vault", results: [4] },
    { id: "other", user_id: "owner", status: "done", vault_id: "vault", results: [5] },
  ];
  const admin = { from(table: string) {
    assert.equal(table, "mining_jobs");
    const filters: [string, unknown][] = [];
    let values: { results: number[] } = { results: [99] };
    const query = {
      update(value: { results: number[] }) { values = value; return query; },
      eq(key: string, value: unknown) { filters.push([key, value]); return query; },
      then(resolve: (result: { error: null }) => unknown) {
        for (const row of rows) if (filters.every(([key, value]) => (row as Record<string, unknown>)[key] === value)) Object.assign(row, values);
        return Promise.resolve({ error: null }).then(resolve);
      },
    };
    return query;
  } } as unknown as SupabaseClient;
  await clearFinalizedJobResults(admin, "job", "owner", "vault");
  assert.deepEqual(rows.map(row => row.results), [[], [2], [3], [4], [5]]);
});

test("compressed archive preserves every checkpoint, window, Unicode and repair marker losslessly", () => {
  const results = Array.from({ length: 20 }, (_, i) => ({ window: { start: i * 300, end: (i + 1) * 300 },
    journal: [{ kind: "speech", text: "Монгол 한국어 terminal output\n".repeat(50) }], autoRepaired: i === 2 }));
  const archive = packMiningCheckpoints(results);
  assert.deepEqual(unpackMiningCheckpoints(archive), results);
  assert.ok(archive.data.length < JSON.stringify(results).length / 2);
  assert.throws(() => unpackMiningCheckpoints({ encoding: "gzip-base64", data: "broken" }));
});

test("repair rehydrates archived results only from the owner's exact vault", async () => {
  const results = [{ transcript: [{ timestamp: "00:03", speech: "unchanged" }], window: { start: 0, end: 300 } }];
  const filters: [string, unknown][] = [];
  const query = {
    select(value: string) { assert.equal(value, "payload->checkpointArchive"); return query; },
    eq(key: string, value: unknown) { filters.push([key, value]); return query; },
    async maybeSingle() { return { data: { checkpointArchive: packMiningCheckpoints(results) }, error: null }; },
  };
  const admin = { from: () => query } as unknown as SupabaseClient;
  assert.deepEqual(await loadMiningCheckpoints(admin, { results: [], user_id: "owner", vault_id: "vault" }), results);
  assert.deepEqual(filters, [["id", "vault"], ["user_id", "owner"], ["kind", "mine"]]);
  filters.length = 0;
  assert.deepEqual(await loadMiningCheckpoints(admin, { results, user_id: "owner", vault_id: "vault" }), results);
  assert.equal(filters.length, 0, "unfinished results never read an archive");
});