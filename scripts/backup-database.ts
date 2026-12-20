import postgres from "postgres";
import type { DatabaseSync } from "node:sqlite";
import { BACKUP_TABLES, type BackupTable } from "../src/lib/backup-export.ts";
import { projectRef } from "../src/supabase-project.ts";
import { batches, check, ImportError, source, type Row } from "./backup-stream.ts";
import { projectUrl } from "../src/supabase-project.ts";

export function connect(connection: string) {
  const url = new URL(connection);
  const direct = url.hostname === `db.${projectRef}.supabase.co` && url.username === "postgres";
  const pool =
    url.hostname.endsWith(".pooler.supabase.com") && url.username === `postgres.${projectRef}`;
  check(
    (direct || pool) &&
      /^postgres(ql)?:$/.test(url.protocol) &&
      url.pathname === "/postgres" &&
      url.password &&
      (!url.port || url.port === "5432"),
    "DATABASE_URL must be the target Postgres direct or Session pooler URI on port 5432",
  );
  // Do not let URL options change host, role or TLS verification.
  return postgres({
    host: url.hostname,
    port: 5432,
    database: "postgres",
    username: url.username,
    password: decodeURIComponent(url.password),
    ssl: { rejectUnauthorized: true },
    max: 1,
    prepare: false,
    connect_timeout: 20,
  });
}
type Client = postgres.Sql;
const order = BACKUP_TABLES.map((t) => t.table);
function before(a: string, b: string) {
  order.splice(order.indexOf(a), 1);
  order.splice(order.indexOf(b), 0, a);
}
before("mind_purchases", "mind_reviews");
before("chat_room_minds", "chat_room_messages");
export const orderedTables = order.map((name) => BACKUP_TABLES.find((t) => t.table === name)!);

export async function preflight(
  sql: Client,
  db: DatabaseSync,
  owner: string,
  counts: Map<string, number>,
  email?: string,
) {
  const [auth] = await sql`select id,email from auth.users where id=${owner}::uuid`;
  const profile = db.prepare("SELECT body FROM records WHERE t='profiles'").get();
  const original = String(profile ? (JSON.parse(String(profile["body"])).email ?? "") : "")
    .trim()
    .toLowerCase();
  check(
    auth || (email && original === email.toLowerCase()),
    "Missing auth.users UUID. Supply IMPORT_OWNER_EMAIL matching the exported profile, or provision the exact owner UUID first",
  );
  check(
    !auth || !original || auth["email"]?.toLowerCase() === original,
    "Target UUID belongs to a different email",
  );
  const cols =
    await sql`SELECT table_name,column_name FROM information_schema.columns WHERE table_schema='public'`;
  for (const spec of orderedTables) {
    const t = spec.table;
    if (!counts.get(t)) continue;
    const columns = new Set(cols.filter((c) => c["table_name"] === t).map((c) => c["column_name"]));
    const first = db.prepare("select body from records where t=? limit 1").get(t);
    check(
      first && Object.keys(JSON.parse(String(first["body"]))).every((k) => columns.has(k)),
      `Target schema mismatch: ${t}. Apply missing migrations`,
    );
    const [count] =
      await sql`select count(*) as n from public.${sql(t)} where ${sql(spec.owner)}=${owner}::uuid`;
    if (Number(count?.["n"]) > 0 && t !== "profiles")
      console.log(`Resume: ${t} has ${count?.["n"]} owner rows. Existing IDs will be verified`);
  }
  return !auth;
}

// The regular composer generates timestamps, sequence numbers and moderation
// state on INSERT. Preserve historical values only during a locked transaction.
// No foreign key, RLS policy, ownership, purchase or price check is disabled.
const archivalTriggers: Record<string, string> = {
  post_comments: "guard_post_comment",
  chat_room_messages: "validate_room_message",
  project_content: "project_content_set_sequence",
  mind_reviews: "validate_mind_review_trigger",
};

