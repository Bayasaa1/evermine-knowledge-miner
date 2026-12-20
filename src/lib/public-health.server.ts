declare const __PAGES_SHA__: string;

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
  commitSha?: string;
  probeDb?: (signal: AbortSignal) => Promise<boolean>;
}) {
  // Pages supplies the SHA during the Git build, not necessarily at runtime.
  const built = typeof __PAGES_SHA__ === "string" ? __PAGES_SHA__ : "";
  const raw = deps?.commitSha ?? (built || process.env["CF_PAGES_COMMIT_SHA"] || "");
  const commitSha = /^[a-f0-9]{40}$/i.test(raw) ? raw.toLowerCase() : null;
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
      authMode: "direct",
      version: commitSha?.slice(0, 12) ?? "unknown",
      commitSha,
      dbReachable,
    },
    httpStatus: dbReachable ? 200 : 503,
  } as const;
}
