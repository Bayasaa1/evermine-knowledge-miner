import { createFileRoute } from "@tanstack/react-router";
import { guardApi } from "@/lib/api-guard.server";
export const Route = createFileRoute("/api/connectors/test")({
  server: {
    handlers: {
      POST: async ({ request }) => {
        const auth = await guardApi(request, "connectors-test", 20);
        if (auth instanceof Response) return auth;
        const { runConnectorDiagnostic } = await import("@/lib/connectors/diagnostic.server");
        return runConnectorDiagnostic(auth.userId, await request.json().catch(() => null));
      },
    },
  },
});
