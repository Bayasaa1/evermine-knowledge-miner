import { useCallback, useEffect, useRef, useState } from "react";
import { useVisibleInterval } from "@/hooks/use-visible-interval";
import { BarChart3, Video, MessagesSquare, Timer, Sparkles } from "lucide-react";
import {
  loadAnalytics,
  summarize,
  emptyAnalytics,
  type Analytics,
  type AnalyticsSummary,
} from "@/lib/analytics";
import type { Ownership } from "@/lib/ownership";
import { pickCopy, type Lang } from "@/lib/i18n";

const copy = {
  en: {
    title: "Analytics",
    live: "Live",
    calls: "Total video calls",
    activeChats: "Active chat sessions",
    minutes: "Engagement minutes",
    queries: "queries answered",
    inCall: "in call now",
    growth: "Mind growth this week",
    beliefs: "New beliefs",
    memories: "New memories",
    skills: "New skills",
    growthEmpty: "Mine a video to grow your mind this week.",

  },
  mn: {
    title: "Аналитик",
    live: "Шууд",
    calls: "Нийт видео дуудлага",
    activeChats: "Идэвхтэй чат",
    minutes: "Харилцсан минут",
    queries: "хариулсан асуулт",
    inCall: "яг одоо дуудлагад",
    growth: "Энэ долоо хоногийн ухааны өсөлт",
    beliefs: "Шинэ итгэл үнэмшил",
    memories: "Шинэ дурсамж",
    skills: "Шинэ ур чадвар",
    growthEmpty: "Видео олборлож ухаанаа өсгөнө үү.",

  },
  ko: {
    title: "분석",
    live: "실시간",
    calls: "총 영상 통화",
    activeChats: "활성 채팅 세션",
    minutes: "참여 시간(분)",
    queries: "건 답변",
    inCall: "통화 중",
    growth: "이번 주 마인드 성장",
    beliefs: "새로운 신념",
    memories: "새로운 기억",
    skills: "새로운 스킬",
    growthEmpty: "영상을 채굴해 이번 주 마인드를 성장시켜 보세요.",

  },
};

export function AnalyticsPanel({ lang, ownership }: { lang: Lang; ownership: Ownership }) {
  const t = pickCopy(copy, lang);
  const [data, setData] = useState<Analytics>(() => emptyAnalytics());
  const [now, setNow] = useState(() => Date.now());
  const refreshing = useRef(false);
  const mounted = useRef(false);
  const refresh = useCallback(async () => {
    if (refreshing.current || document.visibilityState !== "visible") return;
    refreshing.current = true;
    try {
      const next = await loadAnalytics();
      if (mounted.current) { setData(next); setNow(Date.now()); }
    } finally { refreshing.current = false; }
  }, []);

  useEffect(() => {
    mounted.current = true;
    void refresh().catch(() => undefined);
    return () => {
      mounted.current = false;
    };
  }, [refresh]);

  // Only refreshes while the tab is actually open.
  useVisibleInterval(() => void refresh().catch(() => undefined), 30000);

  const s: AnalyticsSummary = summarize(data, ownership, now);

  const stats = [
    { key: "calls", icon: Video, label: t.calls, value: String(s.totalCalls), note: `${s.activeCalls} ${t.inCall}` },
    {
      key: "chats",
      icon: MessagesSquare,
      label: t.activeChats,
      value: String(s.activeChats),
      note: `${s.totalQueries} ${t.queries}`,
    },
    {
      key: "minutes",
      icon: Timer,
      label: t.minutes,
      value: s.engagementMinutes.toFixed(1),
      note: `${s.callMinutes.toFixed(1)} min · call`,
    },
  ];

  const growth = [
    { key: "beliefs", label: t.beliefs, value: s.weekBeliefs },
    { key: "memories", label: t.memories, value: s.weekMemories },
    { key: "skills", label: t.skills, value: s.weekSkills },
  ];

  return (
    <section id="analytics" className="min-w-0 rounded-[12px] border border-border bg-card p-5 sm:p-6">
      <div className="mb-5 flex flex-wrap items-center gap-3">
        <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-primary/10 text-primary">
          <BarChart3 className="h-4 w-4" />
        </div>
        <h3 className="text-lg font-semibold text-foreground">{t.title}</h3>
        <span className="ml-auto inline-flex items-center gap-1.5 rounded-full border border-border bg-muted px-2.5 py-1 text-xs font-medium text-muted-foreground">
          <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-emerald-400" />
          {t.live}
        </span>
      </div>

      <div className="grid min-w-0 gap-3 sm:grid-cols-3">
        {stats.map((st) => {
          const Icon = st.icon;
          return (
            <div key={st.key} className="min-w-0 rounded-xl border border-border bg-muted p-4">
              <div className="flex items-center gap-2 text-muted-foreground">
                <Icon className="h-4 w-4" />
                <p className="truncate text-xs font-medium uppercase tracking-wider">{st.label}</p>
              </div>
              <p className="mt-2 text-2xl font-semibold tabular-nums text-foreground">{st.value}</p>
              <p className="mt-1 truncate text-xs text-muted-foreground">{st.note}</p>
            </div>
          );
        })}
      </div>

      <div className="mt-5 rounded-xl border border-border bg-muted p-4">
        <div className="flex items-center gap-2 text-foreground">
          <Sparkles className="h-4 w-4 text-primary" />
          <p className="text-sm font-semibold">{t.growth}</p>
        </div>
        <div className="mt-3 grid gap-3 sm:grid-cols-3">
          {growth.map((g) => (
            <div key={g.key} className="rounded-lg border border-border bg-card px-3 py-2.5">
              <p className="text-xs text-muted-foreground">{g.label}</p>
              <p className="mt-0.5 text-xl font-semibold tabular-nums text-primary">+{g.value}</p>
            </div>
          ))}
        </div>
        {s.weekBeliefs + s.weekMemories + s.weekSkills === 0 && (
          <p className="mt-3 text-xs text-muted-foreground">{t.growthEmpty}</p>
        )}
      </div>

    </section>
  );
}
