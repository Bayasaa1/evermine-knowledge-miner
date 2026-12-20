import { targetUrl } from "../../supabase-project";
// Supabase configuration for independent deployments.
// Server-side Supabase client with service role key - bypasses RLS.
// Use this for admin operations in server functions and server routes only.
// For user-authenticated queries (with RLS), use the auth middleware instead.
import { createClient } from "@supabase/supabase-js";
import type { Database } from "./types";

import { createSupabaseFetch } from "./transport";
import { runtimeValue } from "@/lib/worker-context.server";

function createSupabaseAdminClient(SUPABASE_URL?: string, SUPABASE_SERVICE_ROLE_KEY?: string) {
  if (!SUPABASE_URL || !SUPABASE_SERVICE_ROLE_KEY) {
    const missing = [
      ...(!SUPABASE_URL ? ["SUPABASE_URL"] : []),
      ...(!SUPABASE_SERVICE_ROLE_KEY ? ["SUPABASE_SERVICE_ROLE_KEY"] : []),
    ];
    const message = `Missing Supabase environment variable(s): ${missing.join(", ")}.`;
    console.error(`[Supabase] ${message}`);
    throw new Error(message);
  }

  if (!SUPABASE_SERVICE_ROLE_KEY.startsWith("sb_secret_")) {
    throw new Error("Expected a server-only Supabase service key");
  }
  return createClient<Database>(SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY, {
    global: {
      fetch: createSupabaseFetch(SUPABASE_SERVICE_ROLE_KEY),
    },
    auth: {
      storage: undefined,
      persistSession: false,
      autoRefreshToken: false,
    },
  });
}

let cached:
  | {
      url: string | undefined;
      key: string | undefined;
      client: ReturnType<typeof createSupabaseAdminClient>;
    }
  | undefined;

// Server-side Supabase client with service role - bypasses RLS
// SECURITY: Only use this for trusted server-side operations, never expose to client code
// Load inside server handlers: const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
// Top-level import is safe only in other .server.ts modules - route files and *.functions.ts ship to the client bundle.
export const supabaseAdmin = new Proxy({} as ReturnType<typeof createSupabaseAdminClient>, {
  get(_, prop, receiver) {
    const url = targetUrl(runtimeValue("SUPABASE_URL"));
    const key = runtimeValue("SUPABASE_SERVICE_ROLE_KEY");
    if (!cached || cached.url !== url || cached.key !== key) {
      cached = { url, key, client: createSupabaseAdminClient(url, key) };
    }
    return Reflect.get(cached.client, prop, receiver);
  },
});
