import { createFileRoute } from "@tanstack/react-router";
import { checkPublicHealth } from "@/lib/public-health.server";

async function health(head: boolean) {
  const { payload, httpStatus } = await checkPublicHealth();
  const init = {
    status: httpStatus,
    headers: { "Cache-Control": "no-store, no-cache, must-revalidate" },
  };
  return head ? new Response(null, init) : Response.json(payload, init);
}

export const Route = createFileRoute("/api/public/health")({
  server: { handlers: { GET: () => health(false), HEAD: () => health(true) } },
});
