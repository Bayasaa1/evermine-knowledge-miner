import type { Chunk } from "@/lib/chunking";
import { CHUNK_SECONDS } from "@/lib/chunking";
import type { ChunkResult } from "@/lib/gemini";

/** Answers collected by the pre-mining assessment wizard. */
export type Assessment = {
  videoContext: string;
  primaryFocus: string;
  customInstructions: string;
  /** Podcast diarization hint, e.g. "Host: Batbold, Guest: Elon Musk". */
  speakerIdentity: string;
  /** Auto-extracted YouTube metadata, injected into the Gemini context. */
  sourceTitle: string;
  sourceDescription: string;
  sourcePublishedAt: string;
  sourceDurationLabel: string;
  sourceChannel: string;
  /** UI language code the mined JSON must be written in ("en" | "mn" | "ko" | ...). */
  outputLanguage: string;
  /**
   * How the video is read. "auto" decides from the video type, "fast" reads
   * YouTube's subtitles (seconds, any text engine), "watch" always uses Gemini
   * video (needed whenever what you see matters).
   */
  miningMode: MiningMode;
};

export type MiningMode = "auto" | "fast" | "watch";

/** Metadata auto-extracted from a pasted YouTube link. */
export type VideoMetadata = {
  videoId: string;
  url: string;
  title: string;
  description: string;
  publishedAt: string;
  durationSec: number;
  durationLabel: string;
  thumbnail: string;
  channel: string;
  /** Set when the pasted link is a playlist: how many videos will be saved. */
  playlistCount?: number | undefined;
  playlistItems?: { videoId: string; title: string; thumbnail: string; durationLabel: string }[] | undefined;
};

/** Seconds -> HH:MM:SS (or MM:SS for videos under an hour). */
export function formatDuration(sec: number): string {
  if (!Number.isFinite(sec) || sec <= 0) return "";
  const total = Math.round(sec);
  const h = Math.floor(total / 3600);
  const m = Math.floor((total % 3600) / 60);
  const s = total % 60;
  const pad = (n: number) => String(n).padStart(2, "0");
  return h > 0 ? `${h}:${pad(m)}:${pad(s)}` : `${pad(m)}:${pad(s)}`;
}

/** ISO timestamp -> readable date in the active UI language. */
export function formatPublishedDate(iso: string, locale = "en"): string {
  if (!iso) return "";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso.slice(0, 10);
  try {
    return d.toLocaleDateString(locale, { year: "numeric", month: "long", day: "numeric" });
  } catch {
    return d.toISOString().slice(0, 10);
  }
}

/** Chunk plan size for a duration — always at least one part (see CHUNK_SECONDS). */
export function totalChunksFor(durationSec: number): number {
  if (!Number.isFinite(durationSec) || durationSec <= 0) return 1;
  return Math.max(1, Math.ceil(durationSec / CHUNK_SECONDS));
}


export const VIDEO_CONTEXTS = [
  "Podcast",
  "Gaming Stream",
  "Movie / Film",
  "Football Match",
  "Lecture / Tutorial",
  "Vlog / Personal Archive",
] as const;

export const PRIMARY_FOCUSES = [
  "Tactical / Strategy",
  "Emotion / Facial Reactions",
  "Knowledge / QA",
  "Physical Action",
] as const;

/**
 * The question chips only ever show choices that make sense for the kind of
 * Mind being built — a Robot Brain was being offered "Football Match".
 * The first entry of each list is the default answer.
 */
const CONTEXTS_BY_CATEGORY: Record<string, readonly string[]> = {
  robot: ["Robot demo", "Hands-on task", "Workshop / factory", "Walkthrough"],
  gaming: ["Gameplay", "Match replay", "Tutorial run"],
  voice: ["Conversation", "Podcast", "Phone call", "Speech"],
  movement: ["Hands-on task", "Tutorial", "Workout", "Cooking"],
  sales: ["Product demo", "Sales call", "Ad / promo", "Review"],
  knowledge: ["Talk / lecture", "Interview", "Podcast", "Tutorial"],
};

const FOCUSES_BY_CATEGORY: Record<string, readonly string[]> = {
  robot: ["Movement & grasping", "Objects & space", "Step order"],
  gaming: ["Tactics", "Reactions", "Mechanics"],
  voice: ["Tone & emotion", "Wording", "Timing"],
  movement: ["Movement & grasping", "Step order", "Explanations"],
  sales: ["Offers & pricing", "Objections", "Product details"],
  knowledge: ["Facts & answers", "Explanations", "Opinions"],
};

