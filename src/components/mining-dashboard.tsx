import { useEffect, useMemo, useState } from "react";
import { snapshot, pace } from "@/lib/mining-insights";
import type { MiningJob } from "@/lib/mining-jobs";
import { pickCopy, type Lang } from "@/lib/i18n";

const copy = {
  en: {
    queue: "Current queue",
    parts: "parts left",
    active: "Running",
    ready: "Queued",
    paused: "Paused",
    cooling: "Retry delay",
    failed: "Failed",
    stale: "Stalled",
    speed: "Parts / min",
    eta: "Est. minutes left",
    delay: "Earliest retry",
    tip: "Estimates use up to five minutes of observed progress. Paused and closed jobs are excluded.",
    notice: "No update for over 6 minutes. Check connectivity and the worker before retrying.",
    min: "min",
    waiting: "Waiting for progress",
  },
  mn: {
    queue: "Одоогийн дараалал",
    parts: "хэсэг үлдсэн",
    active: "Ажиллаж буй",
    ready: "Дараалалд",
    paused: "Түр зогссон",
    cooling: "Дахин оролдохыг хүлээж буй",
    failed: "Алдаатай",
    stale: "Гацсан",
    speed: "Хэсэг / минут",
    eta: "Үлдсэн минутын тооцоо",
    delay: "Дахин оролдох хамгийн ойрын цаг",
    tip: "Сүүлийн 5 хүртэлх минутын ахицаар тооцно. Хэрэглэгчийн түр зогсоосон болон хаасан ажлыг хассан.",
    notice:
      "6 минутаас удаан шинэчлэгдээгүй. Дахин оролдохын өмнө сүлжээ болон серверийн ажиллагчийг шалгана уу.",
    min: "мин",
    waiting: "Ахиц хүлээж байна",
  },
  ko: {
    queue: "현재 대기열",
    parts: "남은 구간",
    active: "진행 중",
    ready: "대기",
    paused: "일시 중지",
    cooling: "재시도 대기",
    failed: "실패",
    stale: "지연",
    speed: "구간 / 분",
    eta: "남은 시간(분)",
    delay: "다음 재시도",
    tip: "최근 최대 5분의 진행률 기준입니다. 일시 중지 및 종료된 작업은 제외됩니다.",
    notice: "6분 이상 업데이트가 없습니다. 재시도 전에 연결 및 워커를 확인하세요.",
    min: "분",
    waiting: "진행 대기 중",
  },
};
export function MiningDashboard({ jobs, at, lang }: { jobs: MiningJob[]; at: number; lang: Lang }) {
  const s = useMemo(() => snapshot(jobs, at), [jobs, at]);
  const [samples, setSamples] = useState<(typeof s)[]>([]);
  useEffect(() => {
    setSamples((history) =>
      [...history.filter((item) => item.now < s.now && s.now - item.now <= 300000), s].slice(-80),
    );
  }, [s]);
  const estimate = samples[0] ? pace(samples[0], s) : null;
  const t = pickCopy(copy, lang);
  const pct =
    s.processed + s.remaining ? Math.floor((100 * s.processed) / (s.processed + s.remaining)) : 0;
  if (!s.pending.size && !s.failed && !s.paused) return null;
  return (
    <section
      aria-label={t.queue}
      className="min-w-0 space-y-3 rounded-2xl border border-border bg-card p-4 text-xs shadow-sm"
    >
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <h3 className="text-sm font-semibold">{t.queue}</h3>
        <span className="tabular-nums text-muted-foreground">
          {s.remaining} {t.parts} · {pct}%
        </span>
      </div>
      <div className="h-1.5 overflow-hidden rounded-full bg-muted">
        <div className="h-full rounded-full bg-primary" style={{ width: pct + "%" }} />
      </div>
      <dl className="grid grid-cols-3 gap-2 lg:grid-cols-6">
        {(["active", "ready", "cooling", "paused", "stale", "failed"] as const).map((key) => (
          <div key={key} className="min-w-0 rounded-lg bg-muted/50 px-2 py-2">
            <dt className="break-words text-muted-foreground">{t[key]}</dt>
            <dd
              className={
                "mt-1 text-lg font-semibold tabular-nums " +
                (s[key] && (key === "stale" || key === "failed")
                  ? "text-amber-700 dark:text-amber-300"
                  : "")
              }
            >
              {s[key]}
            </dd>
          </div>
        ))}
      </dl>
      {s.pending.size > 0 && (
        <div className="space-y-1.5">
          <div className="flex flex-wrap gap-x-5 gap-y-2 font-medium">
            {estimate ? (
              <>
                <span>
                  {t.speed} · {estimate.rate}
                </span>
                <span>
                  {t.eta} · ≈{estimate.minutes}
                </span>
              </>
            ) : (
              t.waiting
            )}
          </div>
          <p className="text-muted-foreground">{t.tip}</p>
          {s.retryAt !== null && (
            <p>
              {t.delay} ·{" "}
              {new Date(s.retryAt).toLocaleString(undefined, {
                hour: "2-digit",
                minute: "2-digit",
                month: "short",
                day: "numeric",
              })}
            </p>
          )}
        </div>
      )}
      {s.stale > 0 && (
        <details className="rounded-lg border border-amber-500/30 bg-amber-500/5 p-2.5">
          <summary className="cursor-pointer font-medium">
            {t.stale} · {s.stale}
          </summary>
          <p className="my-2 text-muted-foreground">{t.notice}</p>
          <ul className="max-h-44 divide-y divide-border overflow-y-auto overscroll-contain">
            {s.stalled.map((j) => (
              <li key={j.id} className="flex min-w-0 items-center gap-2 py-2">
                <span className="min-w-0 flex-1 truncate">{j.sourceLabel || j.sourceUrl}</span>
                <span className="tabular-nums">
                  {j.nextIndex}/{j.totalChunks} ·{" "}
                  {Math.floor((at - Date.parse(j.updatedAt)) / 60000)} {t.min}
                </span>
              </li>
            ))}
          </ul>
        </details>
      )}
    </section>
  );
}
