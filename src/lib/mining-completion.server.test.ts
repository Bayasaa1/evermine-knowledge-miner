import { test } from "node:test";
import assert from "node:assert/strict";
import { createClient } from "@supabase/supabase-js";
import {
  completedSources,
  linkCompletedSource,
  withCompletedSources,
} from "./mining-completion.server";

const job = {
  id: "job",
  user_id: "owner",
  persona_id: "creator",
  project_id: "project",
  status: "running",
  updated_at: "lease",
  vault_id: null,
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
        if (url.pathname.endsWith("/rpc/mining_completed_sources")) {
          assert.equal(init?.method, "POST");
          const body = JSON.parse(String(init?.body));
          assert.equal(body.p_owner, job.user_id);
          assert.ok(body.p_urls.includes(job.source_url));
          if (mode === "offline")
            return Response.json({ message: "read failed" }, { status: 403 });
          return Response.json(
            mode === "partial" || body.p_project !== job.project_id || body.p_persona !== job.persona_id
              ? [] : [{ url: job.source_url, vault_id: "existing" }],
          );
        }
        assert.equal(q.get("user_id"), "eq.owner");
        assert.ok(url.pathname.endsWith("/mining_jobs"));
        assert.equal(init?.method, "PATCH");
        assert.equal(q.get("updated_at"), "eq.lease");
        assert.equal(q.get("status"), "eq.running");
        assert.equal(q.get("id"), "eq.job");
        if (mode === "offline") return new Response(null, { status: 204 });
        assert.equal(q.get("vault_id"), "is.null");
        assert.deepEqual(JSON.parse(String(init?.body)), {
          status: "done",
          vault_id: "existing",
          retry_after: null,
          last_error: null,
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
  assert.deepEqual(methods, ["POST", "PATCH"]);
});

test("partial results and missing project scope cannot match a finished Mind", async () => {
  const { db, methods } = fixture("partial");
  assert.equal(await linkCompletedSource(db, job), null);
  assert.equal(
    (await completedSources(db, { ...job, project_id: null }, [job.source_url])).size,
    0,
  );
  assert.deepEqual(methods, ["POST"]);
});

test("lookup errors and lost leases stop processing instead of permitting another AI call", async () => {
  const { db, methods } = fixture("offline");
  await assert.rejects(linkCompletedSource(db, job));
  assert.deepEqual(methods, ["POST", "PATCH"]);
  assert.equal(await linkCompletedSource(fixture("lost").db, job), "stale");
});

test("a queue poll restores completed display and leaves partial, upload and stored history untouched", async () => {
  const { db, methods } = fixture("complete");
  const item = {
    id: "a",
    sourceUrl: job.source_url,
    projectId: "project",
    personaId: "creator",
    status: "queued",
    nextIndex: 0,
    totalChunks: 5,
    vaultId: null,
    lastError: "old error",
  } as import("./mining-jobs").MiningJob;
  const rows = [
    item,
    { ...item, id: "b", sourceUrl: "unfinished" },
    { ...item, id: "c", sourceKind: "upload" },
    { ...item, id: "d", status: "done" as const },
  ];
  const result = await withCompletedSources(db, "owner", rows);
  assert.equal(result[0]?.status, "done");
  assert.equal(result[0]?.nextIndex, 5);
  assert.equal(result[0]?.vaultId, "existing");
  assert.equal(result[0]?.lastError, null);
  assert.equal(item.nextIndex, 0);
  assert.deepEqual(result.slice(1), rows.slice(1));
  assert.deepEqual(methods, ["POST"]);
});

test("an index miss costs one bounded RPC per owner, even for concurrent claims", async () => {
  for (const users of [1, 5, 10, 20]) {
    const queries: Record<string, unknown>[] = [];
    const db = createClient("https://example.invalid", "fixture", {
      auth: { persistSession: false, autoRefreshToken: false },
      global: { fetch: async (input, init) => {
        assert.ok(new URL(String(input)).pathname.endsWith("/rpc/mining_completed_sources"));
        queries.push(JSON.parse(String(init?.body)));
        return Response.json([]);
      } },
    });
    await Promise.all(Array.from({ length: users }, (_, i) =>
      completedSources(db, { ...job, user_id: "owner-" + i }, [job.source_url]),
    ));
    assert.equal(new Set(queries.map((q) => q["p_owner"])).size, users);
    assert.equal(queries.length, users);
    for (const q of queries) {
      assert.equal(q["p_project"], job.project_id);
      assert.equal(q["p_persona"], job.persona_id);
      assert.deepEqual(q["p_urls"], [job.source_url]);
    }
  }
});

test("large batches are deduplicated and limited to 40 URLs per RPC", async () => {
  const urls = Array.from({ length: 121 }, (_, i) => `source-${i}`);
  const batches: string[][] = [];
  const db = createClient("https://example.invalid", "fixture", {
    auth: { persistSession: false, autoRefreshToken: false },
    global: { fetch: async (_input, init) => {
      const batch = JSON.parse(String(init?.body)).p_urls as string[];
      batches.push(batch);
      return Response.json(batch.includes("source-120") ? [{ url: "source-120", vault_id: "final" }] : []);
    } },
  });
  const found = await completedSources(db, job, [...urls, urls[0]!]);
  assert.equal(found.get("source-120"), "final");
  assert.deepEqual(batches.map((b) => b.length), [40, 40, 40, 1]);
  assert.deepEqual(batches.flat(), urls);
});

test("missing or malformed success responses fail closed, never a confirmed miss", async () => {
  for (const body of [null, {}, [{ url: "unrelated", vault_id: "foreign" }], [{ url: job.source_url }],
    [{ url: job.source_url, vault_id: "first" }, { url: job.source_url, vault_id: "second" }]]) {
    const db = createClient("https://example.invalid", "fixture", {
      auth: { persistSession: false, autoRefreshToken: false },
      global: { fetch: async () => Response.json(body) },
    });
    await assert.rejects(completedSources(db, job, [job.source_url]));
  }
});

test("stopped and abandoned history never triggers an automatic vault scan", async () => {
  const { db, methods } = fixture("offline");
  const rows = ["stopped", "abandoned"].map(
    (status) =>
      ({
        status,
        projectId: "p",
        personaId: "c",
        sourceUrl: job.source_url,
      }) as import("./mining-jobs").MiningJob,
  );
  assert.deepEqual(await withCompletedSources(db, "owner", rows), rows);
  assert.deepEqual(methods, []);
});

test("another project or persona cannot claim the same owner's source", async () => {
  for (const different of [{ project_id: "other" }, { persona_id: "other" }]) {
    const { db, methods } = fixture("complete");
    assert.equal(await linkCompletedSource(db, { ...job, ...different }), null);
    assert.deepEqual(methods, ["POST"]);
  }
});
test("a timed-out lookup releases only its own lease without spending an AI attempt", async () => {
  const writes: { query: URLSearchParams; body: Record<string, unknown> }[] = [];
  const db = createClient("https://example.invalid", "fixture", {
    auth: { persistSession: false, autoRefreshToken: false },
    global: {
      fetch: async (input, init) => {
        if (init?.method === "PATCH") {
          writes.push({
            query: new URL(String(input)).searchParams,
            body: JSON.parse(String(init.body)),
          });
          return Response.json([]);
        }
        return Response.json({ code: "57014", message: "private database text" }, { status: 500 });
      },
    },
  });
  await assert.rejects(linkCompletedSource(db, job));
  assert.equal(writes.length, 1);
  const { query, body } = writes[0]!;
  for (const [field, value] of Object.entries({
    user_id: "owner",
    id: "job",
    status: "running",
    updated_at: "lease",
  }))
    assert.equal(query.get(field), "eq." + value);
  assert.deepEqual(Object.keys(body).sort(), ["last_error", "retry_after", "status"]);
  assert.equal(body["status"], "error");
  assert.ok(Date.parse(String(body["retry_after"])) > Date.now());
  assert.doesNotMatch(String(body["last_error"]), /private/);
});

test("polling keeps original progress when vault lookup fails", async () => {
  const { db, methods } = fixture("offline");
  const rows = [
    {
      status: "running",
      projectId: "p",
      personaId: "c",
      sourceUrl: job.source_url,
      nextIndex: 42,
    } as import("./mining-jobs").MiningJob,
  ];
  assert.deepEqual(await withCompletedSources(db, "owner", rows), rows);
  assert.deepEqual(methods, ["POST"]);
});