/** Video-type choices for a creation category. */
export function contextsFor(category: string): readonly string[] {
  return CONTEXTS_BY_CATEGORY[category] ?? CONTEXTS_BY_CATEGORY['knowledge']!;
}

/** Focus choices for a creation category. */
export function focusesFor(category: string): readonly string[] {
  return FOCUSES_BY_CATEGORY[category] ?? FOCUSES_BY_CATEGORY['knowledge']!;
}

/** Video types where naming the speakers actually helps the AI. */
export function wantsSpeakerNames(context: string): boolean {
  return ["Podcast", "Conversation", "Interview", "Phone call", "Sales call", "Talk / lecture"].includes(context);
}

export const DEFAULT_ASSESSMENT: Assessment = {
  videoContext: "Talk / lecture",
  primaryFocus: "Facts & answers",
  customInstructions: "",
  speakerIdentity: "",
  sourceTitle: "",
  sourceDescription: "",
  sourcePublishedAt: "",
  sourceDurationLabel: "",
  sourceChannel: "",
  outputLanguage: "en",
  miningMode: "auto",
};

/** Starting answers for a creation category — already sensible, so the
 *  fine-tune panel can stay closed. */
export function defaultAssessmentFor(category: string): Assessment {
  return {
    ...DEFAULT_ASSESSMENT,
    videoContext: contextsFor(category)[0]!,
    primaryFocus: focusesFor(category)[0]!,
    // The mind type decides how the video is read: talking minds use the
    // subtitles, anything physical or visual is watched.
    miningMode: category === "knowledge" || category === "voice" || category === "sales" ? "fast" : "watch",
  };
}

const SPEAKER_MARKER = "[SPEAKER_IDENTITY]";
const META_MARKER = "[SOURCE_META]";

type MetaFields = Pick<
  Assessment,
  | "sourceTitle"
  | "sourceDescription"
  | "sourcePublishedAt"
  | "sourceDurationLabel"
  | "sourceChannel"
  | "outputLanguage"
  | "miningMode"
>;

const EMPTY_META: MetaFields = {
  outputLanguage: "en",
  miningMode: "auto",
  sourceTitle: "",
  sourceDescription: "",
  sourcePublishedAt: "",
  sourceDurationLabel: "",
  sourceChannel: "",
};

/** Folds the diarization hint and auto metadata into the stored instructions column. */
export function packInstructions(a: Assessment): string {
  let out = a.customInstructions ?? "";
  if (a.speakerIdentity?.trim()) out = `${out}\n${SPEAKER_MARKER} ${a.speakerIdentity.trim()}`.trim();
  const meta: MetaFields = {
    sourceTitle: a.sourceTitle ?? "",
    sourceDescription: (a.sourceDescription ?? "").slice(0, 4_000),
    sourcePublishedAt: a.sourcePublishedAt ?? "",
    sourceDurationLabel: a.sourceDurationLabel ?? "",
    sourceChannel: a.sourceChannel ?? "",
    outputLanguage: a.outputLanguage || "en",
    miningMode: a.miningMode || "auto",
  };
  if (Object.values(meta).some((v) => v)) out = `${out}\n${META_MARKER} ${JSON.stringify(meta)}`.trim();
  return out;
}

/** Splits a stored instructions column back into instructions + identity + metadata. */
export function unpackInstructions(
  raw: string,
): { customInstructions: string; speakerIdentity: string } & MetaFields {
  let rest = raw ?? "";
  let meta: MetaFields = { ...EMPTY_META };
  const metaAt = rest.indexOf(META_MARKER);
  if (metaAt >= 0) {
    const line = rest.slice(metaAt + META_MARKER.length).split("\n")[0] ?? "";
    try {
      meta = { ...meta, ...(JSON.parse(line.trim()) as Partial<MetaFields>) };
    } catch {
      /* stored line is not valid JSON — keep empty metadata */
    }
    rest = (rest.slice(0, metaAt) + rest.slice(metaAt + META_MARKER.length + line.length)).trim();
  }
  const at = rest.indexOf(SPEAKER_MARKER);
  if (at < 0) return { customInstructions: rest, speakerIdentity: "", ...meta };
  return {
    customInstructions: rest.slice(0, at).trim(),
    speakerIdentity: rest.slice(at + SPEAKER_MARKER.length).trim(),
    ...meta,
  };
}


