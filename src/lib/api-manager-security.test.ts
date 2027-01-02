import {test} from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
const keyHandlers=readFileSync("src/lib/user-ai-keys.functions.ts","utf8");
const privileges=readFileSync("supabase/migrations/20270102064500_api_connection_private_columns.sql","utf8");
const budgets=readFileSync("supabase/migrations/20270102064300_api_monthly_key_usage.sql","utf8");
test("key secret is not part of the authenticated metadata grant; key handlers use owner scope",()=>{
 const grant=privileges.match(/grant select \(([^)]+)\) on public\.user_ai_keys to authenticated/i)?.[1];assert.ok(grant);assert.ok(!grant.includes("api_key"));assert.match(privileges,/revoke select\(api_key\)/i);assert.match(privileges,/grant select, insert, update, delete on public\.user_ai_keys to service_role/i);
 assert.match(keyHandlers,/inspectSavedAiConnection[\s\S]*?\.eq\("user_id",context\.userId\)\.eq\("id",data\.id\)/);
 assert.match(keyHandlers,/delete\(\)\.eq\("user_id",context\.userId\)\.eq\("id",data\.id\)/);
 assert.match(keyHandlers,/tail: row\.api_key\.slice\(-4\)/);
});
test("budget RPC is invoker-only and scope validated, without writes or key material",()=>{
 assert.match(budgets,/security invoker/i);assert.match(budgets,/auth\.uid\(\) is distinct from p_owner/i);assert.match(budgets,/k\.user_id=p_owner/);assert.doesNotMatch(budgets,/\b(?:delete from|update public|insert into)\b/i);
});
