import { createFileRoute } from "@tanstack/react-router";
import { checkPublicHealth } from "@/lib/public-health.server";

async function health(head: boolean) {
  const { payload, observability, httpStatus } = await checkPublicHealth();
  const init = {
    status: httpStatus,
    headers: {
      "Cache-Control": "no-store, no-cache, must-revalidate",
      "Server-Timing": `db;dur=${observability.dbLatencyMs};desc="${observability.outcome}"`,
      "X-Health-Probe": observability.outcome,
    },
  };
  return head ? new Response(null, init) : Response.json(payload, init);
}

export const Route = createFileRoute("/api/public/health")({
  server: { handlers: { GET: () => health(false), HEAD: () => health(true) } },
});
