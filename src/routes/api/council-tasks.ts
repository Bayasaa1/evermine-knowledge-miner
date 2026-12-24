import { createFileRoute } from "@tanstack/react-router";
import { guardApi } from "@/lib/api-guard.server";
import { assertCouncilFounder, councilRequest } from "@/lib/ai-council.server";
import {
  CouncilTaskError,
  isMissingCouncilTasksTable,
  listCouncilTasks,
  mutateCouncilTask,
  type CreateCouncilTaskInput,
} from "@/lib/council-tasks.server";

export const Route = createFileRoute("/api/council-tasks")({
  server: {
    handlers: {
      GET: async ({ request }) => {
        const auth = await guardApi(request, "council-tasks", 30);
        if (auth instanceof Response) return auth;
        const denied = await assertCouncilFounder(request, auth.userId);
        if (denied) return denied;
        try {
          return Response.json(
            {
              tasks: await listCouncilTasks(auth.userId, 25, councilRequest(request).db),
              schemaReady: true,
            },
            { headers: { "Cache-Control": "private, no-store" } },
          );
        } catch (err) {
          if (isMissingCouncilTasksTable(err)) {
            return Response.json({
              tasks: [],
              schemaReady: false,
              error: "Migration 0083_founder_council_tasks.sql has not been applied yet.",
            });
          }
          return Response.json({ error: "Council request failed." }, { status: 500 });
        }
      },
      POST: async ({ request }) => {
        const auth = await guardApi(request, "council-tasks", 15);
        if (auth instanceof Response) return auth;
        const denied = await assertCouncilFounder(request, auth.userId);
        if (denied) return denied;
        let body: CreateCouncilTaskInput | null = null;
        try {
          body = (await request.json()) as CreateCouncilTaskInput;
        } catch {
          return Response.json({ error: "Invalid JSON body" }, { status: 400 });
        }
        try {
          if (
            body?.action !== "approve_and_queue" &&
            body?.action !== "cancel" &&
            body?.action !== "create_audit"
          ) {
            throw new CouncilTaskError("Choose an existing task to approve or cancel.");
          }
          const task = await mutateCouncilTask(auth.userId, body, councilRequest(request).db);
          return Response.json({ task }, { status: 201 });
        } catch (err) {
          if (err instanceof CouncilTaskError) {
            return Response.json({ error: err.message }, { status: err.status });
          }
          if (isMissingCouncilTasksTable(err)) {
            return Response.json(
              {
                error:
                  "Apply drizzle/migrations/0083_founder_council_tasks.sql in Supabase SQL Editor first.",
              },
              { status: 503 },
            );
          }
          return Response.json({ error: "Council request failed." }, { status: 500 });
        }
      },
    },
  },
});