export type MiningJobStatus =
  | "queued"
  | "running"
  | "paused_quota"
  /** Paused by the creator — the background worker leaves it alone until resumed. */
  | "paused_user"
  /** Stopped by the creator — finished checkpoints stay, nothing more is mined. */
  | "stopped"
  | "error"
  /** Gave up after repeated permanent failures — the worker skips it; the creator can retry by hand. */
  | "abandoned"
  | "done";

export type MiningJob = {
  id: string;
  sourceUrl: string;
  sourceKind?: string;
  sourceLabel: string;
  playlistId: string | null;
  queuePosition: number;
  assessment: Assessment;
  chunks: Chunk[];
  nextIndex: number;
  totalChunks: number;
  status: MiningJobStatus;
  /** Set once the finished job has been written into a Mind vault. */
  vaultId: string | null;
  lastError: string | null;
  retryAfter: string | null;
  updatedAt: string;
  createdAt?: string;
  projectId?: string | null;
  personaId?: string | null;
};

export type ChunkStepResult = {
  job: MiningJob;
  /** The freshly mined checkpoint, when this call produced one. */
  chunk: ChunkResult | null;
  /** Every checkpoint stored so far, merged and ready to display/persist. */
  merged: ChunkResult | null;
  done: boolean;
  /** Another runner holds this job right now. */
  busy?: boolean;
  /** Global mining_control paused/backoff gate stopped execution without calling Gemini. */
  paused?: boolean;
};

export function jobProgress(job: MiningJob): number {
  if (job.totalChunks <= 0) return 0;
  return Math.round((job.nextIndex / job.totalChunks) * 100);
}

/** Longest pause after a busy/rate-limited part; the model cascade already tried others. */
export const MINING_BUSY_RETRY_MS = 20_000;
export const AUTO_RESUME_FAIL_BASE_MS = 60_000;
export const AUTO_RESUME_FAIL_MAX_MS = 30 * 60_000;

/**
 * Job retry timers are at most 20s. Exhausted credentials remain separately
 * parked by the account resolver, so a short job timer cannot revive a spent key.
 */
export function quotaRetryAfter(message: string, now = new Date()): string {
  void message;
  return new Date(now.getTime() + MINING_BUSY_RETRY_MS).toISOString();
}

export function isModelUnavailableMessage(message: string | null | undefined): boolean {
  return /model_unavailable|no longer available|is not found for api version|Google changed its free Gemini models|model ["']?[\w.-]+["']? is unavailable \(HTTP 404\)/i.test(
    message ?? "",
  );
}

/** Exponential backoff for repeated failures (1m -> 2m -> 4m -> ... -> 30m cap). */
export function autoResumeBackoffMs(consecutiveFailures: number, modelUnavailable = false): number {
  if (modelUnavailable) return AUTO_RESUME_FAIL_MAX_MS;
  const n = Math.max(1, Math.floor(consecutiveFailures));
  return Math.min(AUTO_RESUME_FAIL_MAX_MS, AUTO_RESUME_FAIL_BASE_MS * 2 ** (n - 1));
}

export function failureRetryAfter(
  attempts: number,
  quota: boolean,
  modelUnavailable: boolean,
  now = new Date(),
): string {
  if (modelUnavailable) return new Date(now.getTime() + AUTO_RESUME_FAIL_MAX_MS).toISOString();
  if (quota) return quotaRetryAfter("", now);
  return new Date(now.getTime() + autoResumeBackoffMs(attempts, false)).toISOString();
}

export function isQuotaMessage(message: string): boolean {
  if (isModelUnavailableMessage(message)) return false;
  return /quota|rate.?limit|429|503|too many requests|resource_exhausted|one minute|high demand|overloaded|unavailable|spikes? in demand|rejected this key|api_key_invalid|location is not supported|error code: 52\d|timed? ?out|gateway/i.test(message);
}

/** At most this many videos are mined at once; others wait their turn, so lanes never scatter across the whole queue. */
export const MINING_ACTIVE_WINDOW = 6;

