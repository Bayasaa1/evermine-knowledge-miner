import { readWithDeadline } from "@/integrations/supabase/read-deadline";
declare const __PAGES_SHA__: string;

export type HealthProbeOutcome = "ok" | "timeout" | "error";

export async function defaultProbeDb(signal: AbortSignal) {
  const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
  // Lightweight single-row reachability check avoids expensive exact full-table counts.
  const { error, status } = await readWithDeadline(
    (attempt) =>
      supabaseAdmin
        .from("projects")
        .select("id", { head: true })
        .limit(1)
        .abortSignal(attempt)
        .retry(false),
    10500,
    signal,
  );
  return !error && status >= 200 && status < 300;
}

export async function checkPublicHealth(deps?: {
  commitSha?: string;
  timeoutMs?: number;
  probeDb?: (signal: AbortSignal) => Promise<boolean>;
}) {
  // Pages supplies the SHA during the Git build, not necessarily at runtime.
  const built = typeof __PAGES_SHA__ === "string" ? __PAGES_SHA__ : "";
  const raw = deps?.commitSha ?? (built || process.env["CF_PAGES_COMMIT_SHA"] || "");
  const commitSha = /^[a-f0-9]{40}$/i.test(raw) ? raw.toLowerCase() : null;
  const rawTimeout = deps?.timeoutMs;
  const timeoutMs =
    typeof rawTimeout === "number" && Number.isFinite(rawTimeout)
      ? Math.min(22000, Math.max(50, Math.floor(rawTimeout)))
      : 22000;
  const controller = new AbortController();
  let timer: ReturnType<typeof setTimeout> | undefined;
  const startedAt = performance.now();
  let dbReachable = false;
  let outcome: HealthProbeOutcome = "error";
  let timedOut = false;
  try {
    const timeout = new Promise<boolean>((resolve) => {
      timer = setTimeout(() => {
        timedOut = true;
        resolve(false);
        controller.abort();
      }, timeoutMs);
    });
    const ok = await Promise.race([timeout, (deps?.probeDb ?? defaultProbeDb)(controller.signal)]);
    dbReachable = ok === true;
    outcome = dbReachable ? "ok" : timedOut ? "timeout" : "error";
  } catch (err) {
    timedOut ||= err instanceof Error && err.name === "TimeoutError";
    // Public responses must never include database diagnostics.
    outcome = timedOut ? "timeout" : "error";
  } finally {
    clearTimeout(timer);
  }
  const dbLatencyMs = Math.max(0, Math.round(performance.now() - startedAt));
  return {
    payload: {
      status: dbReachable ? "ok" : "degraded",
      timestamp: new Date().toISOString(),
      authMode: "direct",
      version: commitSha?.slice(0, 12) ?? "unknown",
      commitSha,
      dbReachable,
    },
    observability: {
      dbLatencyMs,
      outcome,
    },
    httpStatus: dbReachable ? 200 : 503,
  } as const;
}
