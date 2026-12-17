// Keep in sync with cancel_my_queued_mining (migration 0072).
const cancellable = new Set(["queued", "waiting", "error", "paused_user", "paused_quota"]);

export function canClearBacklog(jobs: readonly { status: string }[]) {
  return jobs.some((job) => cancellable.has(job.status));
}
