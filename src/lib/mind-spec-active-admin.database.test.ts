import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";

const migration = readFileSync(
  new URL("../../drizzle/migrations/0078_require_active_admin_for_mind_specs.sql", import.meta.url),
  "utf8",
);

test("only active administrators can bypass Mind-spec ownership", () => {
  const definition = migration.match(/CREATE OR REPLACE FUNCTION public\.validate_mind_spec_owner\(\)[\s\S]*?\$\$;/)?.[0] ?? "";
  assert.match(
    definition,
    /public\.has_role\(auth\.uid\(\), 'admin'::app_role\) AND NOT public\.is_banned\(auth\.uid\(\)\)/,
  );
  assert.match(definition, /public\.mind_owner_id\(NEW\.mind_id\) IS DISTINCT FROM NEW\.user_id/);
});
