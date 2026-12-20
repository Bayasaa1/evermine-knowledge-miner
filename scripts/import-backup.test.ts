import { test } from "node:test";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { DatabaseSync } from "node:sqlite";
import postgres from "postgres";
import { BACKUP_TABLES, BACKUP_EXCLUDED, BACKUP_BUCKETS } from "../src/lib/backup-export.ts";
import { projectUrl } from "../src/supabase-project.ts";
import { stage, batches, source, type Row } from "./backup-stream.ts";
import { preflight, restoreRows, connect } from "./backup-database.ts";
import { destination } from "./backup-storage.ts";
import { run } from "./import-backup.ts";

const owner = randomUUID(),
  project = randomUUID(),
  privateId = randomUUID(),
  persona = randomUUID(),
  vault = randomUUID(),
  parent = randomUUID();
const profile = { id: owner, email: owner + "@example.test", display_name: "QA хүн" };
const owned = { user_id: owner };
const media = BACKUP_BUCKETS.map((bucket) => {
  const path = (bucket === "room-media" ? project + "/" : "") + owner + "/folder/sample video.mp4";
  return {
    path,
    bucket,
    size: 6,
    content_type: "video/mp4",
    updated_at: null,
    download_url:
      source + "/storage/v1/object/sign/" + bucket + "/" + encodeURI(path) + "?token=test",
  };
});
function fixture() {
  const tables: Record<string, Row[]> = Object.fromEntries(BACKUP_TABLES.map((s) => [s.table, []]));
  const summary: Record<string, unknown> = {};
  tables["profiles"] = [profile];
  tables["creator_personas"] = [
    { ...owned, id: persona, handle: "qa" + persona.slice(0, 10), price: 0 },
  ];
  tables["projects"] = [project, privateId].map((id) => ({
    ...owned,
    id,
    title: "Fixture",
    published: id === project,
    persona_id: persona,
    price: 0,
  }));
  tables["project_content"] = [project, privateId, project].map((project_id, i) => ({
    ...owned,
    id: randomUUID(),
    project_id,
    sequence_index: 2 - i,
    kind: i === 2 ? "TRAINING_ONLY" : "VISUAL_CONTENT",
    youtube_id: "abcdefghij" + i,
    view_count: 9,
  }));
  tables["project_outlines"] = [{ ...owned, project_id: project, outline: { videos: {} } }];
  tables["mind_vaults"] = Array.from({ length: 405 }, (_, i) => ({
    ...owned,
    id: i ? randomUUID() : vault,
    project_id: project,
    kind: "mine",
    payload: { i, arr: [true, false, null, { quote: '😀 Монгол, ] } "' }] },
  }));
  tables["mind_versions"] = [
    { ...owned, id: randomUUID(), parent_version_id: parent, vault_id: vault },
    { ...owned, id: parent, parent_version_id: null, vault_id: vault },
  ];
  tables["mind_specs"] = [{ ...owned, id: randomUUID(), mind_id: "project:" + project }];
  for (const [t, rows] of Object.entries(tables)) {
    const n = rows.length;
    summary[t] = { count_before: n, count_after: n, exported: n, complete: true };
  }
  return {
    format: "evermind-backup",
    version: 1,
    exported_at: new Date().toISOString(),
    user_id: owner,
    tables,
    storage_files: media,
    summary: {
      tables: summary,
      storage_file_count: media.length,
      download_links_expire_at: new Date(Date.now() + 604800000).toISOString(),
      excluded_tables: BACKUP_EXCLUDED,
      incomplete_tables: [] as string[],
    },
  };
}
const silent = () => {};
async function local(body: unknown, fn: (file: string, db: DatabaseSync) => Promise<void>) {
  const dir = mkdtempSync(join(tmpdir(), "backup-test-"));
  const file = join(dir, "test.backup.json");
  const db = new DatabaseSync(join(dir, "local.sqlite"));
  try {
    writeFileSync(file, JSON.stringify(body));
    await fn(file, db);
  } finally {
    db.close();
    rmSync(dir, { recursive: true, force: true });
  }
}
test("v1 import streams multilingual payloads, bounds batches and sorts parents first", async () => {
  await local(fixture(), async (file, db) => {
    await run([file, "--dry-run"], {}, silent);
    await stage(file, db, silent);
    const b = [...batches(db, "mind_vaults")];
    assert.deepEqual(
      b.map((r) => r.length),
      [200, 200, 5],
    );
    assert.equal(new Set(b.flat().map((r) => JSON.stringify(r["payload"]))).size, 405);
    assert.equal([...batches(db, "mind_versions", 1)][0]?.[0]?.["id"], parent);
    assert.equal([...batches(db, "storage_files")][0]?.length, 4);
  });
});
test("reject mismatched owner, counts, origin, path, expired missing media and credential columns", async () => {
  for (const mutate of [
    (v: ReturnType<typeof fixture>) => {
      v.summary.storage_file_count = 0;
    },
    (v: ReturnType<typeof fixture>) => {
      v.tables["projects"]![0]!["user_id"] = randomUUID();
    },
    (v: ReturnType<typeof fixture>) => {
      v.storage_files[0]!.download_url = "https://wrong.invalid/secret";
    },
    (v: ReturnType<typeof fixture>) => {
      v.storage_files[0]!.path = "../outside";
    },
    (v: ReturnType<typeof fixture>) => {
      v.tables["mind_vaults"]!.pop();
    },
    (v: ReturnType<typeof fixture>) => {
      v.summary.incomplete_tables.push("projects");
    },
    (v: ReturnType<typeof fixture>) => {
      v.tables["mining_jobs"] = [{ ...owned, id: randomUUID(), ai_credential: "fixture" }];
    },
  ]) {
    const v = structuredClone(fixture());
    mutate(v);
    await local(v, async (file) => {
      await assert.rejects(run([file, "--dry-run"], {}, silent));
    });
  }
  assert.throws(() => connect("postgres://postgres:password@db.example.org/postgres"));
  const service = destination("sb_secret_test", async (input) =>
    String(input).includes("/bucket/")
      ? Response.json({ public: false })
      : Response.json({}, { status: 404 }),
  );
  await assert.rejects(service.transfer(media[0]!, 0), /expired/);
});
test("storage creates private buckets, streams paths with spaces, skips matching files on replay", async () => {
  const buckets = new Set<string>(),
    objects = new Set<string>();
  let downloaded = 0;
  const send: typeof fetch = async (input, init) => {
    const u = new URL(String(input)),
      h = new Headers(init?.headers);
    assert.equal(init?.redirect, "error");
    if (u.origin === source) {
      assert.equal(h.has("apikey"), false);
      downloaded++;
      return new Response(
        new ReadableStream({
          start(c) {
            for (const s of ["abc", "def"]) c.enqueue(new TextEncoder().encode(s));
            c.close();
          },
        }),
      );
    }
    assert.equal(u.origin, projectUrl);
    assert.equal(h.get("apikey"), "sb_secret_test");
    assert.equal(h.has("authorization"), false);
    const key = decodeURIComponent(u.pathname).split("/storage/v1/")[1]!;
    const missing = Response.json({ statusCode: "404" }, { status: 400 });
    if (key === "bucket") {
      const body = JSON.parse(String(init?.body));
      assert.equal(body.public, false);
      buckets.add(body.id);
      return Response.json({});
    }
    if (key.startsWith("bucket/"))
      return buckets.has(key.slice(7)) ? Response.json({ public: false }) : missing;
    if (key.startsWith("object/info/"))
      return objects.has(key.slice(12)) ? Response.json({ metadata: { size: 6 } }) : missing;
    assert.equal(h.get("x-upsert"), "false");
    assert.ok(init?.body instanceof ReadableStream);
    assert.equal(await new Response(init.body).text(), "abcdef");
    objects.add(key.slice(7));
    return Response.json({});
  };
  const remote = destination("sb_secret_test", send);
  for (const f of media) assert.equal(await remote.transfer(f, Date.now() + 60000), "uploaded");
  for (const f of media) assert.equal(await remote.transfer(f, 0), "skipped");
  assert.equal(downloaded, 4);
  assert.equal(buckets.size, 4);
  assert.deepEqual(objects, new Set(media.map((f) => f.bucket + "/" + f.path)));
});
const testDb = process.env["TEST_LOCAL_POSTGRES"];
test(
  "local migrated PostgreSQL interrupted restore, replay and anonymous feed RLS",
  { skip: !testDb },
  async () => {
    assert.equal(new URL(testDb!).hostname, "127.0.0.1");
    const sql = postgres(testDb!, { max: 1, onnotice: () => {} });
    try {
      await local(fixture(), async (file, db) => {
        const { counts } = await stage(file, db, silent);
        await sql`insert into auth.users(id,email) values(${owner},${profile.email})`;
        assert.equal(await preflight(sql, db, owner, counts), false);
        await assert.rejects(
          restoreRows(sql, db, owner, counts, false, (s) => {
            if (s.startsWith("mind_vaults: batch 201")) throw Error("interrupted");
          }),
          /interrupted/,
        );
        assert.equal(
          (await sql`select count(*)::int as n from mind_vaults where user_id=${owner}`)[0]?.["n"],
          200,
        );
        await restoreRows(sql, db, owner, counts, false, silent);
        await restoreRows(sql, db, owner, counts, false, silent);
        assert.equal(
          (await sql`select count(*)::int as n from mind_vaults where user_id=${owner}`)[0]?.["n"],
          405,
        );
        assert.equal(
          (
            await sql`select count(*)::int as n from mind_versions where parent_version_id=${parent}`
          )[0]?.["n"],
          1,
        );
        await sql.begin(async (t) => {
          await t`set local role anon`;
          const visible =
            await t`select c.id,c.view_count from public.project_content c join public.projects p on p.id=c.project_id where c.user_id=${owner}`;
          assert.equal(visible.length, 1);
          assert.equal(Number(visible[0]?.["view_count"]), 9);
        });
      });
    } finally {
      await sql.end();
    }
  },
);
