import postgres from "postgres";
import assert from "node:assert/strict";
import { test } from "node:test";

const url = process.env['SUPABASE_DB_URL'] || process.env['DATABASE_URL'];
test("mining job writes require an unsuspended owner without restricting reads", { skip: !url, timeout: 30000 }, async () => {
  if (!url) return;
  const sql = postgres(url, { max: 1, connect_timeout: 8 });
  try {
    const policies = await sql`SELECT cmd,permissive,roles,qual,with_check FROM pg_policies WHERE schemaname='public' AND tablename='mining_jobs' AND permissive='RESTRICTIVE' ORDER BY cmd`;
    assert.deepEqual(policies.map(p => p['cmd']), ["INSERT", "UPDATE"]);
    for (const policy of policies) {
      assert.deepEqual(policy['roles'], ["authenticated"]);
      assert.match(String(policy['with_check']), /auth\.uid\(\) = user_id.*NOT is_banned\(auth\.uid\(\)\)/);
    }
    assert.match(String(policies[1]?.['qual']), /auth\.uid\(\) = user_id.*NOT is_banned\(auth\.uid\(\)\)/);
  } finally { await sql.end(); }
});