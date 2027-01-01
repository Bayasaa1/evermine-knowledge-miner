import { miningLeaseState, type MiningJob } from "./mining-jobs";

function state(j: MiningJob, now: number) {
  if (j.status === "paused_user") return "paused";
  if (j.status === "running")
    return miningLeaseState(j.status, j.updatedAt, now) === "stale" ? "stale" : "active";
  if (j.status === "abandoned") return "failed";
  if (j.status === "done" || j.status === "stopped") return j.status;
  if (Date.parse(j.retryAfter ?? "") > now) return "cooling";
  return j.status === "error" ? "failed" : "ready";
}

export function snapshot(jobs: MiningJob[], now: number) {
  const s = {
    now,
    active: 0,
    ready: 0,
    stale: 0,
    paused: 0,
    cooling: 0,
    failed: 0,
    remaining: 0,
    processed: 0,
    retryAt: null as number | null,
    positions: new Map<string, number>(),
    pending: new Set<string>(),
    stalled: [] as MiningJob[],
  };
  for (const j of jobs) {
    const key = state(j, now);
    if (key === "stopped") continue;
    const n = Math.max(0, Math.min(j.totalChunks, j.nextIndex));
    s.positions.set(j.id, n);
    if (key === "done") continue;
    s[key]++;
    if (key === "cooling") s.retryAt = Math.min(s.retryAt ?? Infinity, Date.parse(j.retryAfter!));
    if (key === "stale") s.stalled.push(j);
    if (key === "paused" || j.status === "abandoned") continue;
    s.pending.add(j.id);
    s.remaining += j.totalChunks - n;
    s.processed += n;
  }
  return s;
}

type Sample = ReturnType<typeof snapshot>;
export function pace(start: Sample, end: Sample) {
  const elapsed = end.now - start.now;
  if (elapsed < 30000 || elapsed > 360000 || (!end.active && !end.ready)) return null;
  let gain = 0;
  for (const id of start.pending)
    gain += Math.max(0, (end.positions.get(id) ?? 0) - (start.positions.get(id) ?? 0));
  if (!gain) return null;
  const rate = (gain * 60000) / elapsed;
  return { rate: Math.round(rate * 100) / 100, minutes: Math.ceil(end.remaining / rate) };
}

const priorities = { failed: 0, stale: 1, progress: 2, done: 3 };
export function groupAlerts(jobs: MiningJob[], now: number) {
  const groups = new Map<
    string,
    { kind: keyof typeof priorities; job: MiningJob; count: number }
  >();
  const latest = new Map<string, MiningJob>();
  for (const j of jobs) {
    const old = latest.get(j.id);
    if (!old || old.updatedAt < j.updatedAt) latest.set(j.id, j);
  }
  for (const j of latest.values()) {
    const key = state(j, now);
    if (
      key === "paused" ||
      key === "stopped" ||
      (key === "done" && !(Date.parse(j.updatedAt) >= now - 86400000))
    )
      continue;
    const kind = key === "active" || key === "ready" || key === "cooling" ? "progress" : key;
    const id = JSON.stringify([kind, j.projectId ?? null]);
    const group = groups.get(id);
    if (!group) groups.set(id, { kind, job: j, count: 1 });
    else {
      group.count++;
      if (group.job.updatedAt < j.updatedAt) group.job = j;
    }
  }
  return [...groups.values()].sort(
    (a, b) =>
      priorities[a.kind] - priorities[b.kind] || b.job.updatedAt.localeCompare(a.job.updatedAt),
  );
}
