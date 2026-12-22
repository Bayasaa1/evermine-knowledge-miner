/** Alternate independent save/maintenance and checkpoint CPU budgets. */
export function maintenanceTurn(cursors: unknown, hasMiningJobs: boolean) {
  return !hasMiningJobs || (cursors as Record<string, string> | null)?.["lastWork"] === "mining";
}

import { PARTIAL_SAVE_EVERY } from "@/lib/mining-jobs";

/** How many videos' last mined-so-far save the worker remembers. */
const PARTIAL_MEMORY = 30;

/** Video id -> part count at its last mined-so-far save (older single-video cursors included). */
function partialSaved(cursors: Record<string, string>): Record<string, number> {
  let map: Record<string, unknown> = {};
  try { map = JSON.parse(cursors["partialSaved"] ?? "{}") as Record<string, unknown>; } catch { /* unreadable memory only costs one extra save */ }
  if (cursors["partialJob"] && cursors["partialIndex"]) map = { ...map, [cursors["partialJob"]]: Number(cursors["partialIndex"]) };
  return Object.fromEntries(Object.entries(map).filter((entry): entry is [string, number] =>
    /^[\w-]+$/.test(entry[0]) && typeof entry[1] === "number" && Number.isFinite(entry[1])));
}

function rememberPartial(cursors: Record<string, string>, id: string, index: number): Record<string, string> {
  const { partialJob: _job, partialIndex: _index, ...rest } = cursors;
  const entries = Object.entries(partialSaved(cursors)).filter(([key]) => key !== id);
  entries.push([id, index]);
  return { ...rest, partialSaved: JSON.stringify(Object.fromEntries(entries.slice(-PARTIAL_MEMORY))) };
}

/** Finished jobs always win; partial saves never claim or finish a mining job. */
export async function savePendingMiningMind(
  admin: any,
  cursors: Record<string, string>,
  finalize = async (job: any, opts: { partial?: { done: number; total: number }; deferTopics: boolean }) => {
    const { finalizeMiningJob } = await import("@/lib/finalize-job.server");
    return finalizeMiningJob(admin, job, opts);
  },
) {
  // Id cursor walks past finished jobs that cannot be saved, so one bad row never blocks maintenance.
  // After a wrapped done pass, maintenance runs once, then partial saves get one turn.
  const skipDone = cursors["skipDone"] === "1";
  if (skipDone) { const { skipDone: _s, ...rest } = cursors; cursors = rest; }
  let query = admin.from("mining_jobs").select("id,updated_at")
    .eq("status", "done").is("vault_id", null);
  if (cursors["doneJob"]) query = query.gt("id", cursors["doneJob"]);
  let row: any = null; let error: any = null;
  if (!skipDone) ({ data: row, error } = await query.order("id").limit(1).maybeSingle());
  if (error) throw error;
  let partial = false;
  if (!row && cursors["doneJob"]) {
    const { doneJob: _wrapped, ...rest } = cursors;
    return { handled: false, saved: 0, cursors: { ...rest, skipDone: "1" } };
  }
  if (!row) {
    query = admin.from("mining_jobs").select("id,updated_at")
      .in("status", ["queued", "paused_quota", "error"])
      .is("vault_id", null).gt("next_index", 0).neq("source_kind", "upload");
    // A saved video comes back only after PARTIAL_SAVE_EVERY more parts, so
    // several waiting videos can never take turns rewriting unchanged Minds.
    const saved = partialSaved(cursors);
    const ids = Object.keys(saved);
    if (ids.length) {
      query = query.or([
        `id.not.in.(${ids.join(",")})`,
        ...ids.map((id) => `and(id.eq.${id},next_index.gte.${(saved[id] ?? 0) + PARTIAL_SAVE_EVERY})`),
      ].join(","));
    }
    ({ data: row, error } = await query.order("created_at").limit(1).maybeSingle());
    if (error) throw error;
    partial = true;
  }
  if (!row) return { handled: false, saved: 0, cursors };
  const { data: job, error: jobError } = await admin.from("mining_jobs").select("*")
    .eq("id", row.id).eq("updated_at", row.updated_at).maybeSingle();
  if (jobError) throw jobError;
  const nextCursors = partial ? cursors : { ...cursors, doneJob: row.id };
  if (!job) return { handled: true, saved: 0, cursors: nextCursors };
  const vaultId = await finalize(job, {
    deferTopics: true,
    ...(partial ? { partial: { done: job.next_index, total: Array.isArray(job.chunks) ? job.chunks.length : 0 } } : {}),
  });
  return {
    handled: true,
    saved: vaultId ? 1 : 0,
    cursors: partial ? rememberPartial(cursors, job.id, job.next_index) : nextCursors,
  };
}

