// Node 24+, from a checkout of cloudflare-live. No raw rows, secrets or signed links in logs.
import { mkdtempSync, rmSync } from "node:fs";
import { resolve, dirname, join } from "node:path";
import { DatabaseSync } from "node:sqlite";
import { pathToFileURL } from "node:url";
import { stage, batches, check, ImportError, type Media } from "./backup-stream.ts";
import { destination } from "./backup-storage.ts";
import { connect, preflight, restoreRows } from "./backup-database.ts";

export async function run(args: string[], env = process.env, log = (s: string) => console.log(s)) {
  const [path, ...flags] = args;
  check(
    path &&
      !path.startsWith("-") &&
      flags.every((f) => ["--dry-run", "--detach-excluded"].includes(f)),
    "Usage: node --env-file=.env.import scripts/import-backup.ts <backup.json> [--dry-run] [--detach-excluded]",
  );
  const file = resolve(path);
  // Private, short-lived disk staging beside the input, never a RAM-backed DB.
  const dir = mkdtempSync(join(dirname(file), ".evermind-import-"));
  const db = new DatabaseSync(join(dir, "stage.import.sqlite"));
  try {
    const { owner, counts, expiry } = await stage(file, db, log);
    for (const name of ["post_comments", "chat_room_messages", "mind_versions"]) {
      let n = 0;
      for (const b of batches(db, name)) n += b.length;
      check(n === counts.get(name), `${name}: cyclic parent relationship`);
    }
    if (flags.includes("--dry-run")) {
      log("Local validation only. No network requests or writes to Supabase.");
      return;
    }
    const remote = destination(env["SUPABASE_SERVICE_ROLE_KEY"] ?? "");
    check(env["DATABASE_URL"], "Set DATABASE_URL for the target Session pooler");
    const sql = connect(env["DATABASE_URL"]);
    try {
      const email = env["IMPORT_OWNER_EMAIL"]?.trim();
      const create = await preflight(sql, db, owner, counts, email);
      if (create) {
        await remote.createOwner(owner, email!);
        check(!(await preflight(sql, db, owner, counts)), "Owner not provisioned");
      }
      let uploaded = 0,
        skipped = 0;
      for (const batch of batches(db, "storage_files", 1)) {
        const f = batch[0] as Media;
        log(`Storage ${uploaded + skipped + 1}/${counts.get("storage_files")} ${f.bucket}`);
        if ((await remote.transfer(f, expiry)) === "uploaded") uploaded++;
        else skipped++;
      }
      log(`Storage: ${uploaded} uploaded, ${skipped} verified existing`);
      await restoreRows(sql, db, owner, counts, flags.includes("--detach-excluded"), log);
      log("Import complete. All exported row IDs accounted for.");
    } finally {
      await sql.end({ timeout: 5 });
    }
  } finally {
    db.close();
    rmSync(dir, { recursive: true, force: true });
  }
}
if (process.argv[1] && pathToFileURL(resolve(process.argv[1])).href === import.meta.url) {
  run(process.argv.slice(2)).catch((e: unknown) => {
    const err = e as { code?: string; constraint_name?: string };
    const code = [err.code, err.constraint_name]
      .filter((v) => v && /^[a-zA-Z0-9_]+$/.test(v))
      .join(" ");
    console.error(
      "Stopped:",
      e instanceof ImportError
        ? e.message
        : code || "Invalid export or connection failure. Check schema, account, URL and network.",
    );
    console.error(
      "Fix the cause and rerun with the same file. Completed batches remain committed.",
    );
    process.exitCode = 1;
  });
}
