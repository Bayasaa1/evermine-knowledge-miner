import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { isPersonaMindId } from "./mind-id";
import { resolveLiveClone } from "./persona-clone.server";
import { resolveMindAssociation, getOrCreateViewerBrain, updateBrainWithRetry } from "./viewer-brain.functions";
import { moveProjectRows } from "./projects";
import { baseEvidence, parseHexBigInt } from "./p2p-crypto.server";
import { insertWithMedia, validateUserMediaFile } from "./community";

const id = "12345678-1234-1234-1234-123456789abc";
const persona = "persona:" + id;
const owner = { user_id: "u" };
type Row = Record<string, any>;

function fixture(tables: Record<string, Row[]>, race?: (operation: string) => void) {
  return { from(table: string) {
    const filters: ((row: Row) => boolean)[] = [];
    let operation = "read";
    let patch: Row = {};
    let sort: string | undefined;
    let direction = 1;
    function run(single = false) {
      race?.(operation);
      const rows = tables[table]!.filter(row => filters.every(f => f(row)));
      if (sort) rows.sort((a,b) => direction * (a[sort!] - b[sort!]));
      if (operation === "insert") return { error: { code: "23505" } };
      if (operation === "delete") tables[table] = tables[table]!.filter(r => !rows.includes(r));
      if (operation === "update") rows.forEach(r => Object.assign(r, patch));
      return { data: single ? rows[0] && { ...rows[0] } : rows };
    }
    return {
      select() { return this; }, limit() { return this; },
      eq(k: string, v: unknown) { filters.push(r => r[k] === v); return this; },
      in(k: string, values: unknown[]) { filters.push(r => values.includes(r[k])); return this; },
      order(k: string, options?: { ascending: boolean }) {
        sort ??= k;
        if (options?.ascending === false) direction = -1;
        return this;
      },
      update(value: Row) { patch = value; operation = "update"; return this; },
      delete() { operation = "delete"; return this; },
      insert() { operation = "insert"; return this; },
      maybeSingle: () => run(true), single: () => run(true),
      then(resolve: (result: unknown) => void) { resolve(run()); },
    };
  }} as unknown as Parameters<typeof moveProjectRows>[0];
}

test("D-01 both clone paths require publication, matching ownership and live consent", async () => {
  assert.ok(isPersonaMindId(persona));
  for (const bad of ["persona:", persona + "x", "project:" + id]) assert.ok(!isPersonaMindId(bad));
  const project = { id, ...owner, persona_id: id, published: true };
  const clone = { ...owner, persona_id: id, status: "ready", consent: true, kind: "face", remote_id: "face" };
  const db = fixture({ projects: [project], creator_personas: [{ id, ...owner }], persona_clones: [clone] });
  for (const mind of [persona, "project:" + id]) {
    assert.equal((await resolveLiveClone(db, mind, "face"))?.remoteId, "face");
    assert.equal(await resolveLiveClone(db, mind, "voice"), null);
    for (const [row, key, value] of [[project,"published",false],[project,"user_id","other"],
      [clone,"user_id","other"],[clone,"consent",false],[clone,"status","pending"]] as [Row,string,unknown][]) {
      const saved = row[key];
      row[key] = value;
      assert.equal(await resolveLiveClone(db, mind, "face"), null);
      row[key] = saved;
    }
  }
});

test("D-02 association never queries preset or malformed IDs", async () => {
  for (const key of ["global_interests", "project:bad", id])
    assert.deepEqual(await resolveMindAssociation(fixture({}), key), { projectId: null, creatorUserId: null });
  const person = [{ id, ...owner }];
  assert.deepEqual(await resolveMindAssociation(fixture({ creator_personas: person }), persona),
    { projectId: null, creatorUserId: "u" });
  assert.deepEqual(await resolveMindAssociation(fixture({ projects: person }), "project:" + id),
    { projectId: id, creatorUserId: "u" });
});

test("D-02 concurrent insert preserves winner and stale edits recompute with bounded retries", async () => {
  const rows: Row[] = [];
  let writes = 0;
  const db = fixture({ viewer_brains: rows }, op => {
    if (op === "insert") rows.push({ ...owner, id, mind_id: "preset", payload: { saved: true },
      sessions: 1, updated_at: new Date(0).toISOString() });
    if (op === "update" && ++writes !== 2) {
      rows[0]!["updated_at"] = new Date(writes).toISOString();
      rows[0]!["sessions"]++;
    }
  });
  assert.deepEqual((await getOrCreateViewerBrain(db, "u", "preset")).payload, { saved: true });
  const increment = () => updateBrainWithRetry(db, "u", "preset", r => ({ sessions: r.sessions + 1 }));
  assert.equal((await increment()).sessions, 3);
  await assert.rejects(increment(), /concurrently/);
  assert.equal(writes, 5);
});

