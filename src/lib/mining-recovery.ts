import {
  failureRetryAfter,
  isQuotaMessage,
  isModelUnavailableMessage,
  miningFailure,
} from "./mining-jobs";
import { httpStatusOf, isServerBusyStatus } from "./retry";

export function miningRecovery(err: unknown, attempts: number, now = new Date()) {
  const detail = err as { code?: string; httpStatus?: number; retryAfterSec?: number } | null;
  const message = err instanceof Error ? err.message : String(err);
  const http = detail?.httpStatus ?? httpStatusOf(err);
  const unavailable = detail?.code === "model_unavailable" || isModelUnavailableMessage(message);
  const missingFreeKey = detail?.code === "no_credential";
  const stopped = !missingFreeKey && (http === 403 || http === 422);
  const quota =
    !stopped &&
    !unavailable &&
    (http === 429 ||
      isServerBusyStatus(http) ||
      missingFreeKey ||
      detail?.code === "quota" ||
      detail?.code === "rate_minute" ||
      isQuotaMessage(message));
  const failure = miningFailure(attempts, quota);
  const status = stopped ? ("stopped" as const) : failure.status;
  const fallback = failureRetryAfter(failure.attempts, quota, unavailable, now);
  const delay = detail?.retryAfterSec ?? 0;
  const suggested = quota && Number.isFinite(delay) ? Math.min(86400, Math.max(0, delay)) : 0;
  const retry_after =
    stopped || status === "abandoned"
      ? null
      : new Date(Math.max(Date.parse(fallback), now.getTime() + suggested * 1000, missingFreeKey ? now.getTime() + 300_000 : 0)).toISOString();
  const invalidClip =
    http === 400 && !quota && !unavailable && /invalid[ _]argument/i.test(message);
  return { status, attempts: failure.attempts, retry_after, invalidClip };
}
