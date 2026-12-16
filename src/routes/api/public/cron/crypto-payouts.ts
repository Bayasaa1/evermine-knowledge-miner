/** Retired payment schedule; no fund transfers or wallet keys are used. */
import { createFileRoute } from "@tanstack/react-router";
import { authenticateCronRequest } from "@/integrations/supabase/cron-auth";

export const Route = createFileRoute("/api/public/cron/crypto-payouts")({
  server: {
    handlers: {
      POST: async ({ request }) => {
        const denied = await authenticateCronRequest(request);
        if (denied) return denied;
        // Compatibility endpoint for old schedules: direct payments never send funds.
        return new Response(JSON.stringify({ ok: true, retired: true, sent: 0 }), { headers: { "content-type": "application/json" } });
      },
    },
  },
});
