import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";

/** Explicit one-video rebuild; reads the entire saved Mind, writes only its derived index. */
export const backfillProjectVideoOutline = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input) => z.object({ projectId: z.string().uuid(), contentId: z.string().uuid(), confirmed: z.literal(true) }).parse(input))
  .handler(async ({ data, context }) => {
    const { backfillVideoOutlineStep } = await import("@/lib/project-outline-backfill.server");
    return backfillVideoOutlineStep(context.supabase, context.userId, data.projectId, data.contentId);
  });