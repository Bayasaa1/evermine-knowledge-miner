import { CALLBACK_PATH } from "@/lib/google-oauth";
// Supabase configuration for independent deployments.
import { createClient } from "@supabase/supabase-js";
import type { Database } from "./types";
import { createSupabaseFetch, publicKey } from "./transport";

function createSupabaseClient() {
  // Static property access lets Vite inline just these two public values.
  const SUPABASE_URL = import.meta.env.VITE_SUPABASE_URL || process.env["SUPABASE_URL"];
  const SUPABASE_PUBLISHABLE_KEY =
    import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY || process.env["SUPABASE_PUBLISHABLE_KEY"];

  if (!SUPABASE_URL || !SUPABASE_PUBLISHABLE_KEY) {
    const missing = [
      ...(!SUPABASE_URL ? ["SUPABASE_URL"] : []),
      ...(!SUPABASE_PUBLISHABLE_KEY ? ["SUPABASE_PUBLISHABLE_KEY"] : []),
    ];
    const message = `Missing Supabase environment variable(s): ${missing.join(", ")}.`;
    console.error(`[Supabase] ${message}`);
    throw new Error(message);
  }

  const key = publicKey(SUPABASE_PUBLISHABLE_KEY);
  return createClient<Database>(SUPABASE_URL.trim(), key, {
    global: {
      fetch: createSupabaseFetch(key),
    },
    auth: {
      flowType: "pkce",
      // The callback explicitly exchanges its one-time code. Other links use SDK detection.
      detectSessionInUrl:
        typeof window === "undefined" ||
        window.location.pathname.replace(/\/+$/, "") !== CALLBACK_PATH,
      persistSession: true,
      autoRefreshToken: true,
    },
  });
}

let _supabase: ReturnType<typeof createSupabaseClient> | undefined;

// Import the supabase client like this:
// import { supabase } from "@/integrations/supabase/client";
export const supabase = new Proxy({} as ReturnType<typeof createSupabaseClient>, {
  get(_, prop, receiver) {
    if (!_supabase) _supabase = createSupabaseClient();
    return Reflect.get(_supabase, prop, receiver);
  },
});
