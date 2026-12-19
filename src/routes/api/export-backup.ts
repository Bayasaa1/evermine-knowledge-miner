import { createFileRoute } from "@tanstack/react-router";
import { z } from "zod";

import { requireApiUser } from "@/lib/api-guard.server";
import { BACKUP_BUCKETS, BACKUP_MAX_PAGE } from "@/lib/backup-export";
import {
  BackupError,
  countBackupRows,
  listBackupFiles,
  readBackupPage,
} from "@/lib/backup-export.server";

const input = z.discriminatedUnion("op", [
  z.object({ op: z.literal("count"), table: z.string().max(64) }),
  z.object({
    op: z.literal("rows"),
    table: z.string().max(64),
    after: z.string().uuid().optional(),
    limit: z.coerce.number().int().min(1).max(BACKUP_MAX_PAGE),
  }),
  z.object({ op: z.literal("files"), bucket: z.enum(BACKUP_BUCKETS) }),
]);

const noStore = { "Cache-Control": "private, no-store" };

/** Temporary: lets a signed-in owner download their own account data. */
export const Route = createFileRoute("/api/export-backup")({
  server: {
    handlers: {
      GET: async ({ request }) => {
        const auth = await requireApiUser(request);
        if (auth instanceof Response) return auth;

        const parsed = input.safeParse(Object.fromEntries(new URL(request.url).searchParams));
        if (!parsed.success) {
          return Response.json(
            { error: "Invalid backup request." },
            { status: 400, headers: noStore },
          );
        }
        const data = parsed.data;
        try {
          if (data.op === "count") {
            const count = await countBackupRows(auth.userId, data.table);
            return Response.json({ count }, { headers: noStore });
          }
          if (data.op === "files") {
            const files = await listBackupFiles(auth.userId, data.bucket);
            return Response.json({ files }, { headers: noStore });
          }
          const page = await readBackupPage(
            auth.userId,
            data.table,
            data.after ?? null,
            data.limit,
          );
          return new Response(JSON.stringify(page.rows), {
            headers: {
              ...noStore,
              "Content-Type": "application/json",
              "X-Backup-Rows": String(page.rows.length),
              "X-Backup-Next": page.next,
            },
          });
        } catch (err) {
          const status = err instanceof BackupError ? err.status : 500;
          const message = err instanceof BackupError ? err.message : "Backup request failed.";
          if (status >= 500) console.error("[export-backup]", err);
          return Response.json({ error: message }, { status, headers: noStore });
        }
      },
    },
  },
});
