import { createServerFn } from "@tanstack/react-start";
import { setResponseHeader } from "@tanstack/react-start/server";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { miningLaneEntries } from "@/lib/mining-key-entry";

// Native browser upload/decoding still needs Gemini access, but its lanes are
// selected by the same account/role resolver as the canonical mining worker.
export const getBrowserMiningKeys = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    setResponseHeader("Cache-Control", "private, no-store");
    const { geminiLaneKeyIds } = await import("@/lib/user-ai.server");
    const ids = await geminiLaneKeyIds(context.userId, "mine");
    if (!ids.length) return [];
    const {supabaseAdmin}=await import("@/integrations/supabase/client.server");
    const { data, error } = await supabaseAdmin.from("user_ai_keys")
      .select("id, user_id, api_key, label, rank, created_at")
      .eq("user_id", context.userId).eq("provider", "gemini").in("id", ids);
    if (error) throw new Error(error.message);
    return miningLaneEntries(data ?? [], context.userId, ids);
  });