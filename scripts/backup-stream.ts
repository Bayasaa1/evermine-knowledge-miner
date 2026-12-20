import { createReadStream } from "node:fs";
import { Writable } from "node:stream";
import { pipeline } from "node:stream/promises";
import { DatabaseSync } from "node:sqlite";
import streamJson from "stream-json";
import Assembler from "stream-json/Assembler.js";
import { BACKUP_BUCKETS, BACKUP_TABLES, backupTable } from "../src/lib/backup-export.ts";

export const source = "https://koprmchwjjhgtyrqslaj.supabase.co";
export const uuid = /^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/i;
export type Row = Record<string, unknown>;
export type Media = {
  bucket: string;
  path: string;
  size: number | null;
  content_type: string | null;
  download_url: string;
};
type Summary = {
  tables: Record<
    string,
    { count_before: number; count_after: number; exported: number; complete: boolean }
  >;
  storage_file_count: number;
  download_links_expire_at: string;
  incomplete_tables: string[];
};
export class ImportError extends Error {}
export function check(condition: unknown, message: string): asserts condition {
  if (!condition) throw new ImportError(message);
}
const self = new Map([
  ["mind_versions", "parent_version_id"],
  ["chat_room_messages", "reply_to_id"],
  ["post_comments", "parent_id"],
]);

function validateFile(f: Media, owner: string) {
  check(
    BACKUP_BUCKETS.some((b) => b === f.bucket) && typeof f.path === "string",
    "Unknown bucket or invalid object",
  );
  const parts = f.path.split("/");
  check(
    parts.every((p) => p && p !== "." && p !== ".." && !/[\\\0]/.test(p)) &&
      (f.bucket === "room-media"
        ? uuid.test(parts[0]!) && parts[1] === owner && parts.length >= 3
        : parts[0] === owner && parts.length >= 2),
    "Invalid object owner/path",
  );
  check(f.size === null || (Number.isSafeInteger(f.size) && f.size >= 0), "Invalid media size");
  const url = new URL(f.download_url);
  check(
    !url.username &&
      !url.password &&
      url.origin === source &&
      url.searchParams.has("token") &&
      decodeURIComponent(url.pathname) === `/storage/v1/object/sign/${f.bucket}/${f.path}`,
    "Invalid signed Storage URL",
  );
}

