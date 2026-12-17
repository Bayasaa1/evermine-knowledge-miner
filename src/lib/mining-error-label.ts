import { miningLeaseState, type MiningJob } from "./mining-jobs";
/** Short code for the newest mining error, shown on the Live mining screen. */
export type MiningErrorCode =
  | "401"
  | "403"
  | "504"
  | "empty"
  | "429"
  | "503"
  | "404"
  | "timeout"
  | "no key"
  | "no active worker"
  | "error";

export function miningErrorCode(message: string): MiningErrorCode {
  const m = message.toLowerCase();
  if (/401|invalid api key|api_key_invalid|rejected this key|key was rejected/.test(m))
    return "401";
  if (/403|permission denied|denied access|blocked key/.test(m)) return "403";
  if (
    /404|model[_ ]unavailable|changed its free gemini models|model.*(not found|retired|no longer available)/.test(
      m,
    )
  )
    return "404";
  if (/504/.test(m)) return "504";
  if (/empty|no content|no text/.test(m)) return "empty";
  if (/timed? ?out|timeout/.test(m)) return "timeout";
  if (/429|quota|too many requests|rate.?limit|resource_exhausted/.test(m)) return "429";
  if (/503|overloaded|high demand|unavailable|busy/.test(m)) return "503";
  if (/gemini key|api manager|no working ai key/.test(m)) return "no key";
  return "error";
}

/** Newest error among the given jobs, or "no active worker" when live jobs sit untouched past the lease. */
export function latestMiningError(
  jobs: { status: string; lastError: string | null; updatedAt: string }[],
  staleMs: number,
  now = Date.now(),
): { code: MiningErrorCode; message: string; at: string } | null {
  const withError = jobs
    .filter((j) => j.lastError)
    .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt))[0];
  const live = jobs.filter((j) => j.status === "queued" || j.status === "running");
  const newest = live.reduce((t, j) => Math.max(t, Date.parse(j.updatedAt) || 0), 0);
  if (live.length && now - newest > staleMs) {
    return {
      code: "no active worker",
      message: "No worker has touched the queue recently.",
      at: new Date(newest).toISOString(),
    };
  }
  if (!withError?.lastError) return null;
  return {
    code: miningErrorCode(withError.lastError),
    message: withError.lastError,
    at: withError.updatedAt,
  };
}

const descriptions: Record<MiningErrorCode, [string, string, string]> = {
  "404": [
    "No compatible Gemini model is available. Check model access.",
    "Тохирох Gemini загвар олдсонгүй. Хандах эрхээ шалгана уу.",
    "사용 가능한 Gemini 모델이 없습니다. 모델 접근 권한을 확인하세요.",
  ],
  "429": [
    "Usage limit reached. Wait before retrying.",
    "Хэрэглээний хязгаарт хүрлээ. Түр хүлээгээд дахин оролдоно уу.",
    "사용량 한도에 도달했습니다. 잠시 후 다시 시도하세요.",
  ],
  "401": [
    "The API key was rejected. Check or replace it.",
    "API түлхүүр хүчингүй байна. Шалгах эсвэл солино уу.",
    "API 키가 유효하지 않습니다. 확인하거나 교체하세요.",
  ],
  "403": [
    "Access denied. Check key permissions.",
    "Хандах эрхгүй байна. Түлхүүрийн эрхийг шалгана уу.",
    "접근이 거부되었습니다. 키 권한을 확인하세요.",
  ],
  "503": [
    "The AI service is busy. Try again later.",
    "AI үйлчилгээ ачаалалтай байна. Дараа дахин оролдоно уу.",
    "AI 서비스가 혼잡합니다. 잠시 후 다시 시도하세요.",
  ],
  "504": [
    "The server took too long to respond.",
    "Серверийн хариу хүлээх хугацаа дууслаа.",
    "서버 응답 시간이 초과되었습니다.",
  ],
  timeout: ["The request timed out.", "Хүсэлтийн хугацаа дууслаа.", "요청 시간이 초과되었습니다."],
  empty: [
    "The AI returned an empty response.",
    "AI хоосон хариу өглөө.",
    "AI가 빈 응답을 반환했습니다.",
  ],
  "no key": [
    "Select a working mining key.",
    "Олборлолтын түлхүүрээ сонгоно уу.",
    "채굴에 사용할 키를 선택하세요.",
  ],
  "no active worker": [
    "Mining has stalled. Retry the job.",
    "Олборлолт саатлаа. Дахин оролдоно уу.",
    "채굴이 멈췄습니다. 다시 시도하세요.",
  ],
  error: [
    "Mining failed. Try again.",
    "Олборлолт амжилтгүй боллоо. Дахин оролдоно уу.",
    "채굴에 실패했습니다. 다시 시도하세요.",
  ],
};
export function miningErrorLabel(code: MiningErrorCode, lang: string) {
  return descriptions[code][lang === "mn" ? 1 : lang === "ko" ? 2 : 0];
}
export function groupMiningFailures(jobs: MiningJob[], lang: string, now = Date.now()) {
  const groups = new Map<
    string,
    { code: MiningErrorCode; error: string; titles: string[]; count: number }
  >();
  for (const job of [...jobs].sort((a, b) => b.updatedAt.localeCompare(a.updatedAt))) {
    const stale = miningLeaseState(job.status, job.updatedAt, now) === "stale";
    if (!stale && !["error", "abandoned", "paused_quota"].includes(job.status)) continue;
    const code = job.lastError
      ? miningErrorCode(job.lastError)
      : stale
        ? "no active worker"
        : job.status === "paused_quota"
          ? "429"
          : "error";
    const group = groups.get(code) ?? {
      code,
      error: miningErrorLabel(code, lang),
      titles: [] as string[],
      count: 0,
    };
    group.titles.push(job.sourceLabel || job.assessment.sourceTitle || job.sourceUrl || job.id);
    group.count++;
    groups.set(code, group);
  }
  return [...groups.values()];
}
