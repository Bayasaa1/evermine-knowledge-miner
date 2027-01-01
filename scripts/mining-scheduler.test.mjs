import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

test("workspace has a single driver independent of pill visibility and council",()=>{
 const nav=readFileSync("src/components/bottom-nav.tsx","utf8");
 assert.match(nav,/^\s*<MiningAutoResume \/>$/m);
 assert.doesNotMatch(readFileSync("src/components/mining-status-pill.tsx","utf8"),/MiningAutoResume/);
});
test("scheduler fails closed without a dedicated secret and never forwards credentials on redirects", async()=>{
 const {tick}=await import("../workers/mining/scheduler.mjs");
 let calls=0;
 const send=async(url,opts)=>{
  calls++;
  assert.equal(url,"https://evermind.pages.dev/api/public/cron/resume-mining");
  assert.equal(opts.redirect,"error");
  assert.equal(opts.method,"POST");
  assert.equal(opts.headers.Authorization,"Bearer fixture");
  return Response.json({ok:true});
 };
 await assert.rejects(tick({},send),/CONFIG/);
 assert.equal(calls,0);
 await tick({MINING_CRON_SECRET:"fixture"},send);
 assert.equal(calls,1);
 await assert.rejects(tick({MINING_CRON_SECRET:"fixture"},async()=>new Response("sensitive",{status:401})),/^Error: MINING_HTTP_401$/);
});
