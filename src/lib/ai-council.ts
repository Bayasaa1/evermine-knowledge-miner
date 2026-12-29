import {
  NVIDIA_AUTO_CANDIDATES,
  NVIDIA_EXCLUDED_AUTO_MODELS,
  NVIDIA_LEGACY_REMAP_NOTICE,
  NVIDIA_PRIMARY_MODEL,
  sanitizeNvidiaAttemptTelemetry,
  type NvidiaAttemptTelemetry,
  type NvidiaConnectionState,
} from "./nvidia-council";

export {
  NVIDIA_API_BASE_URL,
  NVIDIA_AUTO_CANDIDATES,
  NVIDIA_CHAT_COMPLETIONS_URL,
  NVIDIA_CLIENT_REQUEST_TIMEOUT_MS,
  NVIDIA_COUNCIL_MAX_TOKENS,
  NVIDIA_DIAGNOSTIC_MAX_TOKENS,
  NVIDIA_DIAGNOSTIC_MISSING_KEY_MESSAGE,
  NVIDIA_EXCLUDED_AUTO_MODELS,
  NVIDIA_EXCLUDED_KIMI_MODEL,
  NVIDIA_FALLBACK_ATTEMPT_TIMEOUT_MS,
  NVIDIA_FALLBACK_MODEL,
  NVIDIA_LEGACY_REMAP_NOTICE,
  NVIDIA_LEGACY_ULTRA_MODEL,
  NVIDIA_NEGATIVE_CACHE_TTL_MS,
  NVIDIA_PRIMARY_ATTEMPT_TIMEOUT_MS,
  NVIDIA_PRIMARY_MODEL,
  NVIDIA_SINGLE_TURN_ORCHESTRATION_TIMEOUT_MS,
  NVIDIA_TOTAL_BUDGET_MS,
  NVIDIA_API_ROUTE_TIMEOUT_MS,
  computeCouncilClientTimeoutMs,
  computeNvidiaAttemptTimeoutMs,
  isLegacyNvidiaUltraModel,
  normalizeNvidiaCouncilModel,
  sanitizeNvidiaAttemptTelemetry,
  type NvidiaAttemptTelemetry,
  type NvidiaConnectionState,
  type NvidiaDiagnosticResult,
  type NvidiaFailureCategory,
  type NvidiaTimeoutStage,
} from "./nvidia-council";

export const COUNCIL_THREAD_ID = "council:hub";
export const COUNCIL_FOUNDER_EMAIL = "bayasaa61@gmail.com";
export const COUNCIL_LOCKED_BRANCH = "cloudflare-live";
export const MAX_COUNCIL_MINDS = 4;
export const COUNCIL_ANTHROPIC_VERSION = "2026-10-21";
export const COUNCIL_CHIEF_ORCHESTRATOR_ID: CouncilMemberId = "claude";
export const COUNCIL_DEFAULT_SELECTED_MEMBERS: CouncilMemberId[] = ["claude", "nvidia"];
export const COUNCIL_DEFAULT_CLAUDE_MODEL = "claude-opus-5-6";
export const COUNCIL_CLAUDE_MODEL_OPTIONS = [
  "claude-opus-5-6",
  "claude-sonnet-5-6",
  "claude-opus-5-5",
  "claude-sonnet-5-5",
  "claude-fable-5-2",
  "claude-haiku-5-5",
  "claude-opus-4-8",
  "claude-opus-4-6",
  "claude-sonnet-4-6",
] as const;
export const COUNCIL_DEFAULT_NVIDIA_MODEL = NVIDIA_PRIMARY_MODEL;
export const COUNCIL_NVIDIA_MODEL_OPTIONS = [...NVIDIA_AUTO_CANDIDATES] as const;
export const COUNCIL_GEMINI_FLAGSHIP_PROVIDER = "gemini_council";
export const COUNCIL_DEFAULT_GEMINI_MODEL = "gemini-4-carbon";
export const COUNCIL_DEFAULT_ANTIGRAVITY_MODEL = "gemini-4-neon";
export const COUNCIL_GEMINI_FALLBACK_OPTIONS = [
  "gemini-4-carbon",
  "gemini-4-neon",
  "gemini-3.8-flash",
  "gemini-2.5-pro",
  "gemini-2.5-flash",
  "gemini-3.1-flash-lite",
] as const;
export const COUNCIL_AUDIT_TITLE_PREFIX = "[AUDIT]";
export const COUNCIL_AUDIT_TITLE = "[AUDIT] Full App & Repo Scan";
export const COUNCIL_AUDIT_TASK_PROMPT =
  "Read-only full app & repository audit on branch cloudflare-live: report git status/branch/HEAD, src/ structure & API routes, package.json scripts, config/env variable NAMES only (zero values), migrations/RLS overview, tsc & security-scan status. Never modify files or print secrets.";
export const COUNCIL_BRIDGE_ONLINE_WINDOW_MS = 90_000;
export const MAX_DEBATE_ROUNDS = 3;

export type AntigravityExecMode = "direct" | "bridge";

export function formatProviderKeyLabel(provider: CouncilProviderKey): string {
  switch (provider) {
    case "gemini":
      return "a Gemini";
    case "anthropic":
      return "an Anthropic";
    case "openai":
      return "an OpenAI";
    case "nvidia":
      return "an NVIDIA";
  }
}

