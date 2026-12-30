/**
 * Canonical server-side NVIDIA NIM execution engine for Evermind AI Council.
 *
 * Enforces:
 * - Fixed official endpoint (https://integrate.api.nvidia.com/v1/chat/completions)
 * - redirect: "manual" with explicit 3xx rejection
 * - Exact two-model automatic candidate sequence (super-vl-120b -> lightning-30b)
 * - Permanent exclusion of legacy Ultra 550B and Kimi K3.1 Pro from automatic routing
 * - Monotonic deadline hierarchy: 22s primary / 15s fallback / 40s total hard budget
 * - enable_thinking: false on primary with single bounded HTTP 400 compatibility retry
 * - Robust response parsing with strict isolation of reasoning_content
 * - Key-scoped, owner-scoped, version-aware 30-minute negative cache (no raw keys/fragments)
 * - Bounded, allowlisted telemetry for Claude and founder diagnostics
 * - Founder-only Test NVIDIA Connection diagnostic ping
 */

import {
  NVIDIA_AUTO_CANDIDATES,
  NVIDIA_CHAT_COMPLETIONS_URL,
  NVIDIA_COUNCIL_MAX_TOKENS,
  NVIDIA_DIAGNOSTIC_MAX_TOKENS,
  NVIDIA_DIAGNOSTIC_MISSING_KEY_MESSAGE,
  NVIDIA_EXCLUDED_AUTO_MODELS,
  NVIDIA_FALLBACK_ATTEMPT_TIMEOUT_MS,
  NVIDIA_FALLBACK_MODEL,
  NVIDIA_MIN_ATTEMPT_START_BUDGET_MS,
  NVIDIA_NEGATIVE_CACHE_MAX_ENTRIES,
  NVIDIA_NEGATIVE_CACHE_TTL_MS,
  NVIDIA_PRIMARY_ATTEMPT_TIMEOUT_MS,
  NVIDIA_PRIMARY_MODEL,
  NVIDIA_TOTAL_BUDGET_MS,
  computeNvidiaAttemptTimeoutMs,
  normalizeNvidiaCouncilModel,
  supportsNvidiaThinkingDisable,
  type NvidiaAttemptTelemetry,
  type NvidiaConnectionState,
  type NvidiaDiagnosticResult,
  type NvidiaFailureCategory,
  type NvidiaTimeoutStage,
} from "./nvidia-council";

export type NvidiaCacheScope = {
  userId: string;
  keyId: string;
  /** Opaque credential revision/rotation identifier (e.g. updated_at). Never a raw key or fragment. */
  keyVersion?: string | null;
};

type NegativeCacheEntry = {
  expiresAt: number;
  version: string;
  scopePrefix: string;
};

/**
 * NOTE: On Cloudflare Workers/Pages this negative cache is isolate-local memory.
 * Entries expire automatically after 30 minutes and clear on isolate cold start.
 * Legacy Ultra 550B and Kimi K3.1 Pro remain permanently excluded from automatic
 * selection regardless of cache misses, expiry, or cold starts.
 */
const NVIDIA_NEGATIVE_CACHE = new Map<string, NegativeCacheEntry>();
const NVIDIA_SCOPE_VERSION = new Map<string, string>();
const NVIDIA_TELEMETRY_BY_OWNER = new Map<string, NvidiaAttemptTelemetry[]>();
const NVIDIA_TELEMETRY_MAX_PER_OWNER = 20;
const NVIDIA_TELEMETRY_MAX_OWNERS = 64;

function scopePrefixOf(scope: NvidiaCacheScope): string {
  const safeUser = scope.userId.trim() || "unknown";
  const safeKey = scope.keyId.trim() || "default";
  return `nvidia:${safeUser}:${safeKey}`;
}

function versionOf(scope: NvidiaCacheScope): string {
  const raw = typeof scope.keyVersion === "string" ? scope.keyVersion.trim() : "";
  return raw || "v0";
}

function cacheEntryKey(scope: NvidiaCacheScope, modelId: string): string {
  return `${scopePrefixOf(scope)}:${versionOf(scope)}:${modelId}`;
}

function syncScopeVersion(scope: NvidiaCacheScope): void {
  const prefix = scopePrefixOf(scope);
  const version = versionOf(scope);
  const prev = NVIDIA_SCOPE_VERSION.get(prefix);
  if (prev !== undefined && prev !== version) {
    // Credential rotated/updated: invalidate stale negative entries for this key.
    for (const [k, entry] of NVIDIA_NEGATIVE_CACHE.entries()) {
      if (entry.scopePrefix === prefix) {
        NVIDIA_NEGATIVE_CACHE.delete(k);
      }
    }
  }
  if (NVIDIA_SCOPE_VERSION.size >= NVIDIA_NEGATIVE_CACHE_MAX_ENTRIES && !NVIDIA_SCOPE_VERSION.has(prefix)) {
    const oldest = NVIDIA_SCOPE_VERSION.keys().next().value;
    if (oldest !== undefined) NVIDIA_SCOPE_VERSION.delete(oldest);
  }
  NVIDIA_SCOPE_VERSION.set(prefix, version);
}

function pruneNegativeCache(nowMs: number): void {
  for (const [k, entry] of NVIDIA_NEGATIVE_CACHE.entries()) {
    if (nowMs >= entry.expiresAt) {
      NVIDIA_NEGATIVE_CACHE.delete(k);
    }
  }
  while (NVIDIA_NEGATIVE_CACHE.size >= NVIDIA_NEGATIVE_CACHE_MAX_ENTRIES) {
    const oldest = NVIDIA_NEGATIVE_CACHE.keys().next().value;
    if (oldest === undefined) break;
    NVIDIA_NEGATIVE_CACHE.delete(oldest);
  }
}

export function isNvidiaModelCachedUnavailable(
  scope: NvidiaCacheScope,
  modelId: string,
  nowMs: number = Date.now(),
): boolean {
  syncScopeVersion(scope);
  const key = cacheEntryKey(scope, modelId);
  const entry = NVIDIA_NEGATIVE_CACHE.get(key);
  if (!entry) return false;
  if (nowMs >= entry.expiresAt || entry.version !== versionOf(scope)) {
    NVIDIA_NEGATIVE_CACHE.delete(key);
    return false;
  }
  return true;
}

export function markNvidiaModelUnavailable(
  scope: NvidiaCacheScope,
  modelId: string,
  nowMs: number = Date.now(),
): void {
  if (!modelId.trim()) return;
  syncScopeVersion(scope);
  pruneNegativeCache(nowMs);
  const key = cacheEntryKey(scope, modelId);
  NVIDIA_NEGATIVE_CACHE.set(key, {
    expiresAt: nowMs + NVIDIA_NEGATIVE_CACHE_TTL_MS,
    version: versionOf(scope),
    scopePrefix: scopePrefixOf(scope),
  });
}

export function invalidateNvidiaCacheForKey(scope: NvidiaCacheScope): void {
  const prefix = scopePrefixOf(scope);
  for (const [k, entry] of NVIDIA_NEGATIVE_CACHE.entries()) {
    if (entry.scopePrefix === prefix) {
      NVIDIA_NEGATIVE_CACHE.delete(k);
    }
  }
  NVIDIA_SCOPE_VERSION.delete(prefix);
}

