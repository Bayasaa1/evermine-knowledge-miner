/**
 * Canonical NVIDIA NIM Council execution policy.
 *
 * Pure, browser- and server-safe single source of truth for endpoints,
 * model selection, legacy remapping, deadlines, token limits, and
 * allowlisted telemetry/diagnostic types.
 *
 * Zero credentials, zero network calls, zero server-only imports.
 */

export const NVIDIA_API_BASE_URL = "https://integrate.api.nvidia.com/v1";
export const NVIDIA_CHAT_COMPLETIONS_URL =
  "https://integrate.api.nvidia.com/v1/chat/completions";

export const NVIDIA_PRIMARY_MODEL = "nvidia/nemotron-3.5-super-vl-120b-a12b";
export const NVIDIA_FALLBACK_MODEL = "nvidia/nemotron-3.5-lightning-30b-a3b";

/** Exactly two distinct automatic candidates, in authoritative execution order. */
export const NVIDIA_AUTO_CANDIDATES = [
  NVIDIA_PRIMARY_MODEL,
  NVIDIA_FALLBACK_MODEL,
] as const;

export const NVIDIA_LEGACY_ULTRA_MODEL = "nvidia/nemotron-3-ultra-550b-a55b";
export const NVIDIA_EXCLUDED_KIMI_MODEL = "moonshotai/kimi-k3.1-pro";

/** Permanently excluded from automatic Council selection regardless of cache/DB/catalog state. */
export const NVIDIA_EXCLUDED_AUTO_MODELS: ReadonlySet<string> = new Set([
  NVIDIA_LEGACY_ULTRA_MODEL,
  NVIDIA_EXCLUDED_KIMI_MODEL,
]);

/** Exact legacy aliases remapped in memory to NVIDIA_PRIMARY_MODEL (no substring matching). */
const NVIDIA_LEGACY_ULTRA_ALIASES: ReadonlySet<string> = new Set([
  "nvidia/nemotron-3-ultra-550b-a55b",
  "nemotron-3-ultra-550b-a55b",
]);

/** Authoritative monotonic deadline hierarchy (milliseconds). */
export const NVIDIA_PRIMARY_ATTEMPT_TIMEOUT_MS = 22_000;
export const NVIDIA_FALLBACK_ATTEMPT_TIMEOUT_MS = 15_000;
export const NVIDIA_TOTAL_BUDGET_MS = 40_000;
export const NVIDIA_SINGLE_TURN_ORCHESTRATION_TIMEOUT_MS = 45_000;
export const NVIDIA_API_ROUTE_TIMEOUT_MS = 50_000;
export const NVIDIA_CLIENT_REQUEST_TIMEOUT_MS = 60_000;

/** Negative model-availability cache policy (confirmed model-specific HTTP 404 only). */
export const NVIDIA_NEGATIVE_CACHE_TTL_MS = 1_800_000; // 30 minutes
export const NVIDIA_NEGATIVE_CACHE_MAX_ENTRIES = 256;

/** Council output token limit (no hidden 700-token cap). */
export const NVIDIA_COUNCIL_MAX_TOKENS = 2048;

/** Minimal output token limit for founder-only Test NVIDIA Connection ping. */
export const NVIDIA_DIAGNOSTIC_MAX_TOKENS = 128;

/** Minimum remaining time required before starting a fallback or recovery request. */
export const NVIDIA_MIN_ATTEMPT_START_BUDGET_MS = 500;

export const NVIDIA_DIAGNOSTIC_MISSING_KEY_MESSAGE =
  "NVIDIA API key required. Add a key to test the connection.";

export const NVIDIA_LEGACY_REMAP_NOTICE =
  "Legacy stored model nvidia/nemotron-3-ultra-550b-a55b is remapped at runtime to nvidia/nemotron-3.5-super-vl-120b-a12b. Your saved API key is preserved.";