export function formatMissingKeyMessage(member: CouncilMemberDef): string {
  if (member.id === "claude") {
    return "Claude API key needed in Supabase Secrets or run via Local Bridge.";
  }
  if (member.id === "nvidia") {
    return "NVIDIA_API_KEY needed in Cloudflare Pages Secrets or BYOK API Keys.";
  }
  return `Add ${formatProviderKeyLabel(member.requiredProvider)} API key in API Keys to enable ${member.label}.`;
}

const EXCLUDED_GEMINI_MODEL_RE =
  /(tts|image|live|audio|embedding|embed|robotics|computer-use|aqa|imagen|veo|lyria|native|whisper)/i;

function parseGeminiVersion(name: string): number {
  const m = /^gemini-(\d+(?:\.\d+)?)/i.exec(name);
  return m ? Number(m[1]) : 0;
}

function geminiTierScore(name: string): number {
  const lower = name.toLowerCase();
  if (/(neon|ultra|carbon)/.test(lower)) return 70;
  if (/\bpro\b|-pro/.test(lower)) return 55;
  if (/(helium|hydrogen|coder|code)/.test(lower)) return 45;
  if (lower.includes("flash-lite")) return 10;
  if (lower.includes("flash")) return 35;
  return 20;
}

/** Filters & ranks Anthropic Claude model IDs strictly flagship-first (opus > sonnet > fable > haiku). */
export function rankAnthropicCouncilModels(modelNames: string[]): string[] {
  const parseVer = (id: string) => {
    const m = /claude-(?:opus|sonnet|fable|haiku)-(\d+)(?:-(\d+))?/i.exec(id);
    if (!m) return 0;
    return Number(m[1]) + (m[2] ? Number(m[2]) / 10 : 0);
  };
  const tier = (id: string) => {
    const l = id.toLowerCase();
    if (l.includes("opus")) return 40;
    if (l.includes("sonnet")) return 30;
    if (l.includes("fable")) return 20;
    if (l.includes("haiku")) return 10;
    return 5;
  };
  return [...new Set(modelNames.map((m) => m.trim()).filter(Boolean))].sort((a, b) => {
    const tDiff = tier(b) - tier(a);
    if (tDiff !== 0) return tDiff;
    return parseVer(b) - parseVer(a) || a.localeCompare(b);
  });
}

/** Ranks NVIDIA NIM Council candidates strictly per canonical policy (super-vl-120b > lightning-30b; excludes legacy Ultra and Kimi). */
export function rankNvidiaCouncilModels(modelNames: string[]): string[] {
  const score = (id: string) => {
    const l = id.toLowerCase();
    if (l === NVIDIA_PRIMARY_MODEL) return 100;
    if (l === NVIDIA_AUTO_CANDIDATES[1]) return 90;
    if (l.includes("super")) return 60;
    if (l.includes("lightning")) return 50;
    if (l.includes("qwen4")) return 30;
    if (l.includes("pro")) return 20;
    return 10;
  };
  return [
    ...new Set(
      modelNames
        .map((m) => m.trim())
        .filter((m) => Boolean(m) && !NVIDIA_EXCLUDED_AUTO_MODELS.has(m.toLowerCase())),
    ),
  ].sort((a, b) => score(b) - score(a) || a.localeCompare(b));
}