/** One persisted maintenance unit per invocation; never scans bulk payloads. */
export async function runMiningMaintenance(admin: any, state: { phase: number; cursors: unknown }) {
  const cursors = { ...(state.cursors as Record<string, string> ?? {}) };
  const phase = state.phase % 6;
  if (phase === 5) return { phase: 0, cursors: await runOutlineBackfill(admin, cursors) };
  const table = phase === 0 || phase === 2 ? "mining_jobs" : phase === 4 ? "projects" : "project_content";
  let query = admin.from(table).select(phase === 4 ? "id,user_id" : "id");
  if (phase === 0) query = query.eq("status", "done").is("vault_id", null);
  if (phase === 2) query = query.neq("status", "done").neq("status", "running").is("vault_id", null).neq("source_kind", "upload");
  // Pass a JSON string: a raw array reaches Postgres unserialized and dies
  // with 22P02 (invalid input syntax for type json), stalling the worker.
  // Phase 1 walks ids only; the unindexed transcript containment test runs on
  // one row per turn below, never as a whole-table scan.
  const cursor = cursors[String(phase)];
  if (cursor) query = query.gt("id", cursor);
  const { data: row, error } = await query.order("id").limit(1).maybeSingle();
  if (error) throw error;
  // End of a sweep: wrap on the next turn of this phase.
  if (!row) delete cursors[String(phase)];
  else {
    const deadline = Date.now() + 90_000;
    if (phase === 0) {
      const { data: job, error: jobError } = await admin.from("mining_jobs").select("*").eq("id", row.id).eq("status", "done").is("vault_id", null).maybeSingle();
      if (jobError) throw jobError;
      if (job) {
        const { finalizeMiningJob } = await import("@/lib/finalize-job.server");
        await finalizeMiningJob(admin, job, { deferTopics: true });
      }
    } else if (phase === 1) {
      const { data: content, error: contentError } = await admin.from("project_content").select("transcript,updated_at").eq("id", row.id).contains("transcript", JSON.stringify([{ timestamp: "" }])).maybeSingle();
      if (contentError) throw contentError;
      if (content && Array.isArray(content.transcript)) {
        const { repairTimingsLocal } = await import("@/lib/repair-timings");
        const { error: writeError } = await admin.from("project_content").update({ transcript: repairTimingsLocal(content.transcript) }).eq("id", row.id).eq("updated_at", content.updated_at);
        if (writeError) throw writeError;
      }
    } else if (phase === 2) {
      // Idle maintenance restores missing links only. Repairs that spend
      // quota on a finished video require an explicit creator action.
      const { data: job, error: jobError } = await admin.from("mining_jobs")
        .select("id,user_id,persona_id,project_id,source_url,status,updated_at,vault_id")
        .eq("id", row.id).neq("status", "done").neq("status", "running").is("vault_id", null).maybeSingle();
      if (jobError) throw jobError;
      if (job) {
        const { linkCompletedSource } = await import("./mining-completion.server");
        await linkCompletedSource(admin, job);
      }
    } else if (phase === 3) {
      const { reviewFinishedJournals } = await import("@/lib/journal-review.server");
      await reviewFinishedJournals(admin, deadline, row.id);
    } else {
      const { growProjectTopics } = await import("@/lib/topic-map.server");
      await growProjectTopics(admin, row.user_id, row.id, 1);
    }
    cursors[String(phase)] = row.id;
  }
  return { phase: phase + 1, cursors };
}
/**
 * Phase 5: upgrade older finished videos to evidence-grounded outlines, one
 * checkpointed segment per turn, on the owner's free Gemini keys only.
 */