export async function writeBatch(
  sql: Client,
  spec: BackupTable,
  rows: Row[],
  owner: string,
  detach: boolean,
) {
  const { table, key } = spec;
  check(orderedTables.includes(spec) && rows.length > 0, "Unknown table or empty batch");
  const cols = Object.keys(rows[0]!).sort();
  const shape = cols.join(",");
  check(
    cols.every((c) => /^[a-z_][a-z0-9_]*$/.test(c)) &&
      rows.every((r) => Object.keys(r).sort().join(",") === shape && r[spec.owner] === owner),
    "Unexpected row shape or owner",
  );
  const keys = rows.map((r) => String(r[key]));
  return sql.begin(async (tx) => {
    await tx`select set_config('request.jwt.claims',${JSON.stringify({ sub: owner, role: "service_role" })},true),
    set_config('request.jwt.claim.sub',${owner},true), set_config('request.jwt.claim.role','service_role',true),
    set_config('lock_timeout','5s',true)`;
    const trigger = archivalTriggers[table];
    const [active] = trigger
      ? await tx`select tgname from pg_trigger where tgrelid=${"public." + table}::regclass and tgname=${trigger} and tgenabled='O' and not tgisinternal`
      : [];
    if (active) await tx`alter table public.${tx(table)} disable trigger ${tx(active["tgname"])}`;
    const existing =
      await tx`select ${tx(key)} as id,${tx(spec.owner)} as owner from public.${tx(table)} where ${tx(key)} in ${tx(keys)}`;
    check(
      existing.every((r) => r["owner"] === owner),
      `Foreign owner collision in ${table}`,
    );
    const seen = new Set(existing.map((r) => r["id"]));
    const pending = table === "profiles" ? rows : rows.filter((r) => !seen.has(r[key]));
    let detached = 0;
    if (pending.length) {
      const link =
        table === "user_ai_roles"
          ? "key_id"
          : table === "subscriptions" || table === "mind_purchases"
            ? "payment_intent_id"
            : null;
      if (link && cols.includes(link)) {
        const external = link === "key_id" ? "user_ai_keys" : "crypto_payment_intents";
        const refs = pending.map((r) => r[link]).filter((v): v is string => typeof v === "string");
        const found = refs.length
          ? await tx`select id from public.${tx(external)} where id in ${tx(refs)}`
          : [];
        for (const r of pending)
          if (r[link] && !found.some((f) => f["id"] === r[link])) {
            check(
              detach,
              `${table}.${link} points to excluded ${external}. Restore that parent or explicitly use --detach-excluded for these nullable links`,
            );
            r[link] = null;
            detached++;
          }
      }
      // Only identifiers from the checked export allowlist and validated column names.
      // Bind the JSON itself. Missing columns (deploy_token, etc.) take DB defaults.
      const quoted = cols.map((c) => '"' + c + '"').join(",");
      const updates = cols
        .filter((c) => c !== key)
        .map((c) => `"${c}"=excluded."${c}"`)
        .join(",");
      // Merge the signup trigger's placeholder once. Replays should not fire
      // profile update triggers solely because updated_at changed.
      const changed = cols
        .filter((c) => c !== key && c !== "updated_at")
        .map((c) => `"profiles"."${c}" IS DISTINCT FROM excluded."${c}"`)
        .join(" OR ");
      const action =
        table === "profiles" && changed ? `UPDATE SET ${updates} WHERE ${changed}` : "NOTHING";
      const payload = JSON.stringify(pending).replaceAll(
        source + "/storage/v1/object/public/user-media/",
        projectUrl + "/storage/v1/object/public/user-media/",
      );
      await tx.unsafe(
        `INSERT INTO public."${table}" (${quoted})
    SELECT ${quoted} FROM jsonb_populate_recordset(null::public."${table}",$1::text::jsonb)
    ON CONFLICT ("${key}") DO ${action}`,
        [payload],
      );
    }
    if (active) await tx`alter table public.${tx(table)} enable trigger ${tx(active["tgname"])}`;
    const [verified] =
      await tx`select count(*) as n from public.${tx(table)} where ${tx(spec.owner)}=${owner}::uuid and ${tx(key)} in ${tx(keys)}`;
    if (Number(verified?.["n"]) !== rows.length)
      throw new ImportError(`${table}: owner/ID verification failed`);
    return { detached, existing: existing.length };
  });
}

export async function restoreRows(
  sql: Client,
  db: DatabaseSync,
  owner: string,
  counts: Map<string, number>,
  detach: boolean,
  log: (s: string) => void,
) {
  for (const spec of orderedTables) {
    const table = spec.table;
    let done = 0,
      existing = 0;
    for (const rows of batches(db, table)) {
      log(`${table}: batch ${done + 1}–${done + rows.length}/${counts.get(table)}`);
      const result = await writeBatch(sql, spec, rows, owner, detach);
      existing += result.existing;
      if (result.detached)
        log(`WARNING ${table}: explicitly detached ${result.detached} excluded references`);
      done += rows.length;
    }
    check(done === counts.get(table), `${table}: cyclic or missing rows`);
    if (done) log(`${table}: verified ${done} IDs (${existing} previously present)`);
  }
}