/** Filters & ranks Gemini API model IDs strongest-first for Council reasoning/coding. */
export function rankGeminiCouncilModels(modelNames: string[]): string[] {
  const unique = [...new Set(modelNames.map((n) => n.replace(/^models\//, "").trim()))].filter(
    (n) => /^gemini-/i.test(n) && !EXCLUDED_GEMINI_MODEL_RE.test(n),
  );
  return unique.sort((a, b) => {
    const vDiff = parseGeminiVersion(b) - parseGeminiVersion(a);
    const tDiff = geminiTierScore(b) - geminiTierScore(a);
    if (Math.abs(vDiff) >= 1) return vDiff;
    if (tDiff !== 0) return tDiff;
    if (vDiff !== 0) return vDiff;
    const aExp = /(exp|preview)/i.test(a) ? 1 : 0;
    const bExp = /(exp|preview)/i.test(b) ? 1 : 0;
    if (aExp !== bExp) return aExp - bExp;
    return a.localeCompare(b);
  });
}

/**
 * Picks distinct default models for Gemini (strategy/synthesis) and Antigravity
 * (coding/UI/connector reasoning) from verified live models without blindly pinning
 * both onto `gemini-3.1-flash-lite`.
 */
/**
 * Officially binds Council Room's `Gemini` seat to `gemini-4-carbon` and
 * `Antigravity` seat to `gemini-4-neon` (never silently pinning onto `gemini-3.1-flash-lite`).
 */
export function pickDefaultCouncilModels(
  availableGeminiModels: string[],
  _savedKeyModel?: string | null,
): { gemini: string; antigravity: string; options: string[] } {
  const ranked = rankGeminiCouncilModels(availableGeminiModels);
  const options = ranked.length
    ? [
        ...new Set([
          COUNCIL_DEFAULT_GEMINI_MODEL,
          COUNCIL_DEFAULT_ANTIGRAVITY_MODEL,
          ...ranked,
        ]),
      ]
    : [...COUNCIL_GEMINI_FALLBACK_OPTIONS];
  const gemini = ranked.length
    ? (ranked.find((m) => m === COUNCIL_DEFAULT_GEMINI_MODEL) ?? ranked[0]!)
    : COUNCIL_DEFAULT_GEMINI_MODEL;
  const codingCandidate = ranked.length
    ? (ranked.find((m) => m === COUNCIL_DEFAULT_ANTIGRAVITY_MODEL) ??
      ranked.find((m) => /(neon|pro|helium|hydrogen|coder|code)/i.test(m)) ??
      ranked.find((m) => m !== gemini && !m.includes("flash-lite")) ??
      gemini)
    : COUNCIL_DEFAULT_ANTIGRAVITY_MODEL;
  return { gemini, antigravity: codingCandidate, options };
}

/**
 * Selects the Founder dev-room leaders by default (`claude` + `nvidia`).
 * Falls back to whichever members are ready if neither leader is ready yet.
 */
export function pickDefaultSelectedMembers(members: CouncilMemberStatus[]): CouncilMemberId[] {
  const readyIds = members.filter((m) => m.ready).map((m) => m.id);
  const chiefDefaults = COUNCIL_DEFAULT_SELECTED_MEMBERS.filter((id) => readyIds.includes(id));
  if (chiefDefaults.length > 0) return chiefDefaults;
  return readyIds.length > 0 ? readyIds : [...COUNCIL_DEFAULT_SELECTED_MEMBERS];
}

export type CouncilMemberId = "gemini" | "claude" | "chatgpt" | "antigravity" | "nvidia";
export type CouncilMode = "mention" | "roundtable" | "debate";
export type CouncilDebateRole = "architect" | "critic" | "builder";
export type CouncilTaskStatus =
  | "pending_approval"
  | "queued"
  | "running"
  | "succeeded"
  | "failed";
export type CouncilProviderKey = "gemini" | "anthropic" | "openai" | "nvidia";

export function isCouncilFounderEmail(
  email: string | null | undefined,
  emailVerified?: boolean | null,
): boolean {
  if (!email || emailVerified !== true) return false;
  return email.trim().toLowerCase() === COUNCIL_FOUNDER_EMAIL;
}

export function isCouncilFounderUser(
  user:
    | {
        email?: string | null | undefined;
        email_confirmed_at?: string | null | undefined;
        confirmed_at?: string | null | undefined;
      }
    | null
    | undefined,
): boolean {
  if (!user) return false;
  const verified = Boolean(user.email_confirmed_at);
  return isCouncilFounderEmail(user.email, verified);
}

export type CouncilActionPlan = {
  title: string;
  taskPrompt: string;
  debateSummary: string;
  targetBranch: typeof COUNCIL_LOCKED_BRANCH;
};

export type CouncilTaskView = {
  id: string;
  userId: string;
  title: string;
  taskPrompt: string;
  debateSummary: string;
  targetBranch: string;
  status: CouncilTaskStatus;
  logs: string;
  commitSha: string | null;
  releaseTag: string | null;
  resultSummary: string | null;
  approvedAt: string | null;
  startedAt: string | null;
  finishedAt: string | null;
  createdAt: string;
  updatedAt: string;
};

export type CouncilMemberDef = {
  id: CouncilMemberId;
  handle: string;
  aliases: string[];
  requiredProvider: CouncilProviderKey;
  label: string;
  shortLabel: string;
  role: { en: string; mn: string; ko: string };
  badgeClass: string;
  avatarClass: string;
  accentBorderClass: string;
};

export const COUNCIL_MEMBERS: CouncilMemberDef[] = [
  {
    id: "gemini",
    handle: "@gemini",
    aliases: ["gemini"],
    requiredProvider: "gemini",
    label: "Gemini",
    shortLabel: "GM",
    role: {
      en: "Strategy & Synthesis",
      mn: "Стратеги ба Нэгтгэл",
      ko: "전략 및 종합",
    },
    badgeClass: "bg-sky-500/15 text-sky-700 dark:text-sky-300",
    avatarClass: "bg-sky-500/15 text-sky-700 ring-sky-500/30 dark:text-sky-300",
    accentBorderClass: "border-sky-500/30",
  },
  {
    id: "claude",
    handle: "@claude",
    aliases: ["claude", "anthropic"],
    requiredProvider: "anthropic",
    label: "Claude",
    shortLabel: "CL",
    role: {
      en: "Chief Orchestrator & Architecture",
      mn: "Ерөнхий Удирдагч ба Архитектур",
      ko: "총괄 오케스트레이터 및 아키텍처",
    },
    badgeClass: "bg-amber-500/15 text-amber-700 dark:text-amber-300",
    avatarClass: "bg-amber-500/15 text-amber-700 ring-amber-500/30 dark:text-amber-300",
    accentBorderClass: "border-amber-500/30",
  },
  {
    id: "chatgpt",
    handle: "@chatgpt",
    aliases: ["chatgpt", "astra", "openai", "gpt"],
    requiredProvider: "openai",
    label: "ChatGPT / Astra",
    shortLabel: "GP",
    role: {
      en: "Execution & Step-by-Step Planning",
      mn: "Гүйцэтгэл ба Төлөвлөлт",
      ko: "실행 및 단계별 계획",
    },
    badgeClass: "bg-emerald-500/15 text-emerald-700 dark:text-emerald-300",
    avatarClass: "bg-emerald-500/15 text-emerald-700 ring-emerald-500/30 dark:text-emerald-300",
    accentBorderClass: "border-emerald-500/30",
  },
  {
    id: "antigravity",
    handle: "@antigravity",
    aliases: ["antigravity", "agy"],
    requiredProvider: "gemini",
    label: "Antigravity",
    shortLabel: "AG",
    role: {
      en: "Codebase & UI/UX Specialist",
      mn: "Код ба UI/UX Мэргэжилтэн",
      ko: "코드베이스 및 UI/UX 전문가",
    },
    badgeClass: "bg-violet-500/15 text-violet-700 dark:text-violet-300",
    avatarClass: "bg-violet-500/15 text-violet-700 ring-violet-500/30 dark:text-violet-300",
    accentBorderClass: "border-violet-500/30",
  },
  {
    id: "nvidia",
    handle: "@nvidia",
    aliases: ["nvidia", "nim"],
    requiredProvider: "nvidia",
    label: "NVIDIA NIM",
    shortLabel: "NV",
    role: { en: "Technical analysis", mn: "Техникийн шинжилгээ", ko: "기술 분석" },
    badgeClass: "bg-lime-500/15 text-lime-800 dark:text-lime-300",
    avatarClass: "bg-lime-500/15 text-lime-800 ring-lime-500/30 dark:text-lime-300",
    accentBorderClass: "border-lime-500/30",
  },
];

export const COUNCIL_MEMBER_IDS = COUNCIL_MEMBERS.map((m) => m.id) as CouncilMemberId[];

export function getCouncilMember(id: CouncilMemberId): CouncilMemberDef {
  return COUNCIL_MEMBERS.find((m) => m.id === id) ?? COUNCIL_MEMBERS[0]!;
}

export type CouncilBridgeSnapshot = {
  state: "online" | "offline" | "schema_missing" | "error";
  lastSeenAt: string | null;
  secondsAgo: number | null;
  agent: string | null;
  branch: string | null;
  commitSha: string | null;
};

export type CouncilOpsBucket = {
  state: "ok" | "empty" | "error";
  count: number;
  failedCount: number;
  code?: string;
};

export type CouncilControlCenterSnapshot = {
  branch: typeof COUNCIL_LOCKED_BRANCH;
  commitSha: string | null;
  dbStatus: "ok" | "error";
  bridge: CouncilBridgeSnapshot;
  operations: {
    councilTasks: CouncilOpsBucket;
    agentRuns: CouncilOpsBucket;
    miningJobs: CouncilOpsBucket;
  };
};

export type CouncilMemberStatus = {
  id: CouncilMemberId;
  label: string;
  handle: string;
  requiredProvider: CouncilProviderKey;
  ready: boolean;
  providerId: string | null;
  model: string | null;
  reason: "ready" | "missing_key";
  source?: "byok" | "flagship" | "secret" | "edge" | "none";
  execMode?: AntigravityExecMode;
  connectorCount?: number;
  remappedFrom?: string | null;
  connectionState?: NvidiaConnectionState;
};

export type CouncilMessageMeta = {
  member: CouncilMemberId;
  model?: string;
  fellBackFrom?: string;
  remappedFrom?: string;
  nvidiaTelemetry?: NvidiaAttemptTelemetry[];
  inputTokens?: number;
  outputTokens?: number;
  mode: CouncilMode;
  roundId?: string;
  status: "ok" | "error" | "needs_key";
  isSynthesis?: boolean;
  debateRole?: CouncilDebateRole;
  actionPlan?: CouncilActionPlan;
  error?: string;
  prompt?: string;
};

export type CouncilStoredMessage = {
  id: string;
  role: "user" | "agent";
  body: string;
  lang: string;
  created_at: string;
  meta: CouncilMessageMeta | null;
  text: string;
};

const COUNCIL_META_PREFIX = "[[ev-council:";
const COUNCIL_META_SUFFIX = "]]\n";

export function encodeCouncilMessage(meta: CouncilMessageMeta, text: string): string {
  return `${COUNCIL_META_PREFIX}${JSON.stringify(meta)}${COUNCIL_META_SUFFIX}${text}`;
}

export function decodeCouncilMessage(rawBody: string): {
  meta: CouncilMessageMeta | null;
  text: string;
} {
  if (!rawBody.startsWith(COUNCIL_META_PREFIX)) {
    return { meta: null, text: rawBody };
  }
  const endIdx = rawBody.indexOf(COUNCIL_META_SUFFIX);
  if (endIdx < 0) {
    return { meta: null, text: rawBody };
  }
  try {
    const jsonText = rawBody.slice(COUNCIL_META_PREFIX.length, endIdx);
    const parsed = JSON.parse(jsonText) as Partial<CouncilMemberId & CouncilMessageMeta>;
    if (
      !parsed ||
      typeof parsed !== "object" ||
      !COUNCIL_MEMBER_IDS.includes(parsed.member as CouncilMemberId)
    ) {
      return { meta: null, text: rawBody };
    }
    const mode: CouncilMode =
      parsed.mode === "roundtable" || parsed.mode === "debate" ? parsed.mode : "mention";
    const status =
      parsed.status === "error" || parsed.status === "needs_key" ? parsed.status : "ok";
    const debateRole: CouncilDebateRole | undefined =
      parsed.debateRole === "architect" ||
      parsed.debateRole === "critic" ||
      parsed.debateRole === "builder"
        ? parsed.debateRole
        : undefined;
    const rawPlan = parsed.actionPlan;
    const actionPlan: CouncilActionPlan | undefined =
      rawPlan &&
      typeof rawPlan === "object" &&
      typeof rawPlan.title === "string" &&
      typeof rawPlan.taskPrompt === "string"
        ? {
            title: rawPlan.title.slice(0, 140),
            taskPrompt: rawPlan.taskPrompt.slice(0, 4000),
            debateSummary:
              typeof rawPlan.debateSummary === "string"
                ? rawPlan.debateSummary.slice(0, 2000)
                : "",
            targetBranch: COUNCIL_LOCKED_BRANCH,
          }
        : undefined;
    const meta: CouncilMessageMeta = {
      member: parsed.member as CouncilMemberId,
      mode,
      status,
      ...(typeof parsed.model === "string" && parsed.model ? { model: parsed.model } : {}),
      ...(typeof parsed.fellBackFrom === "string" && parsed.fellBackFrom
        ? { fellBackFrom: parsed.fellBackFrom }
        : {}),
      ...(typeof parsed.remappedFrom === "string" && parsed.remappedFrom
        ? { remappedFrom: parsed.remappedFrom.slice(0, 120) }
        : {}),
      ...(Array.isArray(parsed.nvidiaTelemetry)
        ? (() => {
            const safe = parsed.nvidiaTelemetry
              .map(sanitizeNvidiaAttemptTelemetry)
              .filter((e): e is NvidiaAttemptTelemetry => e !== null)
              .slice(0, 4);
            return safe.length ? { nvidiaTelemetry: safe } : {};
          })()
        : {}),
      ...(typeof parsed.inputTokens === "number" ? { inputTokens: parsed.inputTokens } : {}),
      ...(typeof parsed.outputTokens === "number" ? { outputTokens: parsed.outputTokens } : {}),
      ...(typeof parsed.roundId === "string" ? { roundId: parsed.roundId } : {}),
      ...(parsed.isSynthesis === true ? { isSynthesis: true } : {}),
      ...(debateRole ? { debateRole } : {}),
      ...(actionPlan ? { actionPlan } : {}),
      ...(typeof parsed.error === "string" ? { error: parsed.error } : {}),
      ...(typeof parsed.prompt === "string" ? { prompt: parsed.prompt } : {}),
    };
    return { meta, text: rawBody.slice(endIdx + COUNCIL_META_SUFFIX.length) };
  } catch {
    return { meta: null, text: rawBody };
  }
}

/** Extracts explicitly tagged `@member` handles from a user prompt only. */
export function parseCouncilMentions(prompt: string): CouncilMemberId[] {
  const found: CouncilMemberId[] = [];
  const lower = prompt.toLowerCase();
  for (const match of lower.matchAll(/(?:^|[\s,.;:!?()[\]])@([a-z0-9_-]+)/g)) {
    const token = match[1];
    if (!token) continue;
    const member = COUNCIL_MEMBERS.find((m) => m.aliases.includes(token));
    if (member && !found.includes(member.id)) {
      found.push(member.id);
    }
  }
  return found;
}

/**
 * Resolves the exact ordered list of members who may respond to one user prompt.
 * Never inspects AI replies, preventing cross-model infinite loops.
 */
export function resolveCouncilTargets(
  prompt: string,
  mode: CouncilMode,
  selectedMembers: CouncilMemberId[],
): CouncilMemberId[] {
  const validSelected = COUNCIL_MEMBER_IDS.filter((id) => selectedMembers.includes(id));
  const mentioned = parseCouncilMentions(prompt);
  if (mode === "mention") {
    if (mentioned.length > 0) return mentioned;
    return validSelected;
  }
  // Roundtable always runs 1 bounded round across the selected active members.
  return validSelected.length > 0 ? validSelected : [...COUNCIL_MEMBER_IDS];
}

export const AI_COUNCIL_COPY = {
  en: {
    title: "AI Council",
    badge: "Founder · 5-AI",
    founderBadge: "Founder Only",
    founderOnlyTitle: "403 — Founder Command Center",
    founderOnlyBody:
      "Access to the AI Council Command Center is strictly locked to the verified founder account.",
    backToChats: "Back to Chats",
    pinnedSubtitle: "Gemini, Claude, ChatGPT (Astra), NVIDIA NIM & Antigravity together",
    navHint: "Multi-AI Council",
    modeLabel: "Turn mode",
    modeMention: "@mention",
    modeRoundtable: "Roundtable (1 round max)",
    modeDebate: "Debate (Plan)",
    modeMentionHint:
      "Only tagged (@gemini, @claude, @chatgpt, @antigravity, @nvidia) or checked AIs reply.",
    modeRoundtableHint:
      "Selected ready AIs reply sequentially once, reading prior replies, then conclude with a brief synthesis.",
    modeDebateHint:
      "Structured roles: Architect proposes -> Critic reviews risks -> Builder outputs an Action Plan (1–3 rounds max, zero auto-execution).",
    debateRole: {
      architect: "Architect",
      critic: "Critic",
      builder: "Builder",
    },
    claudeSecretNeeded: "Claude API key needed in Supabase Secrets or run via Local Bridge",
    nvidiaSecretNeeded: "NVIDIA_API_KEY needed in Cloudflare Pages Secrets or BYOK API Keys",
    antigravityDirect: "Direct model",
    antigravityBridge: "Local Bridge",
    antigravityModeLabel: "Antigravity mode",
    tasksSchemaMissing:
      "Migration 0083_founder_council_tasks.sql is not applied on live Supabase yet.",
    openAgentRunner: "Agent Runner",
    modelOverridesLabel: "Models",
    actionPlanTitle: "Unified Action Plan",
    branchLocked: "Branch locked: cloudflare-live",
    approveAndRun: "Approve & Run",
    approving: "Queueing…",
    taskQueued: "Approved and queued for your local Astra bridge.",
    tasksTitle: "Execution Tasks",
    noTasks: "No approved execution tasks yet.",
    taskStatus: {
      pending_approval: "Pending Approval",
      queued: "Queued",
      running: "Running",
      succeeded: "Succeeded",
      failed: "Failed",
    },
    ready: "Ready",
    readySecret: "Ready · Secret",
    needsKey: "Need API Key",
    addKey: "Add key",
    mindPickerLabel: "Minds in context",
    attachMinds: "Attach Minds",
    clearMinds: "No Minds",
    searchMindsPh: "Search Minds…",
    noMindsFound: "No matching Minds",
    mindLimitReached: "Attach up to 4 Minds at once.",
    welcomeTitle: "Welcome to the Founder AI Council",
    welcomeBody:
      "Bring Gemini, Claude, ChatGPT / Astra, NVIDIA NIM, and Antigravity into one founder-only room grounded in your Minds. Approve Action Plans explicitly to queue them on cloudflare-live.",
    composerPh: "Tag @gemini @claude @chatgpt @antigravity @nvidia or debate an improvement…",
    send: "Send",
    sending: "Convening…",
    retry: "Retry",
    retrying: "Retrying…",
    synthesis: "Synthesis",
    tokens: (inTok: number, outTok: number) => `${inTok} in / ${outTok} out`,
    roundTokens: (total: number) => `Round tokens: ${total}`,
    clearChat: "Clear room",
    clearConfirm: "Clear all AI Council messages?",
    clearedToast: "Council room cleared",
    signIn: "Sign in to open AI Council",
    loading: "Loading AI Council…",
    loadingModels: "Checking active agents…",
    loadTimeout: "Council took too long to respond. Please retry.",
    loadRetry: "Retry",
    composerHint: "Enter to send · Shift+Enter for new line",
    requestFailed: "Council request failed",
    noReadyTargets: "None of the selected models have an active API key yet.",
    openAssistant: "Assistant Hub",
    allowFreeFallback: "Allow Free Fallback",
    fallbackBadge: (from: string, to: string) => `fallback ${from} → ${to}`,
    flagshipKeyTitle: "Council Flagship Gemini Key",
    flagshipKeyHint:
      "Dedicated paid Google AI Studio key for gemini-4-carbon & gemini-4-neon (isolated from the 15 free app-worker gemini keys).",
    flagshipKeyPlaceholder: "AIza... (paid Gemini API key)",
    saveFlagshipKey: "Save Flagship Key",
    savingFlagshipKey: "Verifying & saving…",
    flagshipKeySaved: "Council Flagship Gemini Key saved.",
    flagshipKeyReady: "Paid Flagship Key Ready",
    runFullAudit: "Run Full App Audit",
    auditing: "Queueing Audit…",
    auditQueued: "Full App Audit queued for Local Bridge.",
    bridgeOnline: (sec: number) => `Bridge: Online (${sec}s ago)`,
    bridgeOffline: "Bridge: Offline — run bun run council:bridge",
    bridgeSchemaMissing: "Bridge: Apply migration 0085",
    testNvidiaConnection: "Test NVIDIA Connection",
    testingNvidiaConnection: "Testing NVIDIA…",
    nvidiaConnected: "NVIDIA Connection: Connected",
    nvidiaFailed: "NVIDIA Connection: Failed",
    nvidiaLegacyRemapNotice: NVIDIA_LEGACY_REMAP_NOTICE,
  },
  mn: {
    title: "AI Зөвлөл",
    badge: "Founder · 5-AI",
    founderBadge: "Зөвхөн Үүсгэн Байгуулагч",
    founderOnlyTitle: "403 — Зөвхөн Үүсгэн Байгуулагчийн Төв",
    founderOnlyBody:
      "AI Зөвлөлийн команд төвд зөвхөн баталгаажсан үүсгэн байгуулагч хандах эрхтэй.",
    backToChats: "Чат руу буцах",
    pinnedSubtitle: "Gemini, Claude, ChatGPT (Astra), NVIDIA NIM ба Antigravity нэг дор",
    navHint: "Олон-AI Зөвлөл",
    modeLabel: "Хариулах горим",
    modeMention: "@mention",
    modeRoundtable: "Дугуй ширээ (1 тойрог)",
    modeDebate: "Хэлэлцүүлэг (Төлөвлөгөө)",
    modeMentionHint:
      "Зөвхөн дурдсан (@gemini, @claude, @chatgpt, @antigravity, @nvidia) эсвэл сонгосон AI-ууд хариулна.",
    modeRoundtableHint:
      "Сонгосон бэлэн AI-ууд өмнөх хариуг уншиж дараалан 1 удаа хариулаад товч нэгтгэл гаргана.",
    modeDebateHint:
      "Дүрэмт хэлэлцүүлэг: Architect санал гаргана -> Critic эрсдэл шалгана -> Builder нэгдсэн төлөвлөгөө боловсруулна.",
    debateRole: {
      architect: "Архитектор",
      critic: "Шүүмжлэгч",
      builder: "Гүйцэтгэгч",
    },
    claudeSecretNeeded:
      "Claude-ийн API түлхүүрийг Supabase Secrets-д нэмэх эсвэл Local Bridge ашиглана уу",
    nvidiaSecretNeeded: "NVIDIA_API_KEY-г Cloudflare Pages Secrets эсвэл BYOK API Keys-д нэмнэ үү",
    antigravityDirect: "Шууд загвар",
    antigravityBridge: "Local Bridge",
    antigravityModeLabel: "Antigravity горим",
    tasksSchemaMissing:
      "0083_founder_council_tasks.sql migration нь live Supabase дээр хараахан хийгдээгүй байна.",
    openAgentRunner: "Agent Runner",
    modelOverridesLabel: "Загварууд",
    actionPlanTitle: "Нэгдсэн Үйлдлийн Төлөвлөгөө",
    branchLocked: "Түгжсэн салбар: cloudflare-live",
    approveAndRun: "Зөвшөөрөөд ажиллуулах",
    approving: "Дараалалд оруулж байна…",
    taskQueued: "Зөвшөөрөгдөж local Astra bridge-ийн дараалалд орлоо.",
    tasksTitle: "Гүйцэтгэх Даалгаврууд",
    noTasks: "Одоогоор зөвшөөрөгдсөн даалгавар алга.",
    taskStatus: {
      pending_approval: "Зөвшөөрөл хүлээж байна",
      queued: "Дараалалд",
      running: "Ажиллаж байна",
      succeeded: "Амжилттай",
      failed: "Амжилтгүй",
    },
    ready: "Бэлэн",
    readySecret: "Бэлэн · Secret",
    needsKey: "API түлхүүр хэрэгтэй",
    addKey: "Түлхүүр нэмэх",
    mindPickerLabel: "Оролцож буй Mind-ууд",
    attachMinds: "Mind холбох",
    clearMinds: "Mind-гүй",
    searchMindsPh: "Mind хайх…",
    noMindsFound: "Тохирох Mind алга",
    mindLimitReached: "Нэг дор хамгийн ихдээ 4 Mind холбоно.",
    welcomeTitle: "Үүсгэн Байгуулагчийн AI Зөвлөл",
    welcomeBody:
      "Gemini, Claude, ChatGPT / Astra, NVIDIA NIM болон Antigravity-г өөрийн Mind мэдлэг дээр хэлэлцүүлж, зөвхөн зөвшөөрсөн төлөвлөгөөг cloudflare-live дээр ажиллуулаарай.",
    composerPh: "@gemini @claude @chatgpt @antigravity @nvidia гэж дурдах эсвэл сайжруулалт хэлэлцэх…",
    send: "Илгээх",
    sending: "Хэлэлцэж байна…",
    retry: "Дахин оролдох",
    retrying: "Дахин ачаалж байна…",
    synthesis: "Нэгтгэл",
    tokens: (inTok: number, outTok: number) => `${inTok} ор / ${outTok} гар`,
    roundTokens: (total: number) => `Тойргийн токен: ${total}`,
    clearChat: "Өрөө цэвэрлэх",
    clearConfirm: "AI Зөвлөлийн бүх мессежийг цэвэрлэх үү?",
    clearedToast: "Өрөө цэвэрлэгдлээ",
    signIn: "AI Зөвлөлийг нээхийн тулд нэвтэрнэ үү",
    loading: "AI Зөвлөлийг ачаалж байна…",
    loadingModels: "Идэвхтэй агентуудыг шалгаж байна…",
    loadTimeout: "AI Зөвлөл удаан хариулж байна. Дахин оролдоно уу.",
    loadRetry: "Дахин оролдох",
    composerHint: "Enter — илгээх · Shift+Enter — шинэ мөр",
    requestFailed: "AI Зөвлөлийн хүсэлт амжилтгүй боллоо",
    noReadyTargets: "Сонгосон загваруудад идэвхтэй API түлхүүр алга байна.",
    openAssistant: "Туслах Төв",
    allowFreeFallback: "Үнэгүй fallback зөвшөөрөх",
    fallbackBadge: (from: string, to: string) => `fallback ${from} → ${to}`,
    flagshipKeyTitle: "Council Flagship Gemini Түлхүүр",
    flagshipKeyHint:
      "Зөвхөн gemini-4-carbon ба gemini-4-neon-д зориулсан төлбөртэй түлхүүр (15 үнэгүй апп-ын gemini түлхүүртэй огт холилдохгүй).",
    flagshipKeyPlaceholder: "AIza... (төлбөртэй Gemini API key)",
    saveFlagshipKey: "Flagship түлхүүр хадгалах",
    savingFlagshipKey: "Шалгаж хадгалж байна…",
    flagshipKeySaved: "Council Flagship Gemini түлхүүр хадгалагдлаа.",
    flagshipKeyReady: "Төлбөртэй Flagship бэлэн",
    runFullAudit: "Бүрэн Аудит Ажиллуулах",
    auditing: "Аудит дараалалд оруулж байна…",
    auditQueued: "Бүрэн аудит Local Bridge дараалалд орлоо.",
    bridgeOnline: (sec: number) => `Bridge: Онлайн (${sec}с өмнө)`,
    bridgeOffline: "Bridge: Офлайн — bun run council:bridge ажиллуулна уу",
    bridgeSchemaMissing: "Bridge: 0085 migration хийнэ үү",
    testNvidiaConnection: "Test NVIDIA Connection",
    testingNvidiaConnection: "NVIDIA шалгаж байна…",
    nvidiaConnected: "NVIDIA Холболт: Холбогдсон",
    nvidiaFailed: "NVIDIA Холболт: Амжилтгүй",
    nvidiaLegacyRemapNotice: NVIDIA_LEGACY_REMAP_NOTICE,
  },
  ko: {
    title: "AI 카운슬",
    badge: "창립자 · 5-AI",
    founderBadge: "창립자 전용",
    founderOnlyTitle: "403 — 창립자 커맨드 센터",
    founderOnlyBody: "AI 카운슬 커맨드 센터는 인증된 창립자 계정만 접근할 수 있습니다.",
    backToChats: "채팅으로 돌아가기",
    pinnedSubtitle: "Gemini, Claude, ChatGPT (Astra), NVIDIA NIM 및 Antigravity 합동 회의",
    navHint: "멀티 AI 카운슬",
    modeLabel: "응답 모드",
    modeMention: "@mention",
    modeRoundtable: "라운드테이블 (최대 1회)",
    modeDebate: "토론 (실행 계획)",
    modeMentionHint:
      "태그된(@gemini, @claude, @chatgpt, @antigravity, @nvidia) 또는 선택된 AI만 답변합니다.",
    modeRoundtableHint:
      "선택된 활성 AI들이 이전 답변을 읽고 순차적으로 1회만 답변한 뒤 핵심 요약을 제시합니다.",
    modeDebateHint:
      "역할 기반 토론: Architect 제안 -> Critic 리스크 검토 -> Builder 실행 계획 작성 (자동 실행 없음).",
    debateRole: {
      architect: "아키텍트",
      critic: "비평가",
      builder: "빌더",
    },
    claudeSecretNeeded: "Supabase Secrets에 Claude API 키를 추가하거나 Local Bridge를 사용하세요",
    nvidiaSecretNeeded: "Cloudflare Pages Secrets 또는 BYOK API Keys에 NVIDIA_API_KEY를 추가하세요",
    antigravityDirect: "직접 모델",
    antigravityBridge: "로컬 브리지",
    antigravityModeLabel: "Antigravity 모드",
    tasksSchemaMissing:
      "라이브 Supabase에 0083_founder_council_tasks.sql 마이그레이션이 아직 적용되지 않았습니다.",
    openAgentRunner: "Agent Runner",
    modelOverridesLabel: "모델",
    actionPlanTitle: "통합 실행 계획",
    branchLocked: "브랜치 고정: cloudflare-live",
    approveAndRun: "승인 및 실행",
    approving: "대기열 등록 중…",
    taskQueued: "승인되어 로컬 Astra 브리지 대기열에 등록되었습니다.",
    tasksTitle: "실행 작업",
    noTasks: "아직 승인된 실행 작업이 없습니다.",
    taskStatus: {
      pending_approval: "승인 대기",
      queued: "대기 중",
      running: "실행 중",
      succeeded: "성공",
      failed: "실패",
    },
    ready: "준비됨",
    readySecret: "준비됨 · Secret",
    needsKey: "API 키 필요",
    addKey: "키 추가",
    mindPickerLabel: "컨텍스트 마인드",
    attachMinds: "마인드 연결",
    clearMinds: "마인드 없음",
    searchMindsPh: "마인드 검색…",
    noMindsFound: "일치하는 마인드 없음",
    mindLimitReached: "한 번에 최대 4개의 마인드를 연결할 수 있습니다.",
    welcomeTitle: "창립자 전용 AI 카운슬",
    welcomeBody:
      "Gemini, Claude, ChatGPT / Astra, NVIDIA NIM, Antigravity가 내 마인드를 바탕으로 토론하고, 승인된 계획만 cloudflare-live에 큐잉합니다.",
    composerPh: "@gemini @claude @chatgpt @antigravity @nvidia 태그 또는 개선 토론 입력…",
    send: "보내기",
    sending: "토론 중…",
    retry: "다시 시도",
    retrying: "재시도 중…",
    synthesis: "종합 요약",
    tokens: (inTok: number, outTok: number) => `입력 ${inTok} / 출력 ${outTok}`,
    roundTokens: (total: number) => `라운드 토큰: ${total}`,
    clearChat: "방 비우기",
    clearConfirm: "AI 카운슬 메시지를 모두 삭제할까요?",
    clearedToast: "대화방이 비워졌습니다",
    signIn: "AI 카운슬을 열려면 로그인하세요",
    loading: "AI 카운슬 불러오는 중…",
    loadingModels: "활성 에이전트 확인 중…",
    loadTimeout: "응답 시간이 초과되었습니다. 다시 시도하세요.",
    loadRetry: "다시 시도",
    composerHint: "Enter 전송 · Shift+Enter 줄바꿈",
    requestFailed: "AI 카운슬 요청에 실패했습니다",
    noReadyTargets: "선택한 모델에 활성 API 키가 없습니다.",
    openAssistant: "어시스턴트 허브",
    allowFreeFallback: "무료 폴백 허용",
    fallbackBadge: (from: string, to: string) => `폴백 ${from} → ${to}`,
    flagshipKeyTitle: "Council 플래그십 Gemini 키",
    flagshipKeyHint:
      "gemini-4-carbon 및 gemini-4-neon 전용 유료 키 (기존 무료 15개 키와 완전 분리).",
    flagshipKeyPlaceholder: "AIza... (유료 Gemini API 키)",
    saveFlagshipKey: "플래그십 키 저장",
    savingFlagshipKey: "확인 및 저장 중…",
    flagshipKeySaved: "Council 플래그십 Gemini 키가 저장되었습니다.",
    flagshipKeyReady: "유료 플래그십 키 준비됨",
    runFullAudit: "전체 앱 감사 실행",
    auditing: "감사 등록 중…",
    auditQueued: "전체 앱 감사가 로컬 브리지 대기열에 등록되었습니다.",
    bridgeOnline: (sec: number) => `Bridge: 온라인 (${sec}초 전)`,
    bridgeOffline: "Bridge: 오프라인 — bun run council:bridge 실행",
    bridgeSchemaMissing: "Bridge: 0085 마이그레이션 적용 필요",
    testNvidiaConnection: "Test NVIDIA Connection",
    testingNvidiaConnection: "NVIDIA 테스트 중…",
    nvidiaConnected: "NVIDIA 연결: 성공",
    nvidiaFailed: "NVIDIA 연결: 실패",
    nvidiaLegacyRemapNotice: NVIDIA_LEGACY_REMAP_NOTICE,
  },
} as const;