export function clearNvidiaUnavailableCache(): void {
  NVIDIA_NEGATIVE_CACHE.clear();
  NVIDIA_SCOPE_VERSION.clear();
}

export function getNvidiaNegativeCacheSize(): number {
  return NVIDIA_NEGATIVE_CACHE.size;
}

export function recordNvidiaTelemetry(
  userId: string,
  entry: NvidiaAttemptTelemetry,
): void {
  const owner = userId.trim();
  if (!owner) return;
  if (!NVIDIA_TELEMETRY_BY_OWNER.has(owner) && NVIDIA_TELEMETRY_BY_OWNER.size >= NVIDIA_TELEMETRY_MAX_OWNERS) {
    const oldest = NVIDIA_TELEMETRY_BY_OWNER.keys().next().value;
    if (oldest !== undefined) NVIDIA_TELEMETRY_BY_OWNER.delete(oldest);
  }
  const existing = NVIDIA_TELEMETRY_BY_OWNER.get(owner) ?? [];
  existing.push(entry);
  if (existing.length > NVIDIA_TELEMETRY_MAX_PER_OWNER) {
    existing.splice(0, existing.length - NVIDIA_TELEMETRY_MAX_PER_OWNER);
  }
  NVIDIA_TELEMETRY_BY_OWNER.set(owner, existing);
}

export function getRecentNvidiaTelemetry(userId: string): NvidiaAttemptTelemetry[] {
  const owner = userId.trim();
  if (!owner) return [];
  return [...(NVIDIA_TELEMETRY_BY_OWNER.get(owner) ?? [])];
}

export function clearNvidiaTelemetry(userId?: string): void {
  if (userId) NVIDIA_TELEMETRY_BY_OWNER.delete(userId.trim());
  else NVIDIA_TELEMETRY_BY_OWNER.clear();
}

export function deriveNvidiaConnectionState(
  userId: string,
  configured: boolean,
): NvidiaConnectionState {
  if (!configured) return "unknown";
  const recent = getRecentNvidiaTelemetry(userId);
  const last = recent[recent.length - 1];
  if (!last) {
    // A saved BYOK key alone is never reported as connected or responding.
    return "configured";
  }
  if (last.finalContentReceived && last.httpStatus === 200) {
    return "responding";
  }
  switch (last.failureCategory) {
    case "model_unavailable":
      return "model_unavailable";
    case "rate_limited":
      return "rate_limited";
    case "auth_failed":
    case "forbidden_account":
      return "auth_failed";
    case "primary_timeout":
      return "primary_timeout";
    case "fallback_timeout":
      return "fallback_timeout";
    case "total_deadline_exceeded":
    case "body_timeout":
      return "deadline_exceeded";
    case "reasoning_only":
      return "reasoning_only";
    default:
      return "unknown";
  }
}

/**
 * Builds the canonical automatic NVIDIA Council candidate sequence.
 * ALWAYS strictly a subset of [NVIDIA_PRIMARY_MODEL, NVIDIA_FALLBACK_MODEL]
 * (maximum 2 distinct models), never including Ultra 550B, Kimi K3.1 Pro,
 * live catalog discoveries, or stored legacy rows.
 */
export function buildNvidiaCouncilCandidates(
  scope: NvidiaCacheScope,
  nowMs: number = Date.now(),
): string[] {
  const eligible = NVIDIA_AUTO_CANDIDATES.filter(
    (model) =>
      !NVIDIA_EXCLUDED_AUTO_MODELS.has(model.toLowerCase()) &&
      !isNvidiaModelCachedUnavailable(scope, model, nowMs),
  );
  // If both canonical models were transiently negative-cached, still avoid legacy/excluded models.
  return eligible.length > 0 ? [...eligible] : [...NVIDIA_AUTO_CANDIDATES];
}

export function defaultMonotonicNow(): number {
  return typeof performance !== "undefined" && typeof performance.now === "function"
    ? performance.now()
    : Date.now();
}

export type NvidiaChatMessage = {
  role: "system" | "user" | "assistant";
  content: string;
};

/**
 * Builds the canonical NVIDIA Chat Completions request payload.
 * Sends `chat_template_kwargs: { enable_thinking: false }` only for the
 * supported primary model unless explicitly omitted during the single
 * compatibility retry.
 */
export function buildNvidiaChatPayload(opts: {
  model: string;
  messages: NvidiaChatMessage[];
  maxTokens: number;
  includeThinkingDisable?: boolean;
}): Record<string, unknown> {
  const useThinkingDisable =
    opts.includeThinkingDisable !== false && supportsNvidiaThinkingDisable(opts.model);
  return {
    model: opts.model,
    messages: opts.messages,
    max_tokens: opts.maxTokens,
    stream: false,
    ...(useThinkingDisable
      ? { chat_template_kwargs: { enable_thinking: false } }
      : {}),
  };
}

/** Strips sensitive keys/tokens/headers from diagnostic error text. */
export function redactNvidiaText(raw: string, secretKey?: string): string {
  let clean = raw;
  if (secretKey && secretKey.length >= 6) {
    clean = clean.replaceAll(secretKey, "[redacted]");
  }
  return clean
    .replace(
      /\b(?:nvapi-[\w-]{6,}|sk-[\w-]{8,}|AIza[\w-]{8,}|eyJ[\w-]{10,}\.[\w-]+\.[\w-]*)\b/gi,
      "[redacted]",
    )
    .replace(/Bearer\s+[\w.-]{6,}/gi, "Bearer [redacted]")
    .replace(/\b(?:account|org|function)[_-]?id["']?\s*[:=]\s*["']?[A-Za-z0-9_-]{8,}["']?/gi, "[redacted]")
    .replace(/\s+/g, " ")
    .trim();
}

function parseProviderErrorPayload(rawBody: string): {
  errType: string;
  errMessage: string;
  parsed: boolean;
} {
  const trimmed = rawBody.trim().slice(0, 2000);
  if (!trimmed) return { errType: "", errMessage: "", parsed: false };
  try {
    const json = JSON.parse(trimmed) as {
      error?: { message?: unknown; type?: unknown; code?: unknown } | string;
      message?: unknown;
      detail?: unknown;
      type?: unknown;
    };
    if (json && typeof json === "object") {
      if (typeof json.error === "object" && json.error) {
        const errType =
          typeof json.error.type === "string"
            ? json.error.type
            : typeof json.error.code === "string"
              ? json.error.code
              : "";
        const errMessage = typeof json.error.message === "string" ? json.error.message : "";
        return { errType, errMessage, parsed: true };
      }
      if (typeof json.error === "string") {
        return { errType: "", errMessage: json.error, parsed: true };
      }
      if (typeof json.detail === "string") {
        return { errType: "", errMessage: json.detail, parsed: true };
      }
      if (typeof json.message === "string") {
        const errType = typeof json.type === "string" ? json.type : "";
        return { errType, errMessage: json.message, parsed: true };
      }
    }
  } catch {
    return { errType: "", errMessage: trimmed.slice(0, 300), parsed: false };
  }
  return { errType: "", errMessage: "", parsed: true };
}

/**
 * Returns true ONLY for HTTP 400 errors specifically indicating that
 * `chat_template_kwargs` or `enable_thinking` is unsupported or invalid.
 */
