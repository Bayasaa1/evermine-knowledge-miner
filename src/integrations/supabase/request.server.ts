import { targetUrl } from "../../supabase-project";
import { createClient } from "@supabase/supabase-js";
import { runtimeValue } from "@/lib/worker-context.server";
import { createSupabaseFetch, publicKey } from "./transport";
import type { Database } from "./types";

/** Anonymous or user-scoped RLS client. Never substitute an admin key here. */
export function requestClient(token?: string) {
  const url = targetUrl(runtimeValue("SUPABASE_URL") || runtimeValue("VITE_SUPABASE_URL"));
  const key =
    runtimeValue("SUPABASE_PUBLISHABLE_KEY") ||
    runtimeValue("VITE_SUPABASE_PUBLISHABLE_KEY") ||
    import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY;
  if (!url || !key) throw new Error("Missing SUPABASE_URL or SUPABASE_PUBLISHABLE_KEY");
  if (token?.startsWith("sb_")) throw new Error("Expected a Supabase user access token");
  const publishable = publicKey(key);
  return createClient<Database>(url, publishable, {
    global: {
      fetch: createSupabaseFetch(publishable),
      ...(token ? { headers: { Authorization: `Bearer ${token}` } } : {}),
    },
    auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
  });
}