export async function runOutlineBackfill(
  admin: any,
  cursors: Record<string, string>,
  step = async (userId: string, projectId: string, contentId: string) => {
    const { backfillVideoOutlineStep } = await import("@/lib/project-outline-backfill.server");
    return backfillVideoOutlineStep(admin, userId, projectId, contentId, 1);
  },
) {
  const { OUTLINE_EXTRACTION_VERSION } = await import("@/lib/project-outline-backfill");
  const { ARTIFACTS_VERSION } = await import("@/lib/outline-artifacts");
  let cursor = cursors["5"];
  // Scan a few lightweight rows past already-covered videos; never read payloads here.
  for (let scanned = 0; scanned < 25; scanned++) {
    let query = admin.from("project_content").select("id,project_id,user_id").not("mind_id", "is", null);
    if (cursor) query = query.gt("id", cursor);
    const { data: row, error } = await query.order("id").limit(1).maybeSingle();
    if (error) throw error;
    if (!row) { const { "5": _w, ...rest } = cursors; return rest; }
    // Read only this video's version and artifact list, never the whole outline blob.
    const path = `outline->videos->${row.id}`;
    const { data: entry, error: outlineErr } = await admin.from("project_outlines").select(`ver:${path}->coverage->>extractionVersion,code:${path}->codeSnippets,av:${path}->>artifactsVersion`).eq("project_id", row.project_id).maybeSingle();
    if (outlineErr) return { ...cursors, outlineError: String(outlineErr.message ?? outlineErr).slice(0, 200) };
    // Covered = audited at the current version and already carrying the deterministic artifacts.
    const covered = String(entry?.ver ?? "") === String(OUTLINE_EXTRACTION_VERSION) && Array.isArray(entry?.code) && String(entry?.av ?? "") === String(ARTIFACTS_VERSION);
    if (covered) { cursor = row.id; continue; }
    try {
      const result = await step(row.user_id, row.project_id, row.id);
      const { outlineError: _error, ...clean } = cursors;
      // Stay on an unfinished video so its next segment resumes from the checkpoint.
      return result.done ? { ...clean, "5": row.id } : cursor ? { ...clean, "5": cursor } : (({ "5": _c, ...rest }) => rest)(clean);
    } catch (e) {
      const message = e instanceof Error ? e.message : String(e);
      // Exhausted or missing free keys: retry the same video later instead of skipping it.
      if (/quota|429|exhaust|free gemini key|no .*key|rate/i.test(message)) {
        return cursor ? { ...cursors, "5": cursor, outlineError: message.slice(0, 200) } : { ...cursors, outlineError: message.slice(0, 200) };
      }
      return { ...cursors, "5": row.id, outlineError: `${row.id}: ${message.slice(0, 200)}` };
    }
  }
  return cursor ? { ...cursors, "5": cursor } : cursors;
}

/** Null means this invocation may run a mining batch. */
export async function workerTurn(admin: any, ready: boolean, blocked: boolean, save = savePendingMiningMind) {
  // Always claim the cursor row, even for a mining marker. The RPC seeds
  // missing state and replaces expired tokens atomically on the DB clock.
  const token = crypto.randomUUID();
  const { data: leases, error: leaseError } = await admin.rpc("claim_mining_worker", { p_token: token });
  if (leaseError) throw leaseError;
  const maintenance = leases?.[0];
  // A busy maintenance lease does not block other users' mining checkpoints.
  if (maintenance) {
    try {
      const maintain = blocked || maintenanceTurn(maintenance.cursors, ready);
      const cursors = { ...(maintenance.cursors as Record<string, string> ?? {}) };
      const pending = maintain ? await save(admin, cursors)
        : { handled: false, saved: 0, cursors };
      // Claimed jobs disappear from readiness; they still consume their owners' quota.
      const { data: activeJob, error: activeError } = !blocked && !ready && !pending.handled
        ? await admin.from("mining_jobs").select("id").eq("status", "running")
          .neq("source_kind", "upload").limit(1).maybeSingle()
        : { data: null, error: null };
      if (activeError) throw activeError;
      // AI-using maintenance never competes with queued or running mining.
      const next = pending.handled || (blocked ? maintenance.phase % 6 > 1 : ready || activeJob)
        ? { phase: maintenance.phase, cursors: pending.cursors }
        : await runMiningMaintenance(admin, { ...maintenance, cursors: pending.cursors });
      const { error: stateError } = await admin.from("mining_worker_state")
        .update({ ...next, cursors: { ...next.cursors, lastWork: !blocked && ready && !pending.handled ? "mining" : "maintenance" } })
        .eq("name", "resume-mining").eq("token", token);
      if (stateError) throw stateError;
      // A save turn with nothing to save mines this minute instead of idling;
      // real save or repair work keeps its own invocation.
      if (blocked || pending.handled || !ready) return { saved: pending.saved };
    } finally {
      await admin.from("mining_worker_state")
        .update({ token: null, lease_until: new Date().toISOString() })
        .eq("name", "resume-mining").eq("token", token);
    }
  }
  return blocked ? { saved: 0 } : null;
}
