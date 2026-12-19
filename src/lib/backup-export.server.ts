/**
 * Server side of the temporary account backup. Reads with the service role so
 * no row is hidden by a policy, and therefore filters every query by the
 * verified caller's id: nobody can read another account through it.
 */
import type { SupabaseClient } from "@supabase/supabase-js";

import { supabaseAdmin } from "@/integrations/supabase/client.server";
import {
  BACKUP_LINK_SECONDS,
  BACKUP_MAX_PAGE,
  backupTable,
  type BackupBucket,
} from "./backup-export";

export class BackupError extends Error {
  constructor(
    message: string,
    readonly status = 500,
  ) {
    super(message);
  }
}

type Row = Record<string, unknown>;

function db(): SupabaseClient {
  return supabaseAdmin as unknown as SupabaseClient;
}

function specFor(name: string) {
  const spec = backupTable(name);
  if (!spec) throw new BackupError("Unknown table.", 400);
  return spec;
}

export async function countBackupRows(userId: string, name: string): Promise<number> {
  const spec = specFor(name);
  const { count, error } = await db()
    .from(spec.table)
    .select(spec.key, { count: "exact", head: true })
    .eq(spec.owner, userId);
  if (error || count == null) throw new BackupError(`Could not count ${spec.table}.`);
  return count;
}

/** One page of the caller's rows, ordered by the table's unique key. */
export async function readBackupPage(
  userId: string,
  name: string,
  after: string | null,
  limit: number,
): Promise<{ rows: Row[]; next: string }> {
  const spec = specFor(name);
  const size = Math.min(BACKUP_MAX_PAGE, Math.max(1, Math.floor(limit)));
  let query = db()
    .from(spec.table)
    .select("*")
    .eq(spec.owner, userId)
    .order(spec.key, { ascending: true })
    .limit(size);
  if (after) query = query.gt(spec.key, after);
  const { data, error } = await query;
  if (error || !data) throw new BackupError(`Could not read ${spec.table}.`);
  const rows = data as Row[];
  for (const column of spec.omit ?? []) for (const row of rows) delete row[column];
  const last = rows[rows.length - 1];
  return { rows, next: last ? String(last[spec.key] ?? "") : "" };
}

async function roomIdsFor(userId: string): Promise<string[]> {
  const ids = new Set<string>();
  for (const [table, owner, column] of [
    ["chat_room_members", "user_id", "room_id"],
    ["chat_rooms", "owner_id", "id"],
  ] as const) {
    let after = "";
    for (;;) {
      let query = db()
        .from(table)
        .select(`id, ${column}`)
        .eq(owner, userId)
        .order("id")
        .limit(1000);
      if (after) query = query.gt("id", after);
      const { data, error } = await query;
      if (error || !data) throw new BackupError("Could not read chat rooms.");
      const rows = data as unknown as Row[];
      if (rows.length === 0) break;
      for (const row of rows) ids.add(String(row[column]));
      after = String(rows[rows.length - 1]?.["id"] ?? "");
      if (!after) break;
    }
  }
  return [...ids];
}

export type BackupFile = {
  bucket: string;
  path: string;
  size: number | null;
  content_type: string | null;
  updated_at: string | null;
  download_url: string;
};

/** Every stored file under the caller's own folders, with a download link. */
export async function listBackupFiles(userId: string, bucket: BackupBucket): Promise<BackupFile[]> {
  // The legacy fallback is optional, but an access/network failure is not
  // evidence of absence. Only skip it after successful bucket discovery.
  if (bucket === "user_media") {
    const { data, error } = await supabaseAdmin.storage.listBuckets();
    if (error || !data) throw new BackupError("Could not discover legacy video storage.");
    if (!data.some((entry) => entry.id === bucket)) return [];
  }
  const storage = supabaseAdmin.storage.from(bucket);
  const folders =
    bucket === "room-media"
      ? (await roomIdsFor(userId)).map((room) => `${room}/${userId}`)
      : [userId];
  const found: Omit<BackupFile, "download_url">[] = [];

  while (folders.length > 0) {
    const folder = folders.pop()!;
    let offset = 0;
    for (;;) {
      const { data, error } = await storage.list(folder, {
        limit: 1000,
        offset,
        sortBy: { column: "name", order: "asc" },
      });
      if (error || !data) throw new BackupError(`Could not list files in ${bucket}.`);
      if (data.length === 0) break;
      for (const entry of data) {
        const path = `${folder}/${entry.name}`;
        if (entry.id == null) {
          folders.push(path);
          continue;
        }
        const meta = (entry.metadata ?? {}) as Row;
        found.push({
          bucket,
          path,
          size: typeof meta["size"] === "number" ? meta["size"] : null,
          content_type: typeof meta["mimetype"] === "string" ? meta["mimetype"] : null,
          updated_at: entry.updated_at ?? null,
        });
      }
      offset += data.length;
    }
  }

  const files: BackupFile[] = [];
  for (let i = 0; i < found.length; i += 100) {
    const batch = found.slice(i, i + 100);
    const { data, error } = await storage.createSignedUrls(
      batch.map((f) => f.path),
      BACKUP_LINK_SECONDS,
    );
    if (error || !data || data.length !== batch.length) {
      throw new BackupError(`Could not create download links in ${bucket}.`);
    }
    batch.forEach((file, index) => {
      const url = data[index]?.signedUrl;
      if (!url) throw new BackupError(`Could not create a download link for ${file.path}.`);
      files.push({ ...file, download_url: url });
    });
  }
  return files;
}
