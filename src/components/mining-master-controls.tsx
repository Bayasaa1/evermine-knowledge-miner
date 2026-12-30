import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Loader2, RotateCcw, Trash2 } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { pickCopy, type Lang } from "@/lib/i18n";
import { miningGateReason } from "@/lib/mining-control";

const COPY = {
  en: {
    working: "Mining is running by itself", next: "The next video starts by itself within a minute", idle: "Nothing is waiting to be mined",
    paused: "Mining is switched off by an administrator", resting: (time: string) => `Every key is out of free quota — continues by itself at ${time}`,
    reading: (n: number) => `${n} being read right now`, waiting: (n: number) => `${n} waiting their turn`, cooling: (n: number) => `${n} keys resting`,
    clear: "Clear / Cancel Queued Backlog", confirm: "Cancel every waiting and paused mining job? Finished Minds are kept.",
    retryFailed: (n: number) => `Retry failed/stalled (${n})`,
  },
  mn: {
    working: "Майнинг өөрөө явж байна", next: "Дараагийн бичлэг нэг минутын дотор өөрөө эхэлнэ", idle: "Хүлээгдэж буй бичлэг алга",
    paused: "Майнингийг админ унтраасан байна", resting: (time: string) => `Бүх түлхүүрийн үнэгүй квот дууссан — ${time}-д өөрөө үргэлжилнэ`,
    reading: (n: number) => `${n} бичлэг яг одоо уншигдаж байна`, waiting: (n: number) => `${n} бичлэг ээлжээ хүлээж байна`, cooling: (n: number) => `${n} түлхүүр түр амарч байна`,
    clear: "Хүлээгдэж буй дарааллыг цуцлах", confirm: "Хүлээгдэж буй болон зогссон бүх ажлыг цуцлах уу? Дууссан Mind хадгалагдана.",
    retryFailed: (n: number) => `Алдаатай/гацсаныг дахин оролдох (${n})`,
  },
  ko: {
    working: "마이닝이 자동으로 진행 중입니다", next: "다음 영상이 1분 안에 자동으로 시작됩니다", idle: "대기 중인 영상이 없습니다",
    paused: "관리자가 마이닝을 꺼 두었습니다", resting: (time: string) => `모든 키의 무료 할당량이 소진되었습니다 — ${time}에 자동으로 재개됩니다`,
    reading: (n: number) => `지금 ${n}개 읽는 중`, waiting: (n: number) => `${n}개 대기 중`, cooling: (n: number) => `키 ${n}개 휴식 중`,
    clear: "대기 작업 취소", confirm: "대기 및 일시정지된 모든 작업을 취소할까요? 완료된 Mind는 유지됩니다.",
    retryFailed: (n: number) => `실패/멈춤 재시도 (${n})`,
  },
};

export function MiningMasterControls({
  lang = "en",
  userId,
  running,
  waiting,
  canCancel,
  retryableCount = 0,
  retrying = false,
  onRetryFailed,
}: {
  lang?: Lang;
  userId: string | null;
  running: number;
  waiting: number;
  canCancel: boolean;
  retryableCount?: number;
  retrying?: boolean;
  onRetryFailed?: () => void;
}) {
  const t = pickCopy(COPY, lang);
  const qc = useQueryClient();
  const control = useQuery({
    queryKey: ["mining-control"],
    queryFn: async () => (await supabase.rpc("get_mining_status")).data?.[0] ?? null,
    enabled: Boolean(userId),
  });
  const cooling = useQuery({
    queryKey: ["mining-key-cooldowns", userId],
    queryFn: async () => (await supabase.from("user_ai_keys").select("label,cooldown_until").gt("cooldown_until", new Date().toISOString())).data ?? [],
    enabled: Boolean(userId),
  });
  const gate = control.data ? miningGateReason(control.data) : null;
  const paused = gate === "paused";
  const resting = gate === "backoff" && control.data?.backoff_until ? new Date(control.data.backoff_until).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" }) : "";
  // One sentence that can never contradict the counts below it.
  const headline = paused ? t.paused : resting ? t.resting(resting) : running > 0 ? t.working : waiting > 0 ? t.next : t.idle;
  const halted = paused || Boolean(resting);
  const coolingCount = cooling.data?.length ?? 0;
  const details = [!halted && running > 0 ? t.reading(running) : "", waiting > 0 ? t.waiting(waiting) : "", coolingCount > 0 ? t.cooling(coolingCount) : ""].filter(Boolean);
  const cancel = useMutation({
    mutationFn: async () => { const { error } = await supabase.rpc("cancel_my_queued_mining"); if (error) throw error; },
    onSettled: () => void qc.invalidateQueries({ queryKey: ["mining-jobs"] }),
  });
  return (
    <div data-testid="mining-master" className="space-y-2 rounded-xl border border-border bg-card p-3 text-sm">
      <p data-testid="mining-headline" className={`min-w-0 font-semibold ${halted ? "text-destructive" : "text-primary"}`}>{headline}</p>
      {details.length ? <p data-testid="mining-counts" className="text-xs text-muted-foreground tabular-nums">{details.join(" · ")}</p> : null}
      <div className="flex flex-wrap items-center gap-2">
        {userId && canCancel && (
          <button type="button" disabled={cancel.isPending} onClick={() => { if (window.confirm(t.confirm)) cancel.mutate(); }}
            className="inline-flex items-center gap-1.5 rounded-lg border border-destructive/40 px-3 py-1.5 text-xs font-medium text-destructive hover:bg-destructive/5 disabled:opacity-50">
            {cancel.isPending ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Trash2 className="h-3.5 w-3.5" />} {t.clear}
          </button>
        )}
        {retryableCount > 0 && onRetryFailed ? (
          <button
            type="button"
            disabled={retrying}
            onClick={onRetryFailed}
            className="inline-flex items-center gap-1.5 rounded-lg border border-amber-500/40 bg-amber-500/10 px-3 py-1.5 text-xs font-medium text-amber-700 hover:bg-amber-500/20 disabled:opacity-50 dark:text-amber-300"
          >
            {retrying ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <RotateCcw className="h-3.5 w-3.5" />}
            {t.retryFailed(retryableCount)}
          </button>
        ) : null}
      </div>
    </div>
  );
}
