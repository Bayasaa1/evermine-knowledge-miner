import { createFileRoute } from "@tanstack/react-router";
import { z } from "zod";
import { guardApi } from "@/lib/api-guard.server";
import { MiningRetryError, retryFailedMiningJobsForUser } from "@/lib/mining-retry.server";

const schema = z
  .object({
    jobIds: z.array(z.string()).optional(),
    projectId: z.string().optional(),
  })
  .strict();

export const Route = createFileRoute("/api/mining/retry-failed")({
  server: {
    handlers: {
      POST: async ({ request }) => {
        const auth = await guardApi(request, "mining-retry-failed", 6);
        if (auth instanceof Response) return auth;
        let input;
        try {
          const body = (await request.text()).trim();
          input = schema.parse(body ? JSON.parse(body) : {});
        } catch {
          return Response.json({ error: "Invalid retry request." }, { status: 400 });
        }
        try {
          return Response.json(
            await retryFailedMiningJobsForUser(auth.userId, input, { skipRateLimit: true }),
          );
        } catch (err) {
          if (err instanceof MiningRetryError) {
            return Response.json({ error: err.message }, { status: err.status });
          }
          return Response.json({ error: "Mining retry failed." }, { status: 500 });
        }
      },
    },
  },
});
