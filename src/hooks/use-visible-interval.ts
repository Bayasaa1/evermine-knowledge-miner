import { useEffect, useRef } from "react";

export function activeMiningInterval(jobs: readonly { status: string }[], delayMs: number): number | false {
  return jobs.some((job) => ["queued", "running", "paused_quota"].includes(job.status)) ? delayMs : false;
}

/** Imperative counterpart for media sessions; disposing removes both timer and listener. */
export function startVisibleInterval(callback: () => void, delayMs: number, target = document): () => void {
  let id: ReturnType<typeof setInterval> | null = null;
  let disposed = false;
  const stop = () => { if (id !== null) clearInterval(id); id = null; };
  const start = () => {
    if (!disposed && id === null) id = setInterval(() => {
      if (!disposed && target.visibilityState === "visible") callback();
    }, delayMs);
  };
  const onVisibility = () => {
    if (disposed) return;
    if (target.visibilityState === "visible") { callback(); start(); }
    else stop();
  };
  if (target.visibilityState === "visible") start();
  target.addEventListener("visibilitychange", onVisibility);
  return () => { if (disposed) return; disposed = true; stop(); target.removeEventListener("visibilitychange", onVisibility); };
}

/**
 * setInterval that only runs while the tab is actually visible.
 *
 * Background tabs used to keep polling every few seconds — draining battery,
 * data and server time for a screen nobody was looking at. When the tab comes
 * back the callback fires once immediately so the view is never stale.
 */
export function useVisibleInterval(callback: () => void, delayMs: number, enabled = true): void {
  const cb = useRef(callback);
  cb.current = callback;

  useEffect(() => {
    if (!enabled || delayMs <= 0 || typeof document === "undefined") return;
    return startVisibleInterval(() => cb.current(), delayMs);
  }, [delayMs, enabled]);
}
