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
        assert.equal(q.get("user_id"), "eq.owner");
        if (url.pathname.endsWith("/mind_vaults")) {
          assert.equal(init?.method, "GET");
          if (!q.has("id")) {
            assert.equal(q.get("select"), "id");
            assert.ok(q.get("payload->source->>url")?.includes(job.source_url));
            if (mode === "offline")
              return Response.json({ message: "read failed" }, { status: 403 });
            return Response.json([{ id: "existing" }]);
          }
          assert.equal(q.get("id"), "in.(existing)");
          assert.equal(q.has("project_id"), false);
          assert.equal(q.has("persona_id"), false);
          assert.equal(q.get("payload->>status"), "eq.mined");
          assert.equal(q.get("payload->>result"), "not.is.null");
          return Response.json(
            mode === "partial"
              ? []
              : [
                  {
                    id: "existing",
                    url: job.source_url,
                    project_id: "project",
                    persona_id: "creator",
                    kind: "mine",
                  },
                ],
          );
        }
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
  assert.deepEqual(methods, ["GET", "GET", "PATCH"]);
});

test("partial results and missing project scope cannot match a finished Mind", async () => {
  const { db, methods } = fixture("partial");
  assert.equal(await linkCompletedSource(db, job), null);
  assert.equal(
    (await completedSources(db, { ...job, project_id: null }, [job.source_url])).size,
    0,
  );
  assert.deepEqual(methods, ["GET", "GET"]);
});

test("lookup errors and lost leases stop processing instead of permitting another AI call", async () => {
  const { db, methods } = fixture("offline");
  await assert.rejects(linkCompletedSource(db, job));
  assert.deepEqual(methods, ["GET", "PATCH"]);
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
  assert.deepEqual(methods, ["GET", "GET"]);
});

test("an index miss costs one narrow request per owner, even for concurrent claims", async () => {
  for (const users of [1, 5, 10, 20]) {
    const queries: URLSearchParams[] = [];
    const db = createClient("https://example.invalid", "fixture", {
      auth: { persistSession: false, autoRefreshToken: false },
      global: {
        fetch: async (input) => {
          queries.push(new URL(String(input)).searchParams);
          return Response.json([]);
        },
      },
    });
    await Promise.all(
      Array.from({ length: users }, (_, i) =>
        completedSources(db, { ...job, user_id: "owner-" + i }, [job.source_url]),
      ),
    );
    assert.equal(new Set(queries.map((q) => q.get("user_id"))).size, users);
    assert.equal(queries.length, users);
    for (const q of queries) {
      assert.equal(q.has("project_id"), false);
      assert.equal(q.has("persona_id"), false);
      assert.equal(q.has("payload->>result"), false);
      assert.equal(q.get("payload->source->>url"), "eq." + job.source_url);
    }
  }
});

test("large partial histories are verified in small pages before using a later final result", async () => {
  const sizes: number[] = [];
  const db = createClient("https://example.invalid", "fixture", {
    auth: { persistSession: false, autoRefreshToken: false },
    global: {
      fetch: async (input) => {
        const q = new URL(String(input)).searchParams;
        const filter = q.get("id");
        if (!filter) {
          const start = Number(q.get("offset"));
          const ids = Array.from({ length: 211 }, (_, id) => ({ id: String(id) }));
          return Response.json(ids.slice(start, start + Number(q.get("limit"))));
        }
        const ids = filter.slice(4, -1).split(",");
        sizes.push(ids.length);
        return Response.json(
          ids.includes("210")
            ? [
                {
                  id: "210",
                  url: job.source_url,
                  project_id: "project",
                  persona_id: "creator",
                  kind: "mine",
                },
              ]
            : [],
        );
      },
    },
  });
  const found = await completedSources(db, job, [job.source_url]);
  assert.equal(found.get(job.source_url), "210");
  assert.ok(sizes.every((n) => n <= 12));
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
    assert.deepEqual(methods, ["GET", "GET"]);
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
  assert.deepEqual(methods, ["GET"]);
});
