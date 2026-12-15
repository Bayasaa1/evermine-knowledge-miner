import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";

const migration = readFileSync(new URL("../../drizzle/migrations/0076_active_admin_security_reads.sql", import.meta.url), "utf8");

test("security activity and mining control policies reject suspended administrators", () => {
  for (const policy of ["Admins read the activity log", "Admins read mining control"]) {
    const definition = migration.match(new RegExp(`CREATE POLICY "${policy}"[\\s\\S]*?;`))?.[0] ?? "";
    assert.match(definition, /FOR SELECT TO authenticated/);
    assert.match(definition, /public\.has_role\(auth\.uid\(\), 'admin'::public\.app_role\)/);
    assert.match(definition, /NOT public\.is_banned\(auth\.uid\(\)\)/);
  }
});

test("mining status function independently requires an active administrator", () => {
  const definition = migration.match(/CREATE OR REPLACE FUNCTION public\.get_mining_status\(\)[\s\S]*?\$\$;/)?.[0] ?? "";
  assert.match(definition, /SECURITY DEFINER/);
  assert.match(definition, /public\.has_role\(auth\.uid\(\), 'admin'::public\.app_role\)/);
  assert.match(definition, /NOT public\.is_banned\(auth\.uid\(\)\)/);
  assert.match(migration, /REVOKE ALL ON FUNCTION public\.get_mining_status\(\) FROM PUBLIC, anon/);
});
