/**
 * Background quota-resume worker.
 *
 * Picks up mining jobs that were paused when the free AI quota ran out and
 * mines their next 5-minute checkpoint. Progress is never lost: each job keeps
 * its chunk plan, its already-mined checkpoints and the index to resume from.
 */
import { createFileRoute } from "@tanstack/react-router";
import { isAuthorizedCaller } from "@/lib/crypto-send";
import { authenticateCronRequest } from "@/integrations/supabase/cron-auth";

import { MAX_JOBS_PER_RUN, runMiningBatch } from "@/lib/mining-batch";
/** Permanent failures (bad link, unsupported video) stop after this many tries. */
const MAX_ATTEMPTS = 4;

export const Route = createFileRoute("/api/public/cron/resume-mining")({
  server: {
    handlers: {
      POST: async ({ request }) => {
        const denied = await authenticateCronRequest(request);
        if (denied) {
          // Also accept the project-owned mining cron key (LOVABLE_CRON_SECRET
          // is platform-managed and unreadable, so pg_cron uses this one).
          if (!isAuthorizedCaller(request.headers.get("authorization"), process.env["MINING_CRON_SECRET"])) return denied;
        }

        // Always await the mining pass: a background promise after an early
        // 202 is killed by the runtime and leaves the job locked with no progress.
        try {
          const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
          const { data: state, error } = await supabaseAdmin.from("mining_worker_state")
            .select("phase,cursors,token").eq("name", "resume-mining").maybeSingle();
          if (error) throw error;
          return await runMiningWorker(state ?? { phase: 0, cursors: {}, token: null });
        } catch (err) {
          // PostgREST errors are plain objects; String(err) would log "[object Object]".
          const message = err instanceof Error ? err.message : (() => { try { return JSON.stringify(err); } catch { return String(err); } })();
          return json({ error: message }, 500);
        }
      },
    },
  },
});