/**
 * Mining order: creator-promoted videos (negative queue_position) first, then
 * videos already started, then oldest first. Callers take the first
 * MINING_ACTIVE_WINDOW entries as the active working set.
 */
export function orderMiningQueue<T extends { queuePosition: number; nextIndex: number; createdAt?: string | null; updatedAt: string }>(jobs: T[]): T[] {
  const time = (j: T) => new Date(j.createdAt ?? j.updatedAt).getTime();
  return [...jobs].sort((a, b) => {
    const pa = a.queuePosition < 0 ? a.queuePosition : 0;
    const pb = b.queuePosition < 0 ? b.queuePosition : 0;
    if (pa !== pb) return pa - pb;
    const sa = a.nextIndex > 0 ? 0 : 1;
    const sb = b.nextIndex > 0 ? 0 : 1;
    if (sa !== sb) return sa - sb;
    return time(a) - time(b) || a.queuePosition - b.queuePosition;
  });
}

/** One checkpoint probe after a Vault failure before parallel lanes resume.
 * The caller has already excluded held leases and waiting cooldowns. */
export function miningRecoveryBatch<T extends { lastError?: string | null }>(ready: T[]) {
  const probe = ready.find((job) => job.lastError === "VAULT_CHECK_FAILED");
  return probe ? { queue: [probe], probe: true } : { queue: ready, probe: false };
}

export type PartState = "done" | "mining" | "waiting" | "failed";

/** Per-part list shown before and during mining. */
export function jobParts(job: MiningJob): { index: number; start: number; end: number; state: PartState }[] {
  return job.chunks.map((c, i) => ({
    index: i,
    start: c.start,
    end: c.end,
    state:
      i < job.nextIndex
        ? "done"
        : i === job.nextIndex
          ? job.status === "error"
            ? "failed"
            : job.status === "running"
              ? "mining"
              : "waiting"
          : "waiting",
  }));
}

/**
 * The persona a video is mined into is its owner. When the creator gave no
 * speaker hint, the persona name becomes one so the miner never has to guess.
 */
export function withOwnerIdentity<T extends { speakerIdentity?: string }>(a: T, personaName: string | null | undefined): T {
  const name = (personaName ?? "").trim();
  if (!name || (a.speakerIdentity ?? "").trim()) return a;
  return { ...a, speakerIdentity: `Mind Owner: ${name} (the person at the webcam/microphone). Everyone else is a guest or played media.` };
}

/** A running job touched this recently is held by a worker or tab: never double-run it. */
export const MINING_LEASE_HELD_MS = 60_000;
/** A running job silent for longer than this is stuck and goes back to the queue. */
// One 5-minute part plus the model cascade can legitimately take several minutes and the
// Gemini call does not refresh the lease, so stale must exceed the longest real part.
export const MINING_LEASE_STALE_MS = 6 * 60_000;
export const MINING_POLL_MS = 8_000;

/**
 * Single-flight lease state: a running job stays held for 6 minutes.
 */
export function miningLeaseState(
  status: string,
  updatedAt: string | null | undefined,
  now = Date.now(),
): "free" | "held" | "stale" {
  if (status !== "running") return "free";
  const age = now - new Date(updatedAt ?? 0).getTime();
  return age > MINING_LEASE_STALE_MS ? "stale" : "held";
}

/** Parts between two mined-so-far saves of one video; every save rewrites the whole Mind. */
export const PARTIAL_SAVE_EVERY = 6;

/** Save the finished Mind, the first mined part (early preview), then every PARTIAL_SAVE_EVERY parts. */
export function shouldSaveMind(done: number, total: number): boolean {
  return done >= total || done === 1 || (done > 0 && done % PARTIAL_SAVE_EVERY === 0);
}

export const MAX_ATTEMPTS = 4;

export function miningFailure(attempts: number, quota: boolean) {
  const next = quota ? attempts : attempts + 1;
  return { attempts: next, status: quota ? "paused_quota" as const :
    next >= MAX_ATTEMPTS ? "abandoned" as const : "error" as const };
}

export function claimBlock(status: string, updated: string, retry: string | null, now = Date.now()) {
  if (status === "running" ? !(now - Date.parse(updated) > MINING_LEASE_STALE_MS)
    : !["queued", "paused_quota", "error"].includes(status)) return 409;
  return retry && Date.parse(retry) > now ? 429 : null;
}
