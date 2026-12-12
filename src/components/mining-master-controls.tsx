import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Loader2, Pause, Play, Trash2 } from "lucide-react";
import { useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { pickCopy, type Lang } from "@/lib/i18n";
import { miningGateReason } from "@/lib/mining-control";

const COPY = {
  en: { status: "Mining", paused: "Paused", active: "Active", backoff: "Backing off until", pauseAll: "Pause All", resumeAll: "Resume All", clear: "Clear / Cancel Queued Backlog", confirm: "Cancel every waiting and paused mining job? Finished Minds are kept.", running: "running", waiting: "waiting", cooling: "keys in cooldown", failed: "Could not change mining — only an administrator can." },
  mn: { status: "Майнинг", paused: "Зогссон", active: "Идэвхтэй", backoff: "Түр амарч байна:", pauseAll: "Бүгдийг зогсоох", resumeAll: "Бүгдийг үргэлжлүүлэх", clear: "Хүлээгдэж буй дарааллыг цуцлах", confirm: "Хүлээгдэж буй болон зогссон бүх ажлыг цуцлах уу? Дууссан Mind хадгалагдана.", running: "ажиллаж байна", waiting: "хүлээгдэж байна", cooling: "түлхүүр амарч байна", failed: "Өөрчилж чадсангүй — зөвхөн админ өөрчилнө." },
  ko: { status: "마이닝", paused: "일시정지됨", active: "활성", backoff: "대기 종료 시각", pauseAll: "모두 일시정지", resumeAll: "모두 재개", clear: "대기 작업 취소", confirm: "대기 및 일시정지된 모든 작업을 취소할까요? 완료된 Mind는 유지됩니다.", running: "실행 중", waiting: "대기", cooling: "쿨다운 키", failed: "변경할 수 없습니다 — 관리자만 가능합니다." },
};

export function MiningMasterControls({ lang = "en", userId, running, waiting }: { lang?: Lang; userId: string | null; running: number; waiting: number }) {
  const t = pickCopy(COPY, lang);
  const qc = useQueryClient();
  const [err, setErr] = useState("");
  const control = useQuery({
    queryKey: ["mining-control"],
    queryFn: async () => (await supabase.from("mining_control").select("mining_paused,backoff_until").eq("id", true).maybeSingle()).data ?? null,
    enabled: Boolean(userId),
  });
  const cooling = useQuery({
    queryKey: ["mining-key-cooldowns", userId],
    queryFn: async () => (await supabase.from("user_ai_keys").select("label,cooldown_until").gt("cooldown_until", new Date().toISOString())).data ?? [],
    enabled: Boolean(userId),
  });
  const gate = miningGateReason(control.data ?? null);
  const paused = gate === "paused";
  const toggle = useMutation({
    mutationFn: async (next: boolean) => {
      const { error } = await supabase.rpc("set_mining_paused", { _paused: next });
      if (error) throw error;
      if (!next && userId) await supabase.from("mining_jobs").update({ status: "queued", retry_after: null }).eq("user_id", userId).eq("status", "paused_user");
    },
    onMutate: () => setErr(""),
    onError: () => setErr(t.failed),
    onSettled: () => { void qc.invalidateQueries({ queryKey: ["mining-control"] }); void qc.invalidateQueries({ queryKey: ["mining-jobs"] }); },
  });
  const cancel = useMutation({
    mutationFn: async () => { const { error } = await supabase.rpc("cancel_my_queued_mining"); if (error) throw error; },
    onSettled: () => void qc.invalidateQueries({ queryKey: ["mining-jobs"] }),
  });
  return (
    <div data-testid="mining-master" className="space-y-2 rounded-xl border border-border bg-card p-3 text-sm">
      <div className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-2">
        <p className="min-w-0">
          <span className="font-semibold">{t.status}: </span>
          <span className={paused ? "text-destructive font-semibold" : "text-primary font-semibold"}>{paused ? t.paused : t.active}</span>
          {gate === "backoff" && control.data?.backoff_until ? <span className="text-muted-foreground"> · {t.backoff} {new Date(control.data.backoff_until).toLocaleTimeString()}</span> : null}
        </p>
        <button type="button" disabled={toggle.isPending || control.isLoading} onClick={() => toggle.mutate(!paused)}
          className="inline-flex shrink-0 items-center gap-1.5 rounded-lg bg-primary px-3 py-2 text-xs font-semibold text-primary-foreground">
          {toggle.isPending ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : paused ? <Play className="h-3.5 w-3.5" /> : <Pause className="h-3.5 w-3.5" />}
          {paused ? t.resumeAll : t.pauseAll}
        </button>
      </div>
      <p className="text-xs text-muted-foreground tabular-nums">{running} {t.running} · {waiting} {t.waiting} · {cooling.data?.length ?? 0} {t.cooling}</p>
      {err ? <p role="alert" className="text-xs text-destructive">{err}</p> : null}
      <button type="button" disabled={cancel.isPending} onClick={() => { if (window.confirm(t.confirm)) cancel.mutate(); }}
        className="inline-flex items-center gap-1.5 rounded-lg border border-destructive/40 px-3 py-1.5 text-xs font-medium text-destructive hover:bg-destructive/5">
        {cancel.isPending ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Trash2 className="h-3.5 w-3.5" />} {t.clear}
      </button>
    </div>
  );
}
