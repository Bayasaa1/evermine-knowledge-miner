import test from "node:test";
import assert from "node:assert/strict";
import { auditRoute, secret, missingRls } from "./security-scan.mjs";

test("credential patterns and JWT role classification use synthetic input only", () => {
  for (const prefix of ["sk-", "sbp_", "cfut_", "sb_secret_", "CLOUDFLARE_API_TOKEN="]) {
    assert.equal(secret(prefix + "x".repeat(42)), true);
  }
  const example = (role) =>
    [
      Buffer.from(JSON.stringify({ alg: "none" })).toString("base64url"),
      Buffer.from(JSON.stringify({ role })).toString("base64url"),
      "fixture",
    ].join(".");
  assert.equal(secret(example("service_role")), true);
  assert.equal(secret(example("anon")), false);
  assert.equal(secret("process.env.CLOUDFLARE_API_TOKEN"), false);
});
test("require an enforced guard on every protected method, including cron", () => {
  const route = (url, methods) =>
    auditRoute(
      "api.ts",
      `import { guardApi } from "@/lib/api-guard.server";
 export const Route=createFileRoute("${url}")({server:{handlers:{${methods}}}})`,
    );
  const safe =
    'GET:async({request})=>{const auth=await guardApi(request,"test"); if(auth instanceof Response)return auth; return work();}';
  assert.deepEqual(route("/api/example", safe), []);
  assert.deepEqual(route("/api/example", safe + ",POST:()=>work()"), ["POST"]);
  assert.deepEqual(route("/api/public/cron/task", "POST:()=>work()"), ["POST"]);
  assert.deepEqual(route("/api/example", "GET:()=>{ /* guardApi(request) */ return work()}"), [
    "GET",
  ]);
  assert.deepEqual(route("/api/example", safe.replace("return auth", "return work()")), ["GET"]);
  assert.deepEqual(route("/api/public/ping", "GET:()=>work(),POST:()=>work()"), ["POST"]);
});
test("RLS audit handles quoted public names and later ALTER statements", () => {
  const sql =
    'CREATE TABLE IF NOT EXISTS public."records" (id int); -- ALTER TABLE records ENABLE ROW LEVEL SECURITY;';
  assert.equal(missingRls(sql), 1);
  assert.equal(missingRls(sql + "\nALTER TABLE ONLY records ENABLE ROW LEVEL SECURITY;"), 0);
  assert.equal(missingRls(sql + "\nALTER TABLE other.records ENABLE ROW LEVEL SECURITY;"), 1);
});