export function isUnsupportedThinkingParamError(
  status: number,
  rawBody: string,
): boolean {
  if (status !== 400) return false;
  const { errMessage, errType } = parseProviderErrorPayload(rawBody);
  const combined = `${errType} ${errMessage}`.toLowerCase();
  const mentionsThinkingField =
    combined.includes("chat_template_kwargs") || combined.includes("enable_thinking");
  if (!mentionsThinkingField) return false;
  return /(unsupported|invalid|unknown|unexpected|unrecognized|extra|not allowed|not permitted|forbidden|additional propert|does not support|no such)/i.test(
    combined,
  );
}

/**
 * Returns true ONLY for confirmed model-specific HTTP 404 unavailability.
 * Generic endpoint 404s (e.g. HTML page, "Cannot POST /v1/chat/completions")
 * must NEVER be cached as model unavailability.
 */
export function isConfirmedNvidiaModelNotFound(
  status: number,
  rawBody: string,
): boolean {
  if (status !== 404) return false;
  const lowerBody = rawBody.toLowerCase();
  if (lowerBody.includes("<html") || lowerBody.includes("cannot post")) return false;
  const { errMessage, errType, parsed } = parseProviderErrorPayload(rawBody);
  const text = `${errType} ${errMessage}`.toLowerCase();
  if (!text.trim()) return false;
  if (/(endpoint|route|path).*(not found|does not exist)/i.test(text)) return false;
  if (!parsed && !/(model|function|nemotron)/i.test(text)) return false;
  return /(model.*not found|not found.*model|unknown model|no such model|function.*not found|not found.*account|model.*does not exist|model.*not available|invalid model)/i.test(
    text,
  );
}

/**
 * Distinguishes model-specific HTTP 403 access denials from account-wide denials.
 * Account-wide denials stop immediately; only confirmed model-specific denials allow fallback.
 */
export function isModelSpecificForbidden(
  status: number,
  rawBody: string,
): boolean {
  if (status !== 403) return false;
  const { errMessage, errType } = parseProviderErrorPayload(rawBody);
  const text = `${errType} ${errMessage}`.toLowerCase();
  if (!text.trim()) return false;
  if (/(account|billing|organization|api key|credential|suspended|disabled|global|ip)/i.test(text)) {
    if (!/(model|entitlement.*model|access to model|not authorized for model)/i.test(text)) {
      return false;
    }
  }
  return /(model.*(forbidden|not authorized|not allowed|access denied|restricted|entitlement|permission)|access to (this )?model|not authorized for model|model access)/i.test(
    text,
  );
}

/** Parses Retry-After header (delta-seconds or HTTP date) into milliseconds, bounded safely. */
export function parseRetryAfterMs(headerValue: string | null, wallNowMs: number = Date.now()): number | null {
  if (!headerValue) return null;
  const trimmed = headerValue.trim();
  if (!trimmed) return null;
  if (/^\d+(?:\.\d+)?$/.test(trimmed)) {
    const sec = Number(trimmed);
    if (!Number.isFinite(sec) || sec < 0) return null;
    return Math.min(60_000, Math.round(sec * 1000));
  }
  const dateMs = Date.parse(trimmed);
  if (Number.isFinite(dateMs)) {
    return Math.max(0, Math.min(60_000, dateMs - wallNowMs));
  }
  return null;
}

export type ParsedNvidiaCompletion = {
  ok: boolean;
  finalContent: string;
  hasReasoningOnly: boolean;
  finishReason: string | null;
  inputTokens: number;
  outputTokens: number;
  failureCategory: NvidiaFailureCategory;
  reason: string;
};

/**
 * Safely parses an NVIDIA Chat Completions HTTP 200 body.
 * - Never treats empty content as success.
 * - Never returns or exposes `reasoning_content`.
 * - Preserves Unicode and Cyrillic Mongolian verbatim.
 */
export function parseNvidiaCompletionBody(rawBody: string): ParsedNvidiaCompletion {
  let json: unknown;
  try {
    json = JSON.parse(rawBody);
  } catch {
    return {
      ok: false,
      finalContent: "",
      hasReasoningOnly: false,
      finishReason: null,
      inputTokens: 0,
      outputTokens: 0,
      failureCategory: "malformed_json",
      reason: "Malformed JSON response from NVIDIA",
    };
  }
  if (!json || typeof json !== "object") {
    return {
      ok: false,
      finalContent: "",
      hasReasoningOnly: false,
      finishReason: null,
      inputTokens: 0,
      outputTokens: 0,
      failureCategory: "malformed_json",
      reason: "Unexpected response shape from NVIDIA",
    };
  }
  const body = json as {
    error?: { message?: unknown; type?: unknown } | string;
    choices?: {
      finish_reason?: unknown;
      message?: {
        content?: unknown;
        reasoning_content?: unknown;
      };
    }[];
    usage?: {
      prompt_tokens?: unknown;
      completion_tokens?: unknown;
    };
  };

  if (body.error) {
    return {
      ok: false,
      finalContent: "",
      hasReasoningOnly: false,
      finishReason: null,
      inputTokens: 0,
      outputTokens: 0,
      failureCategory: "bad_request",
      reason: "Provider error returned in response body",
    };
  }

  const inputTokens =
    typeof body.usage?.prompt_tokens === "number" && Number.isFinite(body.usage.prompt_tokens)
      ? Math.max(0, Math.round(body.usage.prompt_tokens))
      : 0;
  const outputTokens =
    typeof body.usage?.completion_tokens === "number" && Number.isFinite(body.usage.completion_tokens)
      ? Math.max(0, Math.round(body.usage.completion_tokens))
      : 0;

  const firstChoice = Array.isArray(body.choices) ? body.choices[0] : undefined;
  if (!firstChoice || typeof firstChoice !== "object") {
    return {
      ok: false,
      finalContent: "",
      hasReasoningOnly: false,
      finishReason: null,
      inputTokens,
      outputTokens,
      failureCategory: "empty_content",
      reason: "Missing completion choices from NVIDIA",
    };
  }

  const finishReason =
    typeof firstChoice.finish_reason === "string" ? firstChoice.finish_reason : null;
  const rawContent = firstChoice.message?.content;
  let text = "";
  if (typeof rawContent === "string") {
    text = rawContent;
  } else if (Array.isArray(rawContent)) {
    text = rawContent
      .map((part) => {
        if (typeof part === "string") return part;
        if (part && typeof part === "object") {
          const p = part as { type?: unknown; text?: unknown };
          if (p.type === "reasoning" || p.type === "thinking") return "";
          return typeof p.text === "string" ? p.text : "";
        }
        return "";
      })
      .join("");
  }

  const finalContent = text.trim();
  if (finalContent) {
    return {
      ok: true,
      finalContent,
      hasReasoningOnly: false,
      finishReason,
      inputTokens,
      outputTokens,
      failureCategory: "none",
      reason: "Final content received",
    };
  }

  const rawReasoning = firstChoice.message?.reasoning_content;
  const hasReasoning = typeof rawReasoning === "string" && rawReasoning.trim().length > 0;
  if (hasReasoning) {
    return {
      ok: false,
      finalContent: "",
      hasReasoningOnly: true,
      finishReason,
      inputTokens,
      outputTokens,
      failureCategory: "reasoning_only",
      reason:
        finishReason === "length"
          ? "Output tokens exhausted during internal reasoning (no final answer)"
          : "Provider returned internal reasoning only without final content",
    };
  }

  return {
    ok: false,
    finalContent: "",
    hasReasoningOnly: false,
    finishReason,
    inputTokens,
    outputTokens,
    failureCategory: "empty_content",
    reason:
      finishReason === "length"
        ? "Output tokens exhausted with empty final content"
        : "Provider returned empty final content",
  };
}

