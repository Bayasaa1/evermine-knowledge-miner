import { test } from "node:test";
import assert from "node:assert/strict";
import type { SupabaseClient } from "@supabase/supabase-js";
import { canChatWithMind } from "./mind-chat-access.server";

const PROJECT = "11111111-1111-4111-8111-111111111111";
const PERSONA = "22222222-2222-4222-8222-222222222222";
type Row = Record<string, unknown>;
function database(projects: Row[] = [], purchases: Row[] = [], fail = false, personas: Row[] = [], subscriptions: Row[] = []) {
  return { from(table: string) {
    const filters: [string, unknown][] = [];
    const query = {
      select() { return query; },
      eq(key: string, value: unknown) { filters.push([key, value]); return query; },
      async maybeSingle() { const r = execute(); return { ...r, data: r.data[0] ?? null }; },
      then(resolve: (value: ReturnType<typeof execute>) => unknown) { return Promise.resolve(execute()).then(resolve); },
    };
    function execute() {
      if (table === "mind_purchases") assert.ok(filters.some(([key, value]) => key === "user_id" && value === "viewer"));
      const rows = table === "projects" ? projects : table === "creator_personas" ? personas : table === "subscriptions" ? subscriptions : purchases;
      return { data: rows.filter(row => filters.every(([key, value]) => row[key] === value)), error: fail ? new Error("Unavailable") : null };
    }
    return query;
  } } as unknown as SupabaseClient;
}
const project = (chat_access = "subscribers", user_id = "owner"): Row => ({ id: PROJECT, persona_id: PERSONA, user_id, published: true, chat_access });
const purchase = (mind_id: string, expires_at: string | null = null, user_id = "viewer"): Row => ({ id: "purchase", mind_id, expires_at, user_id });

test("paid catalog Mind rejects missing, expired, or another user's purchase", async () => {
  for (const rows of [[], [purchase("mind_horsemaster", "2000-01-01")], [purchase("mind_horsemaster", null, "other")]]) {
    assert.equal(await canChatWithMind(database([], rows), "viewer", "mind_horsemaster"), false);
  }
  assert.equal(await canChatWithMind(database([], [purchase("mind_horsemaster")]), "viewer", "mind_horsemaster"), true);
});
test("subscriber project permits only its owner or active purchaser", async () => {
  assert.equal(await canChatWithMind(database([project()]), "viewer", `project:${PROJECT}`), false);
  assert.equal(await canChatWithMind(database([project("subscribers", "viewer")]), "viewer", `project:${PROJECT}`), true);
  assert.equal(await canChatWithMind(database([project()], [purchase(`project:${PROJECT}`)]), "viewer", `project:${PROJECT}`), true);
  assert.equal(await canChatWithMind(database([project("open")]), "viewer", `project:${PROJECT}`), true);
});
test("persona alias cannot unlock subscriber-only project knowledge", async () => {
  assert.equal(await canChatWithMind(database([project()], [purchase(`persona:${PERSONA}`)]), "viewer", `persona:${PERSONA}`), false);
  assert.equal(await canChatWithMind(database([project()], [purchase(`project:${PROJECT}`)]), "viewer", `persona:${PERSONA}`), true);
  const second = { ...project(), id: "33333333-3333-4333-8333-333333333333" };
  assert.equal(await canChatWithMind(database([project(), second], [purchase(`project:${PROJECT}`)]), "viewer", `persona:${PERSONA}`), false);
});
test("missing, unpublished and unavailable projects fail closed", async () => {
  assert.equal(await canChatWithMind(database(), "viewer", `project:${PROJECT}`), false);
  assert.equal(await canChatWithMind(database([{ ...project(), published: false }]), "viewer", `project:${PROJECT}`), false);
  assert.equal(await canChatWithMind(database([project("open")], [], true), "viewer", `project:${PROJECT}`), false);
  assert.equal(await canChatWithMind(database([], [purchase("mind_horsemaster")], true), "viewer", "mind_horsemaster"), false);
});
test("paid persona requires a current verified persona subscription without changing legacy project grants", async () => {
  const persona = { id: PERSONA, user_id: "owner", price: 5 };
  const subscription = { id: "confirmed", user_id: "viewer", target_type: "persona", target_id: PERSONA, expires_at: "2099-01-01" };
  assert.equal(await canChatWithMind(database([project()], [], false, [persona]), "viewer", `persona:${PERSONA}`), false);
  assert.equal(await canChatWithMind(database([project()], [], false, [persona], [{ ...subscription, expires_at: "2000-01-01" }]), "viewer", `persona:${PERSONA}`), false);
  assert.equal(await canChatWithMind(database([project()], [], false, [persona], [subscription]), "viewer", `persona:${PERSONA}`), true);
});