// The v1 exporter always writes the envelope then tables, storage_files and summary.
// Consume packed scalars and one row at a time. Never assemble a table or the root.
export async function stage(file: string, db: DatabaseSync, log: (s: string) => void) {
  db.exec(`PRAGMA cache_size=-8192; PRAGMA temp_store=FILE; PRAGMA mmap_size=0;
 CREATE TABLE records(t TEXT, k TEXT, parent TEXT, seq INTEGER, body TEXT NOT NULL, PRIMARY KEY(t,k));
 CREATE INDEX by_parent ON records(t,parent);
 CREATE INDEX by_sequence ON records(t,seq,k);`);
  const put = db.prepare("INSERT INTO records VALUES(?,?,?,?,?)");
  const names = new Set<string>();
  const counts = new Map<string, number>();
  const header: Row = Object.create(null);
  let depth = 0,
    root = "",
    table = "",
    array = "",
    owner = "",
    total = 0;
  let asm: Assembler | undefined;
  const input = createReadStream(file, { highWaterMark: 64 * 1024 });
  db.exec("BEGIN");
  function store(row: Row) {
    const spec = backupTable(array);
    const parent = self.get(array);
    let key: string;
    if (spec) {
      const id = row[spec.key];
      check(
        typeof id === "string" && uuid.test(id) && row[spec.owner] === owner,
        `${array}: bad ID or owner`,
      );
      for (const omit of spec.omit ?? [])
        check(!(omit in row), `Unexpected private column in ${array}`);
      key = id;
    } else {
      const f = row as Media;
      validateFile(f, owner);
      key = f.bucket + "/" + f.path;
    }
    const ancestor = parent ? (row[parent] ?? null) : null;
    check(ancestor === null || (typeof ancestor === "string" && uuid.test(ancestor)), "Bad parent");
    const seq = array === "project_content" ? Number(row["sequence_index"] ?? 0) : 0;
    put.run(array, key, ancestor, seq, JSON.stringify(row));
    counts.set(array, counts.get(array)! + 1);
    if (++total % 500 === 0) {
      db.exec("COMMIT; BEGIN");
      log(`Validated ${total} records, ${Math.floor(input.bytesRead / 1048576)} MiB read`);
    }
  }
  function consume(token: { name: string; value?: string }) {
    const { name, value } = token;
    if (asm) {
      check(name !== "keyValue" || value !== "__proto__", "Unsupported object key");
      asm.consume(token);
      if (asm.done) {
        if (array) store(asm.current as Row);
        else header[root] = asm.current;
        asm = undefined;
      }
      return;
    }
    if (name === "keyValue") {
      if (depth === 1) {
        root = value!;
        check(
          [
            "format",
            "version",
            "exported_at",
            "user_id",
            "tables",
            "storage_files",
            "summary",
          ].includes(root) && !names.has(root),
          "Unexpected envelope",
        );
        names.add(root);
      } else {
        check(
          depth === 2 && root === "tables" && backupTable(value!) && !counts.has(value!),
          "Unexpected or duplicate table",
        );
        table = value!;
      }
    } else if (name === "startArray") {
      check(
        (root === "tables" && depth === 2 && table) || (root === "storage_files" && depth === 1),
        "Unexpected array",
      );
      array = root === "tables" ? table : root;
      counts.set(array, 0);
      depth++;
    } else if (name === "endArray") {
      check(array, "Missing array");
      array = table = "";
      depth--;
    } else if (name === "startObject") {
      if (array || root === "summary") {
        asm = new Assembler();
        asm.consume(token);
      } else {
        check(
          depth === 0 || (depth === 1 && root === "tables" && uuid.test(owner)),
          "Expected v1 account export",
        );
        depth++;
      }
    } else if (name === "endObject") {
      depth--;
    } else {
      check(
        depth === 1 && ["format", "version", "exported_at", "user_id"].includes(root),
        "Unexpected scalar",
      );
      check(name === (root === "version" ? "numberValue" : "stringValue"), "Invalid header");
      header[root] = value;
      if (root === "user_id") owner = value!;
    }
  }
  await pipeline(
    input,
    streamJson.parser({ streamValues: false }),
    new Writable({
      objectMode: true,
      write(token, _encoding, next) {
        try {
          consume(token);
          next();
        } catch (e) {
          next(e as Error);
        }
      },
    }),
  );
  db.exec("COMMIT");
  const summary = header["summary"] as Summary;
  check(
    depth === 0 &&
      !asm &&
      names.size === 7 &&
      header["format"] === "evermind-backup" &&
      header["version"] === "1" &&
      uuid.test(owner) &&
      Number.isFinite(Date.parse(String(header["exported_at"]))),
    "Invalid v1 header",
  );
  check(
    summary?.incomplete_tables?.length === 0 &&
      summary.tables &&
      summary.storage_file_count === counts.get("storage_files") &&
      Number.isFinite(Date.parse(summary.download_links_expire_at)),
    "Invalid or incomplete export",
  );
  for (const spec of BACKUP_TABLES) {
    const stats = summary.tables[spec.table],
      n = counts.get(spec.table);
    check(
      n !== undefined &&
        stats?.complete === true &&
        stats.count_before === n &&
        stats.count_after === n &&
        stats.exported === n,
      `Incomplete ${spec.table}`,
    );
  }
  log(
    `Validated ${total} records. Owner ${owner}. Mind Vaults ${counts.get("mind_vaults")}. Files ${summary.storage_file_count}.`,
  );
  return { owner, counts, expiry: Date.parse(summary.download_links_expire_at) };
}

// Visit parents first, even for UUID-sorted exports. An absent parent can be
// external to this account and must already exist on the target (FK enforced).
export function* batches(db: DatabaseSync, table: string, limit = 200) {
  const q = self.has(table)
    ? `WITH RECURSIVE tree(k,d) AS (
 SELECT r.k,0 FROM records r WHERE r.t=?1 AND NOT EXISTS (SELECT 1 FROM records p WHERE p.t=r.t AND p.k=r.parent)
 UNION ALL SELECT r.k,d+1 FROM records r JOIN tree ON r.parent=tree.k WHERE r.t=?1
 ) SELECT k FROM tree ORDER BY d,k`
    : "SELECT k FROM records WHERE t=?1 ORDER BY seq,k";
  const read = db.prepare("SELECT body FROM records WHERE t=? AND k=?");
  let batch: Row[] = [];
  let bytes = 0;
  for (const { k } of db.prepare(q).iterate({ "1": table })) {
    const body = read.get(table, k!)!["body"] as string;
    const size = Buffer.byteLength(body);
    if (batch.length && (batch.length >= limit || bytes + size > 4 * 1024 * 1024)) {
      yield batch;
      batch = [];
      bytes = 0;
    }
    batch.push(JSON.parse(body) as Row);
    bytes += size;
  }
  if (batch.length) yield batch;
}