function humanHttpReason(category: NvidiaFailureCategory, status: number | null): string {
  switch (category) {
    case "auth_failed":
      return "Authentication failed (check saved NVIDIA API key)";
    case "forbidden_account":
      return "Account access denied by NVIDIA";
    case "forbidden_model":
      return "Model access restricted for this key";
    case "model_unavailable":
      return "Model unavailable (HTTP 404)";
    case "rate_limited":
      return "Provider rate limit";
    case "bad_request":
      return status ? `Request rejected (HTTP ${status})` : "Invalid request";
    case "server_error":
      return status ? `NVIDIA server error (HTTP ${status})` : "NVIDIA server error";
    case "upstream_timeout":
      return status ? `Upstream HTTP timeout (${status})` : "Upstream timeout";
    case "redirect_rejected":
      return "Unexpected redirect rejected";
    case "network_error":
      return "Network connection failure";
    case "malformed_json":
      return "Malformed JSON response from NVIDIA";
    case "empty_content":
      return "HTTP 200 returned empty final content";
    case "reasoning_only":
      return "Reasoning-only response (no final answer)";
    case "primary_timeout":
      return "Primary model deadline exceeded";
    case "fallback_timeout":
      return "Fallback model deadline exceeded";
    case "total_deadline_exceeded":
      return "Total NVIDIA deadline exceeded";
    case "body_timeout":
      return "Response body read timed out";
    case "user_cancelled":
      return "Request cancelled by user";
    case "parent_cancelled":
      return "Request cancelled";
    case "missing_key":
      return NVIDIA_DIAGNOSTIC_MISSING_KEY_MESSAGE;
    default:
      return "Connected";
  }
}

function safeStatusText(status: number, rawText?: string): string {
  const clean = (rawText ?? "").replace(/[^\w\s-]/g, "").trim().slice(0, 40);
  if (clean) return `${status} ${clean}`;
  const table: Record<number, string> = {
    200: "200 OK",
    400: "400 Bad Request",
    401: "401 Unauthorized",
    403: "403 Forbidden",
    404: "404 Not Found",
    408: "408 Request Timeout",
    429: "429 Too Many Requests",
    500: "500 Internal Server Error",
    502: "502 Bad Gateway",
    503: "503 Service Unavailable",
    504: "504 Gateway Timeout",
  };
  return table[status] ?? String(status);
}

/** Classifies a parent AbortSignal reason to distinguish user cancel vs parent cancel. */
function parentCancelCategory(signal: AbortSignal | undefined): "user_cancelled" | "parent_cancelled" {
  const reason = signal?.reason;
  if (typeof reason === "string" && /user/i.test(reason)) return "user_cancelled";
  if (reason && typeof reason === "object" && "code" in reason && (reason as { code?: unknown }).code === "USER_CANCEL") {
    return "user_cancelled";
  }
  return "parent_cancelled";
}

function isAbortLike(err: unknown): boolean {
  if (!err || typeof err !== "object") return false;
  const name = "name" in err ? String((err as { name?: unknown }).name ?? "") : "";
  const message = "message" in err ? String((err as { message?: unknown }).message ?? "") : "";
  return name === "AbortError" || name === "TimeoutError" || /aborted|timed out/i.test(message);
}

/**
 * Reads response body under a strict AbortSignal so a stalled body stream is
 * promptly cancelled and rejected at the attempt deadline.
 */
async function readResponseTextWithAbort(
  res: Response,
  signal: AbortSignal,
): Promise<string> {
  if (signal.aborted) {
    void res.body?.cancel().catch(() => {});
    throw signal.reason ?? new DOMException("Body read aborted", "AbortError");
  }
  if (!res.body || typeof res.body.getReader !== "function") {
    return await new Promise<string>((resolve, reject) => {
      let settled = false;
      const onAbort = () => {
        if (settled) return;
        settled = true;
        reject(signal.reason ?? new DOMException("Body read timed out", "TimeoutError"));
      };
      signal.addEventListener("abort", onAbort, { once: true });
      res.text().then(
        (text) => {
          if (settled) return;
          settled = true;
          signal.removeEventListener("abort", onAbort);
          resolve(text);
        },
        (err) => {
          if (settled) return;
          settled = true;
          signal.removeEventListener("abort", onAbort);
          reject(err);
        },
      );
    });
  }
  const reader = res.body.getReader();
  const decoder = new TextDecoder("utf-8");
  let output = "";
  let settled = false;
  const onAbort = () => {
    if (settled) return;
    settled = true;
    void reader.cancel().catch(() => {});
  };
  signal.addEventListener("abort", onAbort, { once: true });
  try {
    for (;;) {
      if (signal.aborted) {
        await reader.cancel().catch(() => {});
        throw signal.reason ?? new DOMException("Body read timed out", "TimeoutError");
      }
      const { value, done } = await new Promise<ReadableStreamReadResult<Uint8Array>>(
        (resolve, reject) => {
          const abortReject = () =>
            reject(signal.reason ?? new DOMException("Body read timed out", "TimeoutError"));
          signal.addEventListener("abort", abortReject, { once: true });
          reader.read().then(
            (chunk) => {
              signal.removeEventListener("abort", abortReject);
              resolve(chunk);
            },
            (err) => {
              signal.removeEventListener("abort", abortReject);
              reject(err);
            },
          );
        },
      );
      if (done) break;
      if (value) output += decoder.decode(value, { stream: true });
    }
    output += decoder.decode();
    return output;
  } finally {
    settled = true;
    signal.removeEventListener("abort", onAbort);
    reader.releaseLock();
  }
}

async function sleepWithAbort(ms: number, signal?: AbortSignal): Promise<boolean> {
  if (ms <= 0) return true;
  if (signal?.aborted) return false;
  return await new Promise<boolean>((resolve) => {
    const onAbort = () => {
      clearTimeout(timer);
      resolve(false);
    };
    const timer = setTimeout(() => {
      signal?.removeEventListener("abort", onAbort);
      resolve(true);
    }, ms);
    signal?.addEventListener("abort", onAbort, { once: true });
  });
}

type SingleHttpOutcome = {
  ok: boolean;
  text: string;
  inputTokens: number;
  outputTokens: number;
  httpStatus: number | null;
  httpStatusText: string | null;
  failureCategory: NvidiaFailureCategory;
  timeoutStage: NvidiaTimeoutStage;
  reason: string;
  rawBody: string;
  retryAfterMs: number | null;
  compatRetryUsed: boolean;
  elapsedMs: number;
};

