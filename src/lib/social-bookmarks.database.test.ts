import postgres from "postgres";
import test from "node:test";
import assert from "node:assert/strict";
const url = process.env['SUPABASE_DB_URL'] || process.env['DATABASE_URL'];
test("bookmarks grant only owner-scoped read, insert and delete", { skip: !url }, async () => {
  if (!url) return;
  const sql = postgres(url, { max: 1, connect_timeout: 8 });
  try {
    const [table] = await sql`SELECT relrowsecurity FROM pg_class WHERE oid='public.social_bookmarks'::regclass`;
    assert.equal(table?.['relrowsecurity'], true);
    const policies = await sql`SELECT cmd,roles,qual,with_check FROM pg_policies WHERE schemaname='public' AND tablename='social_bookmarks'`;
    assert.equal(policies.length, 3);
    for (const policy of policies) {
      assert.deepEqual(policy['roles'], ['authenticated']);
      assert.match(String(policy['qual'] ?? policy['with_check']), /auth\.uid\(\).*user_id/);
    }
    const [privileges] = await sql`SELECT has_table_privilege('anon','public.social_bookmarks','SELECT') AS anon, has_table_privilege('authenticated','public.social_bookmarks','SELECT') AS owner_read, has_table_privilege('authenticated','public.social_bookmarks','INSERT') AS owner_insert, has_table_privilege('authenticated','public.social_bookmarks','DELETE') AS owner_delete`;
    assert.equal(privileges?.['anon'], false);
    assert.equal(privileges?.['owner_read'], true);
    assert.equal(privileges?.['owner_insert'], true);
    assert.equal(privileges?.['owner_delete'], true);
  } finally { await sql.end(); }
});