export type NvidiaFailureCategory =
  | "none"
  | "auth_failed"
  | "forbidden_account"
  | "forbidden_model"
  | "model_unavailable"
  | "rate_limited"
  | "bad_request"
  | "unsupported_thinking_param"
  | "server_error"
  | "network_error"
  | "redirect_rejected"
  | "malformed_json"
  | "empty_content"
  | "reasoning_only"
  | "primary_timeout"
  | "fallback_timeout"
  | "total_deadline_exceeded"
  | "body_timeout"
  | "upstream_timeout"
  | "user_cancelled"
  | "parent_cancelled"
  | "missing_key";

export type NvidiaTimeoutStage =
  | "none"
  | "primary_attempt"
  | "fallback_attempt"
  | "total_budget"
  | "response_body"
  | "user_cancel"
  | "parent_cancel";

export type NvidiaAttemptTelemetry = {
  provider: "nvidia";
  effectiveModel: string;
  attemptNumber: number;
  httpStatus: number | null;
  failureCategory: NvidiaFailureCategory;
  elapsedMs: number;
  timeoutStage: NvidiaTimeoutStage;
  fallbackUsed: boolean;
  compatRetryUsed: boolean;
  finalContentReceived: boolean;
};

export type NvidiaConnectionState =
  | "connected"
  | "configured"
  | "responding"
  | "model_unavailable"
  | "rate_limited"
  | "auth_failed"
  | "primary_timeout"
  | "fallback_timeout"
  | "deadline_exceeded"
  | "reasoning_only"
  | "unknown";

export type NvidiaDiagnosticResult = {
  ok: boolean;
  provider: "nvidia";
  model: string;
  remappedFrom: string | null;
  httpStatus: number | null;
  httpStatusText: string | null;
  latencyMs: number;
  finalContentReceived: boolean;
  compatRetryUsed: boolean;
  failureCategory: NvidiaFailureCategory;
  timeoutStage: NvidiaTimeoutStage;
  reason: string;
  missingKey?: boolean;
};

/**
 * Deterministic runtime normalization for NVIDIA Council model identifiers.
 * Exact-matches legacy Ultra 550B aliases (never substring-matching unrelated IDs)
 * and remaps them in memory to NVIDIA_PRIMARY_MODEL without mutating the DB.
 */
export function normalizeNvidiaCouncilModel(raw: string | null | undefined): {
  model: string;
  remappedFrom: string | null;
} {
  if (typeof raw !== "string") {
    return { model: NVIDIA_PRIMARY_MODEL, remappedFrom: null };
  }
  const trimmed = raw.trim();
  if (!trimmed) {
    return { model: NVIDIA_PRIMARY_MODEL, remappedFrom: null };
  }
  const lower = trimmed.toLowerCase();
  if (NVIDIA_LEGACY_ULTRA_ALIASES.has(lower)) {
    return {
      model: NVIDIA_PRIMARY_MODEL,
      remappedFrom: NVIDIA_LEGACY_ULTRA_MODEL,
    };
  }
  if (NVIDIA_EXCLUDED_AUTO_MODELS.has(lower)) {
    return { model: NVIDIA_PRIMARY_MODEL, remappedFrom: null };
  }
  if (trimmed === NVIDIA_PRIMARY_MODEL || trimmed === NVIDIA_FALLBACK_MODEL) {
    return { model: trimmed, remappedFrom: null };
  }
  // Canonical Council automatic policy never lets arbitrary legacy/external IDs
  // override the verified two-model registry.
  return { model: NVIDIA_PRIMARY_MODEL, remappedFrom: null };
}

/**
 * Returns whether a model identifier is an exact legacy Ultra alias requiring
 * a founder-visible runtime remap notice.
 */
export function isLegacyNvidiaUltraModel(raw: string | null | undefined): boolean {
  if (typeof raw !== "string") return false;
  return NVIDIA_LEGACY_ULTRA_ALIASES.has(raw.trim().toLowerCase());
}

/**
 * Validates that an NVIDIA model supports our verified thinking-mode control.
 * Do not send speculative thinking parameters to unverified fallback models.
 */
export function supportsNvidiaThinkingDisable(modelId: string): boolean {
  return modelId === NVIDIA_PRIMARY_MODEL;
}

/**
 * Computes the attempt timeout from remaining total budget without dividing
 * total budget by candidate count and without resetting the total deadline.
 */