/** One checkpoint or one independent maintenance unit per invocation. */
async function runMiningWorker(state: { phase: number; cursors: unknown; token: string | null }): Promise<Response> {
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { analyzeYoutubeVideo } = await import("@/lib/youtube-mine.server");
    const { unpackInstructions, isQuotaMessage, quotaRetryAfter } = await import("@/lib/mining-jobs");

    // Global switch: while paused or in global backoff, exit before any Gemini call.
    const { miningGateReason, allKeysResting, GLOBAL_BACKOFF_MS } = await import("@/lib/mining-control");
    const { data: control } = await supabaseAdmin.from("mining_control").select("mining_paused,backoff_until").eq("id", true).maybeSingle();
    const gate = miningGateReason(control ?? null);
    if (gate) return json({ ok: true, skipped: gate, scanned: 0, resumed: 0, paused: 0, saved: 0, rooted: 0 }, 200);
    const { data: keyRows } = await supabaseAdmin.from("user_ai_keys").select("enabled,status,cooldown_until").eq("provider", "gemini");
    if (allKeysResting(keyRows ?? [])) {
      await supabaseAdmin.from("mining_control").update({ backoff_until: new Date(Date.now() + GLOBAL_BACKOFF_MS).toISOString() }).eq("id", true);
      return json({ ok: true, skipped: "all_keys_resting", scanned: 0, resumed: 0, paused: 0, saved: 0, rooted: 0 }, 200);
    }
    const deadline = Date.now() + 4 * 60_000;
    const saved = 0;
    // Read readiness without claiming jobs on a save/maintenance invocation.
    // The batch RPC reclaims stale jobs atomically; never reset running rows en masse.
    const { MINING_LEASE_STALE_MS } = await import("@/lib/mining-jobs");
    const { data: ready, error: readyError } = await supabaseAdmin.from("mining_jobs")
      .select("id").in("status", ["paused_quota", "queued", "running", "error"])
      .neq("source_kind", "upload")
      .or(`status.neq.running,updated_at.lt.${new Date(Date.now() - MINING_LEASE_STALE_MS).toISOString()}`)
      .or(`retry_after.is.null,retry_after.lte.${new Date().toISOString()}`)
      .limit(1).maybeSingle();
    if (readyError) throw readyError;
    const { maintenanceTurn, savePendingMiningMind, runMiningMaintenance } = await import("@/lib/mining-worker-maintenance.server");
    if (maintenanceTurn(state.cursors, !!ready)) {
      const token = crypto.randomUUID();
      const { data: leases, error: leaseError } = await supabaseAdmin.rpc("claim_mining_worker", { p_token: token });
      if (leaseError) throw leaseError;
      const maintenance = leases?.[0];
      // A busy maintenance lease does not block other users' mining checkpoints.
      if (maintenance) {
        try {
          await supabaseAdmin.from("mining_jobs")
            .update({ status: "queued", attempts: 0, retry_after: null })
            .eq("status", "abandoned").neq("source_kind", "upload")
            .or("last_error.ilike.%location is not supported%,last_error.ilike.%high demand%,last_error.ilike.%error code: 52%,last_error.ilike.%invalid argument%,last_error.ilike.%timed out%,last_error.ilike.%timeout%");
          const cursors = { ...(maintenance.cursors as Record<string, string> ?? {}) };
          const pending = await savePendingMiningMind(supabaseAdmin, cursors);
          // Claimed jobs disappear from readiness; they still consume their owners' quota.
          const { data: activeJob, error: activeError } = !ready && !pending.handled
            ? await supabaseAdmin.from("mining_jobs").select("id").eq("status", "running")
              .neq("source_kind", "upload").limit(1).maybeSingle()
            : { data: null, error: null };
          if (activeError) throw activeError;
          // AI-using maintenance never competes with queued or running mining.
          const next = pending.handled || ready || activeJob
            ? { phase: maintenance.phase, cursors: pending.cursors }
            : await runMiningMaintenance(supabaseAdmin, { ...maintenance, cursors: pending.cursors });
          const { error: stateError } = await supabaseAdmin.from("mining_worker_state")
            .update({ ...next, cursors: { ...next.cursors, lastWork: "maintenance" } })
            .eq("name", "resume-mining").eq("token", token);
          if (stateError) throw stateError;
          // A save turn with nothing to save mines this minute instead of idling;
          // real save or repair work keeps its own invocation.
          if (pending.handled || !ready) return json({ ok: true, scanned: 0, resumed: 0, paused: 0, saved: pending.saved, rooted: 0 }, 200);
        } finally {
          await supabaseAdmin.from("mining_worker_state")
            .update({ token: null, lease_until: new Date().toISOString() })
            .eq("name", "resume-mining").eq("token", token);
        }
      }
    }
    const { data: jobs, error: claimError } = await supabaseAdmin.rpc("claim_mining_jobs_batch", {
      p_limit: MAX_JOBS_PER_RUN, p_stale_minutes: 6,
    });
    if (claimError) throw claimError;
    // Persist before slow checkpoints; saving gets a separate CPU budget next.
    const { error: turnError } = await supabaseAdmin.from("mining_worker_state")
      .update({ cursors: { ...(state.cursors as Record<string, string> ?? {}), lastWork: "mining" } })
      .eq("name", "resume-mining").is("token", null);
    if (turnError) throw turnError;

    let resumed = 0;
    let paused = 0;

    // Quota belongs to one person's keys: only that person's videos wait.
    const quotaUsers = new Set<string>();

    const outcomes = await runMiningBatch(jobs ?? [], async (candidate) => {
      // Hydrate only the atomically claimed row, not the whole queue's payloads.
      const { data: job, error: rowError } = await supabaseAdmin.from("mining_jobs").select("*")
        .eq("id", candidate.id).eq("status", "running").eq("updated_at", candidate.updated_at).maybeSingle();
      if (rowError) throw rowError;
      if (!job) return;
      const lease = candidate.updated_at;
      // Claims use privileged access: recheck suspension before any mining call.
      const { data: banned, error: banError } = await supabaseAdmin.rpc("is_banned", { _user_id: job.user_id });
      if (banError || banned !== false) {
        await supabaseAdmin.from("mining_jobs").update({ status: banError ? "queued" : "stopped" })
          .eq("id", job.id).eq("status", "running").eq("updated_at", lease);
        if (banError) throw banError;
        return;
      }
      const recoverable = (job.attempts ?? 0) < MAX_ATTEMPTS ||
        /empty video analysis|cannot read properties|quota|gemini key|error code: 52\d|50[234]|timed? ?out|invalid argument|high demand|location is not supported/i.test(job.last_error ?? "");
      if (!recoverable) {
        await supabaseAdmin.from("mining_jobs").update({ status: "abandoned" })
          .eq("id", job.id).eq("status", "running").eq("updated_at", lease);
        return;
      }
      if ((job.attempts ?? 0) >= MAX_ATTEMPTS) job.attempts = MAX_ATTEMPTS - 2;
      if (Date.now() > deadline || quotaUsers.has(job.user_id)) {
        await supabaseAdmin.from("mining_jobs").update({ status: "queued" })
          .eq("id", job.id).eq("status", "running").eq("updated_at", lease);
        return;
      }
      const chunks = (Array.isArray(job.chunks) ? job.chunks : []) as {
        start: number;
        end: number;
      }[];
      let results = (Array.isArray(job.results) ? job.results : []) as unknown[];
      let index = job.next_index ?? 0;
      if (index >= chunks.length) {
        await supabaseAdmin.from("mining_jobs").update({ status: "done" }).eq("id", job.id).eq("status", "running").eq("updated_at", lease);
        return;
      }
      // Same context the creator's tab uses: speaker hint, source metadata
      // and the chosen output language all live in the packed column.
      const packed = unpackInstructions(job.custom_instructions ?? "");
      let assessment = {
        videoContext: job.video_context,
        primaryFocus: job.primary_focus,
        ...packed,
      };
      if (job.persona_id && !packed.speakerIdentity.trim()) {
        const { data: persona } = await supabaseAdmin.from("creator_personas").select("name").eq("id", job.persona_id).maybeSingle();
        const { withOwnerIdentity } = await import("@/lib/mining-jobs");
        assessment = withOwnerIdentity(assessment, persona?.name);
      }

      // Mining runs on the job owner's own key, never on shared platform
      // credit. A job whose owner has not saved a key yet cannot be mined
      // in the background — it waits with a clear reason instead of
      // burning attempts.
      const { runGeminiRoleWithFallback } = await import("@/lib/user-ai.server");
      const hasMiningKey = await runGeminiRoleWithFallback(job.user_id, "mine", async (_credential, key) => key).catch(() => null);
      if (!hasMiningKey) {
        await supabaseAdmin
          .from("mining_jobs")
          .update({
            status: "paused_quota",
            last_error:
              "Choose and test a Gemini key for Mining videos in API Manager so background mining can continue.",
            retry_after: quotaRetryAfter("No working key"),
          })
          .eq("id", job.id).eq("status", "running").eq("updated_at", lease);
        return;
      }
      // One checkpoint only; later invocations continue the saved plan.
      while (index < chunks.length && Date.now() < deadline) {
        const chunk = chunks[index];
        if (!chunk) break;
        // Claim the part (fresh updated_at) so an open tab leaves it alone.
        try {
          const { tryTranscriptMine } = await import("@/lib/youtube-mine.server");
          const fast = await tryTranscriptMine({
            url: job.source_url,
            startSec: chunk.start,
            endSec: chunk.end,
            assessment,
            usage: { userId: job.user_id, videoLabel: job.source_label ?? job.source_url, videoId: job.source_url, jobId: job.id },
          });
          const { value: mined, key } = fast ? { value: fast, key: { apiKey: "" } } : await runGeminiRoleWithFallback(job.user_id, "mine", (credential) =>
            analyzeYoutubeVideo({
              url: job.source_url,
              startSec: chunk.start,
              endSec: chunk.end,
              assessment,
              credential,
              usage: {
                userId: job.user_id,
                videoLabel: job.source_label ?? job.source_url,
                videoId: job.source_url,
                jobId: job.id,
              },
            }),
          );
          const nextResults = [...results, { ...mined, window: { start: chunk.start, end: chunk.end } }];
          const { data: savedRow } = await supabaseAdmin
            .from("mining_jobs")
            .update({
              results: nextResults as never,
              next_index: index + 1,
              status: index + 1 >= chunks.length ? "done" : "queued",
              last_error: null,
              retry_after: null,
              // Real progress clears the failure budget.
              attempts: 0,
              ...(key.apiKey ? { ai_credential: key.apiKey } : {}),
            })
            .eq("id", job.id)
            // An open tab already saved this part: never append it twice.
            .eq("next_index", index)
            .eq("status", "running")
            .eq("updated_at", lease)
            .select("id");
          if (!savedRow || savedRow.length === 0) break;
          results = nextResults;
          index += 1;
          resumed += 1;
          break;
        } catch (err) {
          const message = err instanceof Error ? err.message : String(err);
          const quota = isQuotaMessage(message);
          const { httpStatusOf } = await import("@/lib/retry");
          const providerStatus = httpStatusOf(err) ?? (err as { httpStatus?: number })?.httpStatus;
          // An empty AI answer on one part must never strand the whole
          // video: after repeated empty answers, mark that one part as
          // skipped (flagged for later repair) and continue with the next.
          const empty = /empty video analysis/i.test(message);
          // A part under 30s (old plans had 1-second tails) is rejected by
          // Gemini as "invalid argument"; skip it instead of failing the video.
          const tiny = !quota && chunk.end - chunk.start < 30;
          if (tiny || (empty && (job.attempts ?? 0) + 1 >= MAX_ATTEMPTS - 1)) {
            const nextResults = [
              ...results,
              {
                journal: [], transcript: [], knowledge: [], screenItems: [],
                skipped: true, skipReason: message.slice(0, 200),
                window: { start: chunk.start, end: chunk.end },
              },
            ];
            const { data: skippedRow } = await supabaseAdmin
              .from("mining_jobs")
              .update({
                results: nextResults as never,
                next_index: index + 1,
                status: index + 1 >= chunks.length ? "done" : "queued",
                last_error: `Part ${index + 1} skipped: AI returned nothing for it.`,
                retry_after: null,
                attempts: 0,
              })
              .eq("id", job.id)
              .eq("next_index", index)
              .eq("status", "running").eq("updated_at", lease)
              .select("id");
            if (!skippedRow || skippedRow.length === 0) break;
            results = nextResults;
            index += 1;
            job.attempts = 0;
            break;
          }
          // Quota is transient and does not count against the budget;
          // every other failure does, with growing backoff between tries.
          const tries = quota ? (job.attempts ?? 0) : (job.attempts ?? 0) + 1;
          // A permanent failure that used up its tries is abandoned so it
          // never blocks the worker queue again; the creator can still
          // retry it by hand from the Studio.
          const giveUp = !quota && tries >= MAX_ATTEMPTS;
          await supabaseAdmin
            .from("mining_jobs")
            .update({
              status: providerStatus === 403 || providerStatus === 422 ? "stopped" : quota ? "paused_quota" : giveUp ? "abandoned" : "error",
              last_error: message.slice(0, 500),
              attempts: tries,
              retry_after: quotaRetryAfter(message),
            })
            .eq("id", job.id).eq("status", "running").eq("updated_at", lease);
          paused += 1;
          if (quota) quotaUsers.add(job.user_id);
          break;
        }
      }
      // Finalization is rescued in its own invocation, after durable progress.
      // A creator pause/stop mid-run must win over this worker.
      const { data: fresh } = await supabaseAdmin
        .from("mining_jobs")
        .select("status")
        .eq("id", job.id)
        .maybeSingle();
      if (fresh && (fresh.status === "paused_user" || fresh.status === "stopped")) return;
    });
    const failed = outcomes.filter((outcome) => outcome.status === "rejected").length;

    // Saving gets the next independent invocation, even while this queue is busy.
    const rooted = 0;
    return json({ ok: true, scanned: jobs?.length ?? 0, resumed, paused, saved, rooted, failed }, 200);
}

function json(payload: unknown, status: number) {
  return new Response(JSON.stringify(payload), {
    status,
    headers: { "Content-Type": "application/json" },
  });
}
