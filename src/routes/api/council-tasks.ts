import { createFileRoute } from "@tanstack/react-router";
import { guardApi } from "@/lib/api-guard.server";
import { assertCouncilFounder } from "@/lib/ai-council.server";
import {
  CouncilTaskError,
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
          return Response.json({ tasks: await listCouncilTasks(auth.userId) });
        } catch (err) {
          const msg = err instanceof Error ? err.message : "Failed to load council tasks.";
          return Response.json({ error: msg }, { status: 500 });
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
          const task = await mutateCouncilTask(auth.userId, body);
          return Response.json({ task }, { status: 201 });
        } catch (err) {
          if (err instanceof CouncilTaskError) {
            return Response.json({ error: err.message }, { status: err.status });
          }
          const msg = err instanceof Error ? err.message : "Failed to update council task.";
          return Response.json({ error: msg }, { status: 500 });
        }
      },
    },
  },
});
