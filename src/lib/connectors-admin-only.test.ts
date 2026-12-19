import { test } from "node:test";
import assert from "node:assert/strict";
import {
  CONNECTOR_ADMIN_ONLY,
  canUseExternalConnectors,
  createUserConnector,
  listConnectorsForExecution,
  updateUserConnector,
} from "./connectors-db.server";

const id = "11111111-1111-4111-8111-111111111111";
const row = { id, user_id: id, endpoint_url: "https://example.org/", kind: "webhook", enabled: true };

function database(admin: boolean, banned: boolean) {
  let tableReads = 0;
  const q = {
    from() {
      tableReads++;
      return q;
    },
    select: () => q,
    eq: () => q,
    insert: () => q,
    update: () => q,
    order: () => ({ data: [row] }),
    single: () => ({ data: row }),
    maybeSingle: () => ({ data: row }),
    rpc: (fn: string) => ({ data: fn === "has_role" ? admin : banned, error: null }),
  };
  return { db: async () => q as never, tableReads: () => tableReads };
}

test("only an active administrator may use external connectors", async () => {
  assert.equal(await canUseExternalConnectors(id, database(true, false).db), true);
  assert.equal(await canUseExternalConnectors(id, database(false, false).db), false);
  assert.equal(await canUseExternalConnectors(id, database(true, true).db), false);
  const broken = async () => ({ rpc: () => ({ data: null, error: { message: "x" } }) }) as never;
  assert.equal(await canUseExternalConnectors(id, broken), false);
});

test("other users cannot save, change or run an outside endpoint", async () => {
  for (const q of [database(false, false), database(true, true)]) {
    const input = { kind: "webhook" as const, name: "Hook", endpointUrl: row.endpoint_url };
    await assert.rejects(createUserConnector(id, input, q.db), { message: CONNECTOR_ADMIN_ONLY });
    await assert.rejects(updateUserConnector(id, { id, name: "New" }, q.db), {
      message: CONNECTOR_ADMIN_ONLY,
    });
    // A row written straight to the table must still never be executed.
    assert.deepEqual(await listConnectorsForExecution(id, undefined, q.db), []);
    assert.equal(q.tableReads(), 0);
  }
  assert.equal((await listConnectorsForExecution(id, undefined, database(true, false).db)).length, 1);
});
