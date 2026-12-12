import postgres from "postgres";
import { test } from "node:test";
import assert from "node:assert/strict";
const url = process.env['SUPABASE_DB_URL'] || process.env['DATABASE_URL'];
test("payment intents and subscriptions cannot be created or confirmed by browser roles", { skip: !url }, async () => {
  if (!url) return;
  const sql = postgres(url, { max: 1, connect_timeout: 8 });
  try {
    const [row] = await sql`SELECT has_table_privilege('authenticated','public.crypto_payment_intents','INSERT') AS intents_insert, has_table_privilege('authenticated','public.crypto_payment_intents','UPDATE') AS intents_update, has_table_privilege('authenticated','public.subscriptions','INSERT') AS subscriptions_insert,has_table_privilege('authenticated','public.subscriptions','UPDATE') AS subscriptions_update,has_function_privilege('authenticated','public.confirm_crypto_intent(uuid,text,timestamp with time zone)','EXECUTE') AS confirm,has_function_privilege('anon','public.confirm_crypto_intent(uuid,text,timestamp with time zone)','EXECUTE') AS anon_confirm,has_function_privilege('service_role','public.confirm_crypto_intent(uuid,text,timestamp with time zone)','EXECUTE') AS trusted_confirm`;
    assert.ok(row);
    for (const key of ['intents_insert','intents_update','subscriptions_insert','subscriptions_update','confirm','anon_confirm']) assert.equal(row[key],false);
    assert.equal(row['trusted_confirm'],true);
    const policies = await sql`SELECT tablename,cmd,qual,with_check FROM pg_policies WHERE schemaname='public' AND tablename IN ('creator_wallets','crypto_payment_intents','subscriptions')`;
    assert.match(String(policies.find(p=>p['tablename']==='crypto_payment_intents')?.['qual']),/buyer_id.*auth.uid.*creator_id/s);
    assert.match(String(policies.find(p=>p['tablename']==='creator_wallets'&&p['cmd']==='UPDATE')?.['with_check']),/user_id.*auth.uid/s);
  } finally { await sql.end(); }
});
test("database enforces unique tx hashes and pending fingerprints with atomic confirmation", { skip: !url }, async () => {
  if (!url) return;
  const sql = postgres(url,{max:1,connect_timeout:8});
  try {
    const indexes = await sql`SELECT indexdef FROM pg_indexes WHERE schemaname='public' AND tablename='crypto_payment_intents'`;
    assert.ok(indexes.some(i=>/UNIQUE.*\(tx_hash\)/.test(String(i['indexdef']))));
    assert.ok(indexes.some(i=>/UNIQUE.*network, recipient_address, expected_token_amount.*pending/.test(String(i['indexdef']))));
    const [row]=await sql`SELECT pg_get_functiondef('public.confirm_crypto_intent(uuid,text,timestamp with time zone)'::regprocedure) AS definition`;
    assert.ok(row); assert.match(String(row['definition']),/FOR UPDATE/); assert.match(String(row['definition']),/interval '30 days'/i); assert.match(String(row['definition']),/pg_advisory_xact_lock/);
  } finally {await sql.end();}
});
test("live allocation/confirmation functions prevent replay and renew exactly once on isolated rows", { skip: !url, timeout: 30000 }, async () => {
  if (!url) return;
  const sql = postgres(url, { max: 1, connect_timeout: 8 });
  try {
    await sql.begin(async tx => {
      for (const table of ['crypto_payment_intents','subscriptions','mind_purchases']) await tx.unsafe(`CREATE TEMP TABLE ${table} (LIKE public.${table} INCLUDING DEFAULTS INCLUDING CONSTRAINTS INCLUDING INDEXES) ON COMMIT DROP`);
      for (const signature of ['allocate_crypto_intent(uuid,uuid,text,uuid,text,text,numeric,numeric)', 'confirm_crypto_intent(uuid,text,timestamp with time zone)']) {
        const [row] = await tx`SELECT pg_get_functiondef(${`public.${signature}`}::regprocedure) AS definition`;
        assert.ok(row);
        let definition = String(row['definition']);
        for (const name of ['allocate_crypto_intent','confirm_crypto_intent','crypto_payment_intents','subscriptions','mind_purchases']) definition = definition.replaceAll(`public.${name}`,`pg_temp.${name}`);
        await tx.unsafe(definition);
      }
      const buyer = crypto.randomUUID(), creator = crypto.randomUUID(), target = crypto.randomUUID();
      const address = '0x'+'a'.repeat(40);
      const [first] = await tx`SELECT * FROM pg_temp.allocate_crypto_intent(${buyer}::uuid,${creator}::uuid,'project',${target}::uuid,'USDC_BASE',${address},5,5)`;
      assert.ok(first); assert.equal(Number(first['expected_token_amount']),5.0001);
      assert.equal(Date.parse(String(first['expires_at']))-Date.parse(String(first['created_at'])),900000);
      const [other] = await tx`SELECT * FROM pg_temp.allocate_crypto_intent(${crypto.randomUUID()}::uuid,${creator}::uuid,'project',${target}::uuid,'USDC_BASE',${address},5,5)`;
      assert.ok(other); assert.equal(Number(other['expected_token_amount']),5.0002);
      const hash = '0x'+'1'.repeat(64);
      const [confirmed] = await tx`SELECT * FROM pg_temp.confirm_crypto_intent(${first['id']}::uuid,${hash},now())`;
      assert.ok(confirmed);
      const [clock] = await tx`SELECT now() AS at`; assert.ok(clock);
      assert.equal(Date.parse(String(confirmed['expires_at']))-Date.parse(String(clock['at'])),2592000000);
      const [again] = await tx`SELECT * FROM pg_temp.confirm_crypto_intent(${first['id']}::uuid,${hash},now())`;
      assert.equal(String(again?.['expires_at']),String(confirmed['expires_at']));
      await assert.rejects(tx.savepoint(async sp => { await sp`SELECT * FROM pg_temp.confirm_crypto_intent(${other['id']}::uuid,${hash},now())`; }), /unique|duplicate/i);
      const [untouched] = await tx`SELECT status FROM pg_temp.crypto_payment_intents WHERE id=${other['id']}`;
      assert.equal(untouched?.['status'],'pending');
      const [second] = await tx`SELECT * FROM pg_temp.allocate_crypto_intent(${buyer}::uuid,${creator}::uuid,'project',${target}::uuid,'USDC_BASE',${address},5,5)`;
      assert.ok(second);
      const [renewed] = await tx`SELECT * FROM pg_temp.confirm_crypto_intent(${second['id']}::uuid,${'0x'+'2'.repeat(64)},now())`;
      assert.equal(Date.parse(String(renewed?.['expires_at']))-Date.parse(String(confirmed['expires_at'])),2592000000);
      const [purchase] = await tx`SELECT expires_at,payment_intent_id FROM pg_temp.mind_purchases WHERE user_id=${buyer}::uuid`;
      assert.equal(String(purchase?.['expires_at']),String(renewed?.['expires_at']));
      assert.equal(purchase?.['payment_intent_id'],second['id']);
      await assert.rejects(tx.savepoint(async sp => { await sp`SELECT * FROM pg_temp.confirm_crypto_intent(${other['id']}::uuid,${'0x'+'3'.repeat(64)},now()-interval '1 minute')`; }),/invalid_payment/);
    });
  } finally { await sql.end(); }
});
