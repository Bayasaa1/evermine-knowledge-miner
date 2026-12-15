import assert from "node:assert/strict";
import { test } from "node:test";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/integrations/supabase/types";
import { readRobotPackagePrice } from "./robot-package-access.server";

const ID = "22222222-2222-4222-8222-222222222222";
function database(expectedTable: string, data: Record<string, unknown> | null, error: Error | null = null) {
  return { from(table: string) {
    assert.equal(table, expectedTable);
    const query = {
      select() { return query; },
      eq() { return query; },
      async maybeSingle() { return { data, error }; },
    };
    return query;
  } } as unknown as SupabaseClient<Database>;
}

test("paid persona robot packages require the existing purchase entitlement", async () => {
  assert.equal(await readRobotPackagePrice(database("creator_personas", { price: 7 }), `persona:${ID}`), 7);
});

test("free personas and legacy catalog packages stay publicly downloadable", async () => {
  assert.equal(await readRobotPackagePrice(database("creator_personas", { price: 0 }), `persona:${ID}`), 0);
  assert.equal(await readRobotPackagePrice(database("unused", null), "mind_horsemaster"), 0);
});

test("project package pricing keeps its existing plan-tier behavior", async () => {
  assert.equal(await readRobotPackagePrice(database("projects", { price: 0, plan_tiers: { enabled: true } }), `project:${ID}`), 1);
});

test("pricing lookup failures cannot turn a paid package into a free download", async () => {
  await assert.rejects(
    readRobotPackagePrice(database("creator_personas", null, new Error("unavailable")), `persona:${ID}`),
    /Mind pricing unavailable/,
  );
});
