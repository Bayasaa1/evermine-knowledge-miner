import { test } from "node:test";
import assert from "node:assert/strict";
import { createClient } from "@supabase/supabase-js";
import { completedSources, linkCompletedSource, withCompletedSources } from "./mining-completion.server";

const job = {
  id: "job", user_id: "owner", persona_id: "creator", project_id: "project",
  status: "running", updated_at: "lease", vault_id: null,
  source_url: "https://www.youtube.com/watch?v=abcdefghijk",
};

function fixture(mode: "complete" | "partial" | "lost" | "offline") {
  const methods: string[] = [];
  const db = createClient("https://example.invalid", "fixture", {
    auth: { persistSession: false, autoRefreshToken: false },
    global: {
      fetch: async (input, init) => {
        const url = new URL(String(input));
        const q = url.searchParams;
        methods.push(init?.method ?? "GET");
        assert.equal(q.get("user_id"), "eq.owner");
        if (url.pathname.endsWith("/mind_vaults")) {
          assert.equal(init?.method, "GET");
          assert.equal(q.get("project_id"), "eq.project");
          assert.equal(q.get("persona_id"), "eq.creator");
          assert.equal(q.get("kind"), "eq.mine");
          assert.equal(q.get("payload->>status"), "eq.mined");
          assert.equal(q.get("payload->>result"), "not.is.null");
          assert.ok(q.get("payload->source->>url")?.includes(job.source_url));
          if (mode === "offline") return Response.json({ message: "read failed" }, { status: 403 });
          return Response.json(mode === "partial" ? [] : [{ id: "existing", url: job.source_url }]);
        }
        assert.ok(url.pathname.endsWith("/mining_jobs"));
        assert.equal(init?.method, "PATCH");
        assert.equal(q.get("updated_at"), "eq.lease");
        assert.equal(q.get("status"), "eq.running");
        assert.equal(q.get("id"), "eq.job");
        assert.equal(q.get("vault_id"), "is.null");
        assert.deepEqual(JSON.parse(String(init?.body)), {
          status: "done", vault_id: "existing", retry_after: null, last_error: null,
        });
        return Response.json(mode === "lost" ? [] : [{ updated_at: "saved" }]);
      },
    },
  });
  return { db, methods };
}

test("restores only queue metadata for an exact completed Mind with no inline checkpoint", async () => {
  const { db, methods } = fixture("complete");
  assert.deepEqual(await linkCompletedSource(db, job), { vaultId: "existing", updatedAt: "saved" });
  assert.deepEqual(methods, ["GET", "PATCH"]);
});

test("partial results and missing project scope cannot match a finished Mind", async () => {
  const { db, methods } = fixture("partial");
  assert.equal(await linkCompletedSource(db, job), null);
  assert.equal((await completedSources(db, { ...job, project_id: null }, [job.source_url])).size, 0);
  assert.deepEqual(methods, ["GET"]);
});

test("lookup errors and lost leases stop processing instead of permitting another AI call", async () => {
  const { db, methods } = fixture("offline");
  await assert.rejects(linkCompletedSource(db, job));
  assert.deepEqual(methods, ["GET"]);
  assert.equal(await linkCompletedSource(fixture("lost").db, job), "stale");
});

test("a queue poll restores completed display and leaves partial, upload and stored history untouched", async () => {
  const { db, methods } = fixture("complete");
  const item = {
    id: "a", sourceUrl: job.source_url, projectId: "project", personaId: "creator",
    status: "queued", nextIndex: 0, totalChunks: 5, vaultId: null, lastError: "old error",
  } as import("./mining-jobs").MiningJob;
  const rows = [item, { ...item, id: "b", sourceUrl: "unfinished" },
    { ...item, id: "c", sourceKind: "upload" }, { ...item, id: "d", status: "done" as const }];
  const result = await withCompletedSources(db, "owner", rows);
  assert.equal(result[0]?.status, "done");
  assert.equal(result[0]?.nextIndex, 5);
  assert.equal(result[0]?.vaultId, "existing");
  assert.equal(result[0]?.lastError, null);
  assert.equal(item.nextIndex, 0);
  assert.deepEqual(result.slice(1), rows.slice(1));
  assert.deepEqual(methods, ["GET"]);
});