async function performSingleNvidiaRequest(opts: {
  apiKey: string;
  model: string;
  messages: NvidiaChatMessage[];
  maxTokens: number;
  attemptTimeoutMs: number;
  isFallback: boolean;
  parentSignal?: AbortSignal;
  fetchImpl: typeof fetch;
  nowMs: () => number;
  wallNowMs: () => number;
  allowCompatRetry: boolean;
  allowReasoningRecovery: boolean;
  deadlineKind: "primary" | "fallback" | "total";
}): Promise<SingleHttpOutcome> {
  const startMs = opts.nowMs();
  const attemptDeadline = startMs + opts.attemptTimeoutMs;
  let compatRetryUsed = false;
  let reasoningRecoveryUsed = false;
  let includeThinkingDisable = supportsNvidiaThinkingDisable(opts.model);
  let activeMessages = opts.messages;
  let activeMaxTokens = opts.maxTokens;

  for (;;) {
    const remaining = attemptDeadline - opts.nowMs();
    if (opts.parentSignal?.aborted) {
      const cat = parentCancelCategory(opts.parentSignal);
      return {
        ok: false,
        text: "",
        inputTokens: 0,
        outputTokens: 0,
        httpStatus: null,
        httpStatusText: null,
        failureCategory: cat,
        timeoutStage: cat === "user_cancelled" ? "user_cancel" : "parent_cancel",
        reason: humanHttpReason(cat, null),
        rawBody: "",
        retryAfterMs: null,
        compatRetryUsed,
        elapsedMs: Math.max(0, Math.round(opts.nowMs() - startMs)),
      };
    }
    if (remaining <= 0) {
      const cat: NvidiaFailureCategory =
        opts.deadlineKind === "total"
          ? "total_deadline_exceeded"
          : opts.isFallback
            ? "fallback_timeout"
            : "primary_timeout";
      const stage: NvidiaTimeoutStage =
        opts.deadlineKind === "total"
          ? "total_budget"
          : opts.isFallback
            ? "fallback_attempt"
            : "primary_attempt";
      return {
        ok: false,
        text: "",
        inputTokens: 0,
        outputTokens: 0,
        httpStatus: null,
        httpStatusText: null,
        failureCategory: cat,
        timeoutStage: stage,
        reason: humanHttpReason(cat, null),
        rawBody: "",
        retryAfterMs: null,
        compatRetryUsed,
        elapsedMs: Math.max(0, Math.round(opts.nowMs() - startMs)),
      };
    }

    const controller = new AbortController();
    let timedOut = false;
    let bodyPhase = false;
    const onParentAbort = () => controller.abort(opts.parentSignal?.reason);
    opts.parentSignal?.addEventListener("abort", onParentAbort, { once: true });
    const timer = setTimeout(() => {
      timedOut = true;
      controller.abort(new DOMException("NVIDIA attempt timed out", "TimeoutError"));
    }, remaining);

    try {
      const payload = buildNvidiaChatPayload({
        model: opts.model,
        messages: activeMessages,
        maxTokens: activeMaxTokens,
        includeThinkingDisable,
      });

      // Workers rejects a method call that passes opts as the receiver of global fetch.
      const { fetchImpl } = opts;
      const res = await fetchImpl(NVIDIA_CHAT_COMPLETIONS_URL, {
        method: "POST",
        redirect: "manual",
        signal: controller.signal,
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${opts.apiKey}`,
        },
        body: JSON.stringify(payload),
      });

      // Strictly reject unexpected 3xx redirects so Authorization headers never forward.
      if (res.status >= 300 && res.status < 400) {
        void res.body?.cancel().catch(() => {});
        return {
          ok: false,
          text: "",
          inputTokens: 0,
          outputTokens: 0,
          httpStatus: res.status,
          httpStatusText: safeStatusText(res.status, res.statusText),
          failureCategory: "redirect_rejected",
          timeoutStage: "none",
          reason: humanHttpReason("redirect_rejected", res.status),
          rawBody: "",
          retryAfterMs: null,
          compatRetryUsed,
          elapsedMs: Math.max(0, Math.round(opts.nowMs() - startMs)),
        };
      }

      bodyPhase = true;
      const rawBody = await readResponseTextWithAbort(res, controller.signal);

      if (opts.parentSignal?.aborted) {
        const cat = parentCancelCategory(opts.parentSignal);
        return {
          ok: false,
          text: "",
          inputTokens: 0,
          outputTokens: 0,
          httpStatus: res.status,
          httpStatusText: safeStatusText(res.status, res.statusText),
          failureCategory: cat,
          timeoutStage: cat === "user_cancelled" ? "user_cancel" : "parent_cancel",
          reason: humanHttpReason(cat, res.status),
          rawBody: "",
          retryAfterMs: null,
          compatRetryUsed,
          elapsedMs: Math.max(0, Math.round(opts.nowMs() - startMs)),
        };
      }

      if (timedOut) {
        const cat: NvidiaFailureCategory =
          opts.deadlineKind === "total"
            ? "total_deadline_exceeded"
            : bodyPhase
              ? "body_timeout"
              : opts.isFallback
                ? "fallback_timeout"
                : "primary_timeout";
        return {
          ok: false,
          text: "",
          inputTokens: 0,
          outputTokens: 0,
          httpStatus: res.status,
          httpStatusText: safeStatusText(res.status, res.statusText),
          failureCategory: cat,
          timeoutStage:
            opts.deadlineKind === "total"
              ? "total_budget"
              : bodyPhase
                ? "response_body"
                : opts.isFallback
                  ? "fallback_attempt"
                  : "primary_attempt",
          reason: humanHttpReason(cat, res.status),
          rawBody: "",
          retryAfterMs: null,
          compatRetryUsed,
          elapsedMs: Math.max(0, Math.round(opts.nowMs() - startMs)),
        };
      }

      if (res.ok) {
        const parsed = parseNvidiaCompletionBody(rawBody);
        if (parsed.ok) {
          return {
            ok: true,
            text: parsed.finalContent,
            inputTokens: parsed.inputTokens,
            outputTokens: parsed.outputTokens,
            httpStatus: res.status,
            httpStatusText: safeStatusText(res.status, res.statusText),
            failureCategory: "none",
            timeoutStage: "none",
            reason: "Final content received",
            rawBody: "",
            retryAfterMs: null,
            compatRetryUsed,
            elapsedMs: Math.max(0, Math.round(opts.nowMs() - startMs)),
          };
        }
        // Bounded final-answer-only recovery when reasoning_content arrived without final content.
        if (
          parsed.hasReasoningOnly &&
          opts.allowReasoningRecovery &&
          !reasoningRecoveryUsed &&
          attemptDeadline - opts.nowMs() > 4_000
        ) {
          reasoningRecoveryUsed = true;
          activeMaxTokens = Math.min(opts.maxTokens, 1024);
          activeMessages = [
            ...opts.messages,
            {
              role: "user",
              content: "Provide only the concise final answer now. No reasoning.",
            },
          ];
          continue;
        }
        return {
          ok: false,
          text: "",
          inputTokens: parsed.inputTokens,
          outputTokens: parsed.outputTokens,
          httpStatus: res.status,
          httpStatusText: safeStatusText(res.status, res.statusText),
          failureCategory: parsed.failureCategory,
          timeoutStage: "none",
          reason: parsed.reason,
          rawBody: "",
          retryAfterMs: null,
          compatRetryUsed,
          elapsedMs: Math.max(0, Math.round(opts.nowMs() - startMs)),
        };
      }

      // Single bounded compatibility retry if HTTP 400 rejects chat_template_kwargs/enable_thinking.
      if (
        opts.allowCompatRetry &&
        includeThinkingDisable &&
        !compatRetryUsed &&
        isUnsupportedThinkingParamError(res.status, rawBody) &&
        attemptDeadline - opts.nowMs() > NVIDIA_MIN_ATTEMPT_START_BUDGET_MS
      ) {
        compatRetryUsed = true;
        includeThinkingDisable = false;
        continue;
      }

      const status = res.status;
      const statusText = safeStatusText(status, res.statusText);
      const retryAfterMs =
        status === 429 ? parseRetryAfterMs(res.headers.get("retry-after"), opts.wallNowMs()) : null;
      let category: NvidiaFailureCategory;
      if (status === 401) {
        category = "auth_failed";
      } else if (status === 403) {
        category = isModelSpecificForbidden(status, rawBody)
          ? "forbidden_model"
          : "forbidden_account";
      } else if (status === 404) {
        category = isConfirmedNvidiaModelNotFound(status, rawBody)
          ? "model_unavailable"
          : "bad_request";
      } else if (status === 408 || status === 504) {
        category = "upstream_timeout";
      } else if (status === 429) {
        category = "rate_limited";
      } else if (status >= 500) {
        category = "server_error";
      } else {
        category = "bad_request";
      }

      return {
        ok: false,
        text: "",
        inputTokens: 0,
        outputTokens: 0,
        httpStatus: status,
        httpStatusText: statusText,
        failureCategory: category,
        timeoutStage: "none",
        reason: humanHttpReason(category, status),
        rawBody,
        retryAfterMs,
        compatRetryUsed,
        elapsedMs: Math.max(0, Math.round(opts.nowMs() - startMs)),
      };
    } catch (err) {
      if (opts.parentSignal?.aborted) {
        const cat = parentCancelCategory(opts.parentSignal);
        return {
          ok: false,
          text: "",
          inputTokens: 0,
          outputTokens: 0,
          httpStatus: null,
          httpStatusText: null,
          failureCategory: cat,
          timeoutStage: cat === "user_cancelled" ? "user_cancel" : "parent_cancel",
          reason: humanHttpReason(cat, null),
          rawBody: "",
          retryAfterMs: null,
          compatRetryUsed,
          elapsedMs: Math.max(0, Math.round(opts.nowMs() - startMs)),
        };
      }
      if (timedOut || isAbortLike(err)) {
        const cat: NvidiaFailureCategory =
          opts.deadlineKind === "total"
            ? "total_deadline_exceeded"
            : bodyPhase
              ? "body_timeout"
              : opts.isFallback
                ? "fallback_timeout"
                : "primary_timeout";
        const stage: NvidiaTimeoutStage =
          opts.deadlineKind === "total"
            ? "total_budget"
            : bodyPhase
              ? "response_body"
              : opts.isFallback
                ? "fallback_attempt"
                : "primary_attempt";
        return {
          ok: false,
          text: "",
          inputTokens: 0,
          outputTokens: 0,
          httpStatus: null,
          httpStatusText: null,
          failureCategory: cat,
          timeoutStage: stage,
          reason: humanHttpReason(cat, null),
          rawBody: "",
          retryAfterMs: null,
          compatRetryUsed,
          elapsedMs: Math.max(0, Math.round(opts.nowMs() - startMs)),
        };
      }
      return {
        ok: false,
        text: "",
        inputTokens: 0,
        outputTokens: 0,
        httpStatus: null,
        httpStatusText: null,
        failureCategory: "network_error",
        timeoutStage: "none",
        reason: humanHttpReason("network_error", null),
        rawBody: "",
        retryAfterMs: null,
        compatRetryUsed,
        elapsedMs: Math.max(0, Math.round(opts.nowMs() - startMs)),
      };
    } finally {
      clearTimeout(timer);
      opts.parentSignal?.removeEventListener("abort", onParentAbort);
    }
  }
}

/**
 * Builds a compact, bounded NVIDIA-specific system prompt preserving role,
 * language (including Cyrillic & Romanized Mongolian), constraints, essential
 * Mind evidence, and compact sibling status without bloated telemetry dumps.
 */
export function buildCompactNvidiaSystem(opts: {
  personaPrompt: string;
  lang: "en" | "mn" | "ko";
  siblingStatusSummary?: string;
  mindContext?: string;
  roundReplies?: { label: string; text: string }[];
  debateRoleDirective?: string;
  synthesisDirective?: string;
}): string {
  const parts: string[] = [
    opts.personaPrompt.trim(),
    `Reply in ${opts.lang}. Branch is cloudflare-live. Interpret Romanized Mongolian ("Mongolish") accurately as Mongolian and respond naturally in Cyrillic Mongolian or English matching the user. Never invent citations or claim to have edited files.`,
  ];
  if (opts.siblingStatusSummary?.trim()) {
    parts.push(`Sibling status: ${opts.siblingStatusSummary.trim().slice(0, 320)}`);
  }
  if (opts.mindContext?.trim()) {
    parts.push(`Relevant Mind context (evidence only):\n${opts.mindContext.trim().slice(0, 3600)}`);
  }
  if (opts.roundReplies?.length) {
    const compactReplies = opts.roundReplies
      .slice(-4)
      .map((r) => `[${r.label.slice(0, 32)}]: ${r.text.trim().slice(0, 800)}`)
      .join("\n");
    parts.push(`Earlier replies this round:\n${compactReplies}`);
  }
  if (opts.debateRoleDirective?.trim()) {
    parts.push(opts.debateRoleDirective.trim());
  }
  if (opts.synthesisDirective?.trim()) {
    parts.push(opts.synthesisDirective.trim());
  }
  return parts.join("\n\n");
}

/**
 * Builds compact NVIDIA messages keeping recent relevant history bounded
 * while NEVER silently truncating the current user request.
 */
export function buildCompactNvidiaMessages(opts: {
  system: string;
  priorTranscript: { role: "user" | "assistant"; content: string }[];
  currentPrompt: string;
}): NvidiaChatMessage[] {
  const MAX_HISTORY_TURNS = 6;
  const MAX_TURN_CHARS = 1200;
  const MAX_TOTAL_HISTORY_CHARS = 4800;

  const recent = opts.priorTranscript
    .filter((m) => typeof m.content === "string" && m.content.trim().length > 0)
    .slice(-MAX_HISTORY_TURNS);

  const boundedHistory: NvidiaChatMessage[] = [];
  let usedChars = 0;
  for (let i = recent.length - 1; i >= 0; i -= 1) {
    const m = recent[i]!;
    const content = m.content.trim().slice(0, MAX_TURN_CHARS);
    if (usedChars + content.length > MAX_TOTAL_HISTORY_CHARS) break;
    usedChars += content.length;
    boundedHistory.unshift({
      role: m.role === "assistant" ? "assistant" : "user",
      content,
    });
  }

  return [
    { role: "system", content: opts.system },
    ...boundedHistory,
    { role: "user", content: opts.currentPrompt },
  ];
}

export type NvidiaExecutionResult =
  | {
      ok: true;
      model: string;
      text: string;
      inputTokens: number;
      outputTokens: number;
      fellBackFrom: string | null;
      remappedFrom: string | null;
      compatRetryUsed: boolean;
      telemetry: NvidiaAttemptTelemetry[];
      totalElapsedMs: number;
    }
  | {
      ok: false;
      model: string;
      error: string;
      failureCategory: NvidiaFailureCategory;
      timeoutStage: NvidiaTimeoutStage;
      httpStatus: number | null;
      remappedFrom: string | null;
      telemetry: NvidiaAttemptTelemetry[];
      totalElapsedMs: number;
    };

/**
 * Executes an NVIDIA Council turn against the official endpoint using the
 * canonical 2-model policy, 22s/15s/40s monotonic budget, thinking disablement,
 * bounded compatibility retry, reasoning-only recovery, 30-minute opaque
 * negative cache, and structured telemetry.
 */
export async function executeNvidiaCouncilTurn(opts: {
  userId: string;
  keyId: string;
  keyVersion?: string | null;
  apiKey: string;
  requestedModel?: string | null;
  system: string;
  priorTranscript: { role: "user" | "assistant"; content: string }[];
  currentPrompt: string;
  maxTokens?: number;
  parentSignal?: AbortSignal;
  outerBudgetMs?: number;
  fetchImpl?: typeof fetch;
  nowMs?: () => number;
  wallNowMs?: () => number;
}): Promise<NvidiaExecutionResult> {
  const fetchImpl = opts.fetchImpl ?? fetch;
  const nowMs = opts.nowMs ?? defaultMonotonicNow;
  const wallNowMs = opts.wallNowMs ?? Date.now;
  const startMs = nowMs();
  const totalBudgetMs = Math.min(
    NVIDIA_TOTAL_BUDGET_MS,
    opts.outerBudgetMs ?? NVIDIA_TOTAL_BUDGET_MS,
  );
  const totalDeadline = startMs + totalBudgetMs;
  const maxTokens = opts.maxTokens ?? NVIDIA_COUNCIL_MAX_TOKENS;

  const normalized = normalizeNvidiaCouncilModel(opts.requestedModel);
  const cacheScope: NvidiaCacheScope = {
    userId: opts.userId,
    keyId: opts.keyId,
    keyVersion: opts.keyVersion ?? null,
  };
  const candidates = buildNvidiaCouncilCandidates(cacheScope, wallNowMs());
  const messages = buildCompactNvidiaMessages({
    system: opts.system,
    priorTranscript: opts.priorTranscript,
    currentPrompt: opts.currentPrompt,
  });

  const telemetry: NvidiaAttemptTelemetry[] = [];
  const triedSummary: string[] = [];
  let lastOutcome: SingleHttpOutcome | null = null;
  let rateLimitRetried = false;

  for (let i = 0; i < candidates.length; i += 1) {
    const model = candidates[i]!;
    const isFallback = i > 0 || model === NVIDIA_FALLBACK_MODEL;

    if (opts.parentSignal?.aborted) {
      const cat = parentCancelCategory(opts.parentSignal);
      const entry: NvidiaAttemptTelemetry = {
        provider: "nvidia",
        effectiveModel: model,
        attemptNumber: i + 1,
        httpStatus: null,
        failureCategory: cat,
        elapsedMs: Math.max(0, Math.round(nowMs() - startMs)),
        timeoutStage: cat === "user_cancelled" ? "user_cancel" : "parent_cancel",
        fallbackUsed: i > 0,
        compatRetryUsed: false,
        finalContentReceived: false,
      };
      telemetry.push(entry);
      recordNvidiaTelemetry(opts.userId, entry);
      return {
        ok: false,
        model,
        error: humanHttpReason(cat, null),
        failureCategory: cat,
        timeoutStage: entry.timeoutStage,
        httpStatus: null,
        remappedFrom: normalized.remappedFrom,
        telemetry,
        totalElapsedMs: Math.max(0, Math.round(nowMs() - startMs)),
      };
    }

    const remainingTotal = totalDeadline - nowMs();
    if (remainingTotal <= NVIDIA_MIN_ATTEMPT_START_BUDGET_MS) {
      const reason = humanHttpReason("total_deadline_exceeded", null);
      return {
        ok: false,
        model,
        error:
          triedSummary.length > 0
            ? `${reason} [tried: ${triedSummary.join(", ")}]`
            : reason,
        failureCategory: "total_deadline_exceeded",
        timeoutStage: "total_budget",
        httpStatus: lastOutcome?.httpStatus ?? null,
        remappedFrom: normalized.remappedFrom,
        telemetry,
        totalElapsedMs: Math.max(0, Math.round(nowMs() - startMs)),
      };
    }

    const configuredAttemptMs = isFallback
      ? NVIDIA_FALLBACK_ATTEMPT_TIMEOUT_MS
      : NVIDIA_PRIMARY_ATTEMPT_TIMEOUT_MS;
    const attemptTimeoutMs = computeNvidiaAttemptTimeoutMs(configuredAttemptMs, remainingTotal);
    const deadlineKind: "primary" | "fallback" | "total" =
      remainingTotal < configuredAttemptMs ? "total" : isFallback ? "fallback" : "primary";

    const outcome = await performSingleNvidiaRequest({
      apiKey: opts.apiKey,
      model,
      messages,
      maxTokens,
      attemptTimeoutMs,
      isFallback,
      ...(opts.parentSignal ? { parentSignal: opts.parentSignal } : {}),
      fetchImpl,
      nowMs,
      wallNowMs,
      allowCompatRetry: true,
      allowReasoningRecovery: true,
      deadlineKind,
    });
    lastOutcome = outcome;

    const entry: NvidiaAttemptTelemetry = {
      provider: "nvidia",
      effectiveModel: model,
      attemptNumber: i + 1,
      httpStatus: outcome.httpStatus,
      failureCategory: outcome.failureCategory,
      elapsedMs: outcome.elapsedMs,
      timeoutStage: outcome.timeoutStage,
      fallbackUsed: i > 0,
      compatRetryUsed: outcome.compatRetryUsed,
      finalContentReceived: outcome.ok,
    };
    telemetry.push(entry);
    recordNvidiaTelemetry(opts.userId, entry);

    if (outcome.ok) {
      return {
        ok: true,
        model,
        text: outcome.text,
        inputTokens: outcome.inputTokens,
        outputTokens: outcome.outputTokens,
        fellBackFrom: i > 0 ? candidates[0]! : null,
        remappedFrom: normalized.remappedFrom,
        compatRetryUsed: outcome.compatRetryUsed,
        telemetry,
        totalElapsedMs: Math.max(0, Math.round(nowMs() - startMs)),
      };
    }

    const tag =
      outcome.httpStatus !== null
        ? outcome.failureCategory === "empty_content" || outcome.failureCategory === "reasoning_only"
          ? outcome.failureCategory
          : String(outcome.httpStatus)
        : outcome.failureCategory;
    triedSummary.push(`${model}(${tag})`);

    // Confirmed model-specific 404 → negative cache for 30 minutes for this key.
    if (outcome.httpStatus === 404 && outcome.failureCategory === "model_unavailable") {
      markNvidiaModelUnavailable(cacheScope, model, wallNowMs());
    }

    // Immediate non-retryable stops.
    if (
      outcome.failureCategory === "user_cancelled" ||
      outcome.failureCategory === "parent_cancelled" ||
      outcome.failureCategory === "auth_failed" ||
      outcome.failureCategory === "forbidden_account" ||
      outcome.failureCategory === "bad_request" ||
      outcome.failureCategory === "redirect_rejected"
    ) {
      return {
        ok: false,
        model,
        error: `${outcome.reason} [tried: ${triedSummary.join(", ")}]`,
        failureCategory: outcome.failureCategory,
        timeoutStage: outcome.timeoutStage,
        httpStatus: outcome.httpStatus,
        remappedFrom: normalized.remappedFrom,
        telemetry,
        totalElapsedMs: Math.max(0, Math.round(nowMs() - startMs)),
      };
    }

    // Rate limit (429): respect Retry-After once if it fits safely in remaining budget; no retry storms.
    if (outcome.failureCategory === "rate_limited") {
      const waitMs = outcome.retryAfterMs;
      const budgetAfterWait = totalDeadline - nowMs() - (waitMs ?? 0);
      if (!rateLimitRetried && waitMs !== null && waitMs >= 0 && waitMs <= 10_000 && budgetAfterWait >= 3_000) {
        rateLimitRetried = true;
        const okToContinue = await sleepWithAbort(waitMs, opts.parentSignal);
        if (!okToContinue) {
          const cat = parentCancelCategory(opts.parentSignal);
          return {
            ok: false,
            model,
            error: humanHttpReason(cat, null),
            failureCategory: cat,
            timeoutStage: cat === "user_cancelled" ? "user_cancel" : "parent_cancel",
            httpStatus: 429,
            remappedFrom: normalized.remappedFrom,
            telemetry,
            totalElapsedMs: Math.max(0, Math.round(nowMs() - startMs)),
          };
        }
        i -= 1; // retry same model once after Retry-After
        continue;
      }
      return {
        ok: false,
        model,
        error: `HTTP 429 ${outcome.reason} [tried: ${triedSummary.join(", ")}]`,
        failureCategory: "rate_limited",
        timeoutStage: "none",
        httpStatus: 429,
        remappedFrom: normalized.remappedFrom,
        telemetry,
        totalElapsedMs: Math.max(0, Math.round(nowMs() - startMs)),
      };
    }

    // Eligible fallback categories: model_unavailable (404), forbidden_model (403),
    // server_error (5xx), upstream_timeout (408/504), network_error, timeouts,
    // empty_content, reasoning_only, malformed_json.
    const hasNext = i < candidates.length - 1;
    if (!hasNext) break;
  }

  const finalCat = lastOutcome?.failureCategory ?? "network_error";
  const finalReason = lastOutcome?.reason ?? humanHttpReason(finalCat, null);
  return {
    ok: false,
    model: candidates[candidates.length - 1] ?? NVIDIA_PRIMARY_MODEL,
    error:
      triedSummary.length > 0
        ? `${finalReason} [tried: ${triedSummary.join(", ")}]`
        : finalReason,
    failureCategory: finalCat,
    timeoutStage: lastOutcome?.timeoutStage ?? "none",
    httpStatus: lastOutcome?.httpStatus ?? null,
    remappedFrom: normalized.remappedFrom,
    telemetry,
    totalElapsedMs: Math.max(0, Math.round(nowMs() - startMs)),
  };
}

/**
 * Founder-only minimal connection diagnostic for the saved NVIDIA BYOK credential.
 * - Uses the exact same official endpoint, normalization, request builder, and parser.
 * - Sends exactly one minimal user message ("hello") with thinking disabled on primary.
 * - Never switches to fallback model.
 * - Permits only the single bounded HTTP 400 compatibility retry.
 * - Never writes chat messages, tasks, bridge events, or mining state.
 */
export async function testNvidiaConnection(opts: {
  userId: string;
  keyId: string | null;
  keyVersion?: string | null;
  apiKey: string | null;
  storedModel?: string | null;
  parentSignal?: AbortSignal;
  fetchImpl?: typeof fetch;
  nowMs?: () => number;
  wallNowMs?: () => number;
}): Promise<NvidiaDiagnosticResult> {
  const normalized = normalizeNvidiaCouncilModel(opts.storedModel);
  const effectiveModel = NVIDIA_PRIMARY_MODEL;

  if (!opts.apiKey || !opts.apiKey.trim()) {
    return {
      ok: false,
      provider: "nvidia",
      model: effectiveModel,
      remappedFrom: normalized.remappedFrom,
      httpStatus: null,
      httpStatusText: null,
      latencyMs: 0,
      finalContentReceived: false,
      compatRetryUsed: false,
      failureCategory: "missing_key",
      timeoutStage: "none",
      reason: NVIDIA_DIAGNOSTIC_MISSING_KEY_MESSAGE,
      missingKey: true,
    };
  }

  const nowMs = opts.nowMs ?? defaultMonotonicNow;
  const wallNowMs = opts.wallNowMs ?? Date.now;
  const fetchImpl = opts.fetchImpl ?? fetch;

  const outcome = await performSingleNvidiaRequest({
    apiKey: opts.apiKey.trim(),
    model: effectiveModel,
    messages: [
      { role: "system", content: "Reply briefly." },
      { role: "user", content: "hello" },
    ],
    maxTokens: NVIDIA_DIAGNOSTIC_MAX_TOKENS,
    attemptTimeoutMs: NVIDIA_PRIMARY_ATTEMPT_TIMEOUT_MS,
    isFallback: false,
    ...(opts.parentSignal ? { parentSignal: opts.parentSignal } : {}),
    fetchImpl,
    nowMs,
    wallNowMs,
    allowCompatRetry: true,
    allowReasoningRecovery: false,
    deadlineKind: "primary",
  });

  if (opts.keyId) {
    recordNvidiaTelemetry(opts.userId, {
      provider: "nvidia",
      effectiveModel,
      attemptNumber: 1,
      httpStatus: outcome.httpStatus,
      failureCategory: outcome.failureCategory,
      elapsedMs: outcome.elapsedMs,
      timeoutStage: outcome.timeoutStage,
      fallbackUsed: false,
      compatRetryUsed: outcome.compatRetryUsed,
      finalContentReceived: outcome.ok,
    });
    if (outcome.httpStatus === 404 && outcome.failureCategory === "model_unavailable") {
      markNvidiaModelUnavailable(
        { userId: opts.userId, keyId: opts.keyId, keyVersion: opts.keyVersion ?? null },
        effectiveModel,
        wallNowMs(),
      );
    }
  }

  return {
    ok: outcome.ok,
    provider: "nvidia",
    model: effectiveModel,
    remappedFrom: normalized.remappedFrom,
    httpStatus: outcome.httpStatus,
    httpStatusText: outcome.httpStatusText,
    latencyMs: outcome.elapsedMs,
    finalContentReceived: outcome.ok,
    compatRetryUsed: outcome.compatRetryUsed,
    failureCategory: outcome.failureCategory,
    timeoutStage: outcome.timeoutStage,
    reason: outcome.reason,
  };
}