export function computeNvidiaAttemptTimeoutMs(
  configuredAttemptMs: number,
  remainingTotalMs: number,
): number {
  if (!Number.isFinite(remainingTotalMs) || remainingTotalMs <= 0) return 0;
  return Math.max(0, Math.min(configuredAttemptMs, remainingTotalMs));
}

/**
 * Strict allowlist validator for persisted/returned NVIDIA attempt telemetry.
 * Rejects any unexpected fields, secrets, or oversized strings.
 */
const ALLOWED_FAILURE_CATEGORIES: ReadonlySet<string> = new Set<NvidiaFailureCategory>([
  "none",
  "auth_failed",
  "forbidden_account",
  "forbidden_model",
  "model_unavailable",
  "rate_limited",
  "bad_request",
  "unsupported_thinking_param",
  "server_error",
  "network_error",
  "redirect_rejected",
  "malformed_json",
  "empty_content",
  "reasoning_only",
  "primary_timeout",
  "fallback_timeout",
  "total_deadline_exceeded",
  "body_timeout",
  "upstream_timeout",
  "user_cancelled",
  "parent_cancelled",
  "missing_key",
]);

const ALLOWED_TIMEOUT_STAGES: ReadonlySet<string> = new Set<NvidiaTimeoutStage>([
  "none",
  "primary_attempt",
  "fallback_attempt",
  "total_budget",
  "response_body",
  "user_cancel",
  "parent_cancel",
]);

export function sanitizeNvidiaAttemptTelemetry(
  raw: unknown,
): NvidiaAttemptTelemetry | null {
  if (!raw || typeof raw !== "object") return null;
  const r = raw as Record<string, unknown>;
  const model =
    r["effectiveModel"] === NVIDIA_PRIMARY_MODEL || r["effectiveModel"] === NVIDIA_FALLBACK_MODEL
      ? r["effectiveModel"]
      : null;
  if (!model) return null;
  const attemptNumber = Number(r["attemptNumber"]);
  const elapsedMs = Number(r["elapsedMs"]);
  if (!Number.isFinite(attemptNumber) || attemptNumber < 1 || attemptNumber > 10) return null;
  if (!Number.isFinite(elapsedMs) || elapsedMs < 0 || elapsedMs > 120_000) return null;
  const rawStatus = r["httpStatus"];
  const httpStatus =
    typeof rawStatus === "number" && Number.isInteger(rawStatus) && rawStatus >= 100 && rawStatus <= 599
      ? rawStatus
      : null;
  const failureCategory =
    typeof r["failureCategory"] === "string" && ALLOWED_FAILURE_CATEGORIES.has(r["failureCategory"])
      ? (r["failureCategory"] as NvidiaFailureCategory)
      : "network_error";
  const timeoutStage =
    typeof r["timeoutStage"] === "string" && ALLOWED_TIMEOUT_STAGES.has(r["timeoutStage"])
      ? (r["timeoutStage"] as NvidiaTimeoutStage)
      : "none";
  return {
    provider: "nvidia",
    effectiveModel: model,
    attemptNumber: Math.floor(attemptNumber),
    httpStatus,
    failureCategory,
    elapsedMs: Math.round(elapsedMs),
    timeoutStage,
    fallbackUsed: r["fallbackUsed"] === true,
    compatRetryUsed: r["compatRetryUsed"] === true,
    finalContentReceived: r["finalContentReceived"] === true,
  };
}

/** Formats a safe, concise client-side timeout budget for Council requests. */
export function computeCouncilClientTimeoutMs(
  targetCount: number,
  includesNvidia: boolean,
): number {
  const safeCount = Math.max(1, Math.min(8, Math.floor(targetCount) || 1));
  if (safeCount === 1) {
    return NVIDIA_CLIENT_REQUEST_TIMEOUT_MS;
  }
  const perTurn = includesNvidia ? NVIDIA_SINGLE_TURN_ORCHESTRATION_TIMEOUT_MS : 40_000;
  return Math.max(NVIDIA_CLIENT_REQUEST_TIMEOUT_MS, safeCount * perTurn + 15_000);
}