test("D-03 moves selected evidence and appends videos in sequence, then cleans derived rows on full move", async () => {
  const source = { ...owner, project_id: "s" };
  const tables = {
    projects: [{ id: "t", ...owner, persona_id: id }],
    project_content: [{ ...owner, project_id: "t", sequence_index: 7 },
      { ...source, id: "a", sequence_index: 4, youtube_id: "abc" },
      { ...source, id: "b", sequence_index: 0, mind_id: "vault:v" }],
    mind_vaults: [{ ...source, id: "v" }, { ...source, id: "w", videoId: "abc", sourceUrl: "?v=abc" },
      { ...owner, project_id: null, id: "x", kind: "topics", title: "topics:s" },
      { ...source, id: "y", kind: "core_brain", title: "core_brain:s" }],
    mining_jobs: [{ ...source, id: "j", vault_id: "v" }, { ...source, id: "k", source_url: "?v=abc" },
      { ...source, id: "l", source_url: "?v=abcd" }],
  };
  const db = fixture(tables);
  const before = structuredClone(tables);
  assert.ok(await moveProjectRows(db, "u", "missing", "s"));
  assert.ok(await moveProjectRows(db, "other", "t", "s"));
  assert.deepEqual(tables, before);
  assert.equal(await moveProjectRows(db, "u", "t", ["a","b"]), null);
  assert.deepEqual(tables.project_content.map(r => r.sequence_index), [7,9,8]);
  assert.deepEqual(tables.mind_vaults.map(r => r.project_id), ["t","t",null,"s"]);
  assert.deepEqual(tables.mining_jobs.map(r => r.project_id), ["t","t","s"]);
  assert.equal(Reflect.get(tables.mining_jobs[0]!, "persona_id"), id);
  assert.equal(await moveProjectRows(db, "u", "t", "s"), null);
  assert.deepEqual(tables.mind_vaults.map(r => r.id), ["v","w"]);
});

test("D-04 save and rejection precede SSE early return", () => {
  const route = readFileSync(new URL("../routes/api/mind-chat.ts", import.meta.url), "utf8");
  assert.match(route, /!generated\.text\.trim\(\)[\s\S]*?await saveRoomMindReply\(body.roomId[\s\S]*?saved !== true[\s\S]*?if \(body.stream === true\)/);
  assert.equal(route.split("await saveRoomMindReply(").length, 2);
});

test("D-05 malformed RPC values are skipped and amounts retain precision", () => {
  for (const raw of [null, undefined, 42, "", "0x", "-0x1", "0xzz", " 0x5", "10"])
    assert.equal(parseHexBigInt(raw), null);
  assert.equal(parseHexBigInt("0x0"), 0n);
  assert.equal(parseHexBigInt("0xFFFFFFFFFFFFFFFF"), 18446744073709551615n);
});

test("D-06 validates MIME and the inclusive 50 MiB boundary", () => {
  const size = 50 * 1024 * 1024;
  for (const type of ["video/mp4", "image/jpeg"]) {
    validateUserMediaFile({ type, size });
    assert.throws(() => validateUserMediaFile({ type, size: size + 1 }));
  }
  for (const type of ["", "image/", "image/svg+xml", "IMAGE/SVG+XML", "text/html", "audio/mp3"])
    assert.throws(() => validateUserMediaFile({ type, size }));
});

test("D-05 bad data, height and timestamp do not hide a later valid transfer", async () => {
  const recipient_address = "0x" + "1".repeat(40);
  const log = {
    address: "0x833589fcd6edb6e08f4c7c32d4f71b54bda02913",
    topics: ["0xddf252ad1be2c89b69c2b068fc378daa952ba7f163c4a11628f55a4df523b3ef", "", recipient_address],
    transactionHash: "0xabc", blockNumber: "0x1", data: "0x10",
  };
  const responses = ["0x2105", { number: "0x5" }, { status: "0x1", blockNumber: "0x1",
    logs: [{ ...log, data: "bad" }, { ...log, blockNumber: "bad" }, log, log] },
    { timestamp: "bad" }, { timestamp: "0x2" }];
  const evidence = await baseEvidence({ recipient_address }, "0xabc", async <T>() => responses.shift() as T);
  assert.deepEqual(evidence.map(e => [e.units, e.timestampMs]), [[16n, 2000]]);
});

test("D-06 only failed inserts clean up new uploads and cleanup cannot mask failure", async () => {
  const removed: string[] = [];
  const remove = async (path: string) => { removed.push(path); throw new Error("cleanup"); };
  const fail = async () => ({ error: { message: "insert failed" } });
  await insertWithMedia("keep", async () => ({ error: null }), remove);
  await assert.rejects(insertWithMedia(null, fail, remove), /insert failed/);
  await assert.rejects(insertWithMedia("post", fail, remove), /insert failed/);
  await assert.rejects(insertWithMedia("story", async () => { throw new Error("offline"); }, remove), /offline/);
  assert.deepEqual(removed, ["post", "story"]);
});
