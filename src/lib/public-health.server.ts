import { isDirectSupabaseAuth } from "@/auth-mode";

async function defaultProbeDb(signal: AbortSignal) {
  const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
  const { error } = await supabaseAdmin
    .from("projects")
    .select("id", { head: true, count: "exact" })
    .limit(1)
    .abortSignal(signal);
  return !error;
}

export async function checkPublicHealth(deps?: {
  directAuthFlag?: string | undefined;
  probeDb?: (signal: AbortSignal) => Promise<boolean>;
}) {
  const controller = new AbortController();
  let timer: ReturnType<typeof setTimeout> | undefined;
  let dbReachable = false;
  try {
    const timeout = new Promise<boolean>((resolve) => {
      timer = setTimeout(() => {
        resolve(false);
        controller.abort();
      }, 2500);
    });
    dbReachable =
      (await Promise.race([timeout, (deps?.probeDb ?? defaultProbeDb)(controller.signal)])) ===
      true;
  } catch {
    // Public responses must never include database diagnostics.
  } finally {
    clearTimeout(timer);
  }
  return {
    payload: {
      status: dbReachable ? "ok" : "degraded",
      timestamp: new Date().toISOString(),
      authMode: isDirectSupabaseAuth(
        deps?.directAuthFlag ?? process.env["VITE_DIRECT_SUPABASE_AUTH"],
      )
        ? "direct"
        : "lovable",
      dbReachable,
    },
    httpStatus: dbReachable ? 200 : 503,
  } as const;
}
