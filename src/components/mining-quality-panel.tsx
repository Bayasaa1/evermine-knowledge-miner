import { useState } from "react";
import { useServerFn } from "@tanstack/react-start";
import { useMutation } from "@tanstack/react-query";
import { getMiningQuality } from "@/lib/mining-jobs.functions";
import { formatDuration, type MiningJob } from "@/lib/mining-jobs";
import { pickCopy, type Lang } from "@/lib/i18n";
import type { inspectQuality } from "@/lib/mining-quality";

const copy = {
  en: {
    label: "Check quality",
    title: "Text coverage",
    refresh: "Refresh",
    loading: "Checking…",
    error: "Checkpoints unavailable. Try again later.",
    missing: "Missing",
    skipped: "Skipped",
    empty: "No text",
    repeat: "Matches",
    notes: "Repeated knowledge entries",
    pending: "Pending",
    hint: "Distinct parts with text ÷ processed parts. Check the source for accuracy.",
    ok: "No gaps or repeated parts detected.",
    stale: "Progress changed. Refresh this report.",
  },
  mn: {
    label: "Чанар шалгах",
    title: "Текстийн хамралт",
    refresh: "Шинэчлэх",
    loading: "Шалгаж байна…",
    error: "Хадгалсан хэсгүүдийг уншиж чадсангүй. Дараа дахин оролдоно уу.",
    missing: "Дутуу",
    skipped: "Алгассан",
    empty: "Текстгүй",
    repeat: "Давхардсан",
    notes: "Давтагдсан мэдлэгийн бичлэг",
    pending: "Хүлээгдэж буй",
    hint: "Тексттэй, давхардаагүй хэсгийн тоог боловсруулсан хэсгийн тоонд хуваасан хувь. Үнэн зөвийг эх сурвалжаас нягтална уу.",
    ok: "Дутуу болон давхардсан хэсэг илрээгүй.",
    stale: "Ажлын ахиц өөрчлөгдсөн. Тайланг шинэчилнэ үү.",
  },
  ko: {
    label: "품질 확인",
    title: "텍스트 포함률",
    refresh: "새로고침",
    loading: "확인 중…",
    error: "저장된 구간을 읽을 수 없습니다. 다시 시도하세요.",
    missing: "누락",
    skipped: "건너뜀",
    empty: "텍스트 없음",
    repeat: "중복",
    notes: "반복된 지식 항목",
    pending: "대기 중",
    hint: "처리된 구간 중 중복 없이 텍스트가 있는 비율입니다. 정확성은 원본에서 확인하세요.",
    ok: "누락 또는 중복 구간이 없습니다.",
    stale: "진행 상태가 변경되었습니다. 새로고침하세요.",
  },
};
type Props = { job: Pick<MiningJob, "id" | "chunks" | "updatedAt">; lang: Lang };
export function MiningQualityPanel({ job, lang }: Props) {
  const fetchReport = useServerFn(getMiningQuality);
  const request = useMutation({
    mutationFn: () => fetchReport({ data: { jobId: job.id } }),
    retry: false,
  });
  const [open, setOpen] = useState(false);
  const t = pickCopy(copy, lang);
  return (
    <div className="mt-1 min-w-0 text-xs">
      <button
        type="button"
        aria-expanded={open}
        className="inline-flex min-h-9 items-center gap-2 rounded-lg px-2 font-medium text-primary hover:bg-muted"
        onClick={() => {
          if (
            !open &&
            !request.isPending &&
            (!request.data || request.data.updatedAt !== job.updatedAt)
          )
            request.mutate();
          setOpen(!open);
        }}
      >
        {open ? "−" : "+"} {t.label}
      </button>
      {open && (
        <div
          aria-live="polite"
          className="min-w-0 space-y-2 rounded-xl border border-border bg-muted/30 p-3"
        >
          {request.isPending ? (
            t.loading
          ) : request.data?.score != null ? (
            <QualityReport job={job} report={request.data} lang={lang} />
          ) : (
            t.error
          )}
          {!request.isPending && (
            <button
              className="block min-h-9 rounded-md border border-border px-3 hover:bg-muted"
              type="button"
              onClick={() => request.mutate()}
            >
              {t.refresh}
            </button>
          )}
        </div>
      )}
    </div>
  );
}

export function QualityReport({
  job,
  report: r,
  lang,
}: Props & { report: ReturnType<typeof inspectQuality> & { updatedAt: string } }) {
  const t = pickCopy(copy, lang);
  return (
    <>
      <div className="flex flex-wrap items-baseline justify-between gap-2 font-medium">
        <span>{t.title}</span>
        <span className="tabular-nums">
          {r.distinct}/{r.checked} · <strong className="text-base">{r.score}%</strong>
        </span>
      </div>
      <div className="h-1.5 overflow-hidden rounded-full bg-muted">
        <div
          className="h-full bg-emerald-500"
          style={{ width: (100 * r.distinct) / r.checked + "%" }}
        />
      </div>
      <p className="leading-relaxed text-muted-foreground">{t.hint}</p>
      <p>
        {t.notes} · {r.repeatedNotes} · {t.pending} · {r.pending}
      </p>
      {r.updatedAt !== job.updatedAt && (
        <p className="text-amber-600 dark:text-amber-300">{t.stale}</p>
      )}
      {r.issues.length ? (
        <ul className="max-h-48 divide-y divide-border overflow-y-auto overscroll-contain">
          {r.issues.map((i) => {
            const chunk = job.chunks[i.part - 1];
            return (
              <li key={i.part} className="flex flex-wrap justify-between gap-1 py-2">
                <span className="tabular-nums">
                  #{i.part} {chunk && formatDuration(chunk.start)}
                </span>
                <span className="font-medium text-amber-700 dark:text-amber-300">
                  {t[i.reason]} {i.original && "#" + i.original}
                </span>
              </li>
            );
          })}
        </ul>
      ) : (
        <p>{t.ok}</p>
      )}
    </>
  );
}
