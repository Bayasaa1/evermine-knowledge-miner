import postgres from 'postgres';
import { test } from 'node:test';
const url = process.env['SUPABASE_DB_URL'] || process.env['DATABASE_URL'];
// Only temporary rows are touched; the deployed claim function is cloned verbatim.
test('database claim contract: five distinct oldest users, lease safety and service-only access', { skip: !url, timeout: 30000 }, async () => {
if (!url) return;
const sql = postgres(url, { max: 2, connect_timeout: 8 });
try {
 await sql.begin(async tx => {
  await tx.unsafe(`CREATE TEMP TABLE mining_jobs(id uuid PRIMARY KEY DEFAULT gen_random_uuid(), user_id uuid NOT NULL, status text NOT NULL DEFAULT 'queued', source_kind text NOT NULL DEFAULT 'youtube', retry_after timestamptz, created_at timestamptz NOT NULL DEFAULT now(), queue_position int NOT NULL DEFAULT 0, updated_at timestamptz NOT NULL DEFAULT now()) ON COMMIT DROP`);
  const [fn] = await tx<{definition:string}[]>`SELECT pg_get_functiondef('public.claim_mining_jobs_batch(int,int)'::regprocedure) AS definition`;
  if (!fn) throw new Error('Claim function absent');
  await tx.unsafe(fn.definition.replace('public.claim_mining_jobs_batch', 'pg_temp.claim_mining_jobs_batch').replaceAll('public.mining_jobs', 'pg_temp.mining_jobs'));
  const users = Array.from({length:8},()=>crypto.randomUUID());
  const fixtures = users.flatMap((user_id, i) => [0,1].map(offset => ({ user_id, created_at: new Date(Date.now() - (8-i)*60000 + offset) })));
  await tx`INSERT INTO pg_temp.mining_jobs ${tx(fixtures, 'user_id', 'created_at')}`;
  const first = await tx`SELECT c.id,c.updated_at,j.user_id FROM pg_temp.claim_mining_jobs_batch(5,6) c JOIN pg_temp.mining_jobs j ON j.id=c.id`;
  if (first.length!==5 || new Set(first.map(r=>r['user_id'])).size!==5) throw new Error('Not five distinct users');
  if (JSON.stringify(first.map(r=>r['user_id']))!==JSON.stringify(users.slice(0,5))) throw new Error('Not oldest first');
  const second = await tx`SELECT c.id,j.user_id FROM pg_temp.claim_mining_jobs_batch(5,6) c JOIN pg_temp.mining_jobs j ON j.id=c.id`;
  if (second.length!==3 || second.some(r=>first.some(f=>f['user_id']===r['user_id']))) throw new Error('Fresh user leases overlapped');
  const third = await tx`SELECT * FROM pg_temp.claim_mining_jobs_batch(5,6)`;
  if(third.length!==0) throw new Error('Fresh leases reclaimed');
  await tx`TRUNCATE pg_temp.mining_jobs`;
  const protectedUser=crypto.randomUUID();
  await tx`INSERT INTO pg_temp.mining_jobs(user_id,status,source_kind,retry_after,updated_at) VALUES
   (${crypto.randomUUID()},'paused_user','youtube',null,now()),
   (${crypto.randomUUID()},'stopped','youtube',null,now()),
   (${crypto.randomUUID()},'queued','upload',null,now()),
   (${crypto.randomUUID()},'paused_quota','youtube',now()+interval '1 hour',now()),
   (${protectedUser},'running','youtube',null,now()),
   (${protectedUser},'queued','youtube',null,now()),
   (${crypto.randomUUID()},'running','youtube',null,now()-interval '7 minutes')`;
  const stale = await tx`SELECT c.id,j.status,j.updated_at FROM pg_temp.claim_mining_jobs_batch(5,6) c JOIN pg_temp.mining_jobs j ON j.id=c.id`;
  if(stale.length!==1 || stale[0]?.['status']!=='running') throw new Error('Exclusion or stale recovery broken');
  const permissions = await tx`SELECT has_function_privilege('authenticated','public.claim_mining_jobs_batch(int,int)','EXECUTE') AS authenticated, has_function_privilege('anon','public.claim_mining_jobs_batch(int,int)','EXECUTE') AS anon, has_function_privilege('service_role','public.claim_mining_jobs_batch(int,int)','EXECUTE') AS service`;
  if(permissions[0]?.['authenticated'] || permissions[0]?.['anon'] || !permissions[0]?.['service']) throw new Error('Wrong claim permissions');
  console.log('PASS: actual claim function in isolated temporary rows: five distinct users, oldest first, fresh leases, stale recovery, upload/pause/stop/quota exclusion, service-only privileges.');
 });
} finally { await sql.end(); }
});
