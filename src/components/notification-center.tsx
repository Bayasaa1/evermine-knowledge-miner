/**
 * Bottom-bar notification center.
 *
 * Shows everything that needs the creator's attention in one place: mining
 * jobs that are running, paused, failed or finished, and setup problems such
 * as a missing free Gemini key (with a direct link to the fix).
 */
import { useMiningProgress } from "@/hooks/use-mining-poll";
import { useState } from "react";
import { useServerFn } from "@tanstack/react-start";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { resolveNotificationHref, type NotificationLinkInput } from "@/lib/notification-links";
import { loadNotifications, saveNotifications } from "@/lib/social";
import { useNavigate } from "@tanstack/react-router";
import { Bell, CheckCircle2, KeyRound, Loader2, PauseCircle, TriangleAlert } from "lucide-react";

import { Sheet, SheetContent, SheetHeader, SheetTitle } from "@/components/ui/sheet";


import { jobProgress, type MiningJob } from "@/lib/mining-jobs";
import { listUnreadUpdates, markUpdateRead } from "@/lib/creator-updates.functions";
import { getUserAiKeyStatus } from "@/lib/user-ai-keys.functions";
import { pickCopy, useLang, type Lang } from "@/lib/i18n";
import { useAuth } from "@/hooks/use-auth";

type Note = {
  id: string;
  tone: "info" | "warn" | "ok";
  icon: typeof Bell;
  title: string;
  body: string;
  /** Where tapping the notification takes the creator. */
  target: NotificationLinkInput;
  updateId?: string;
  localId?: string;
  attention: boolean;
};

const COPY = {
  en: {
    title: "Notifications",
    empty: "Nothing needs your attention right now.",
    open: "Notifications",
    label: "Alerts",
    keyTitle: "Add your free Gemini key",
    keyBody: "Video mining needs your own Gemini key. Add it once in API Manager.",
    running: "Mining in progress",
    queued: "Waiting in the queue",
    pausedQuota: "Paused — free quota used up",
    pausedUser: "Paused by you",
    failed: "Mining failed",
    done: "Mining finished",
    signedOut: "Sign in to see your notifications.",
    updateTitle: "New update from a Mind you follow",
    updateBody: (title: string) => title,
  },
  mn: {
    title: "Мэдэгдэл",
    empty: "Одоогоор анхаарах зүйл алга.",
    open: "Мэдэгдэл",
    label: "Мэдэгдэл",
    keyTitle: "Үнэгүй Gemini түлхүүрээ нэмнэ үү",
    keyBody:
      "Видео олборлолтод таны өөрийн Gemini түлхүүр хэрэгтэй. API удирдлагад нэг удаа нэмнэ үү.",
    running: "Олборлож байна",
    queued: "Дараалалд хүлээж байна",
    pausedQuota: "Түр зогссон — үнэгүй хязгаар дууссан",
    pausedUser: "Таны зогсоосон",
    failed: "Олборлолт амжилтгүй",
    done: "Олборлолт дууслаа",
    signedOut: "Мэдэгдлээ харахын тулд нэвтэрнэ үү.",
    updateTitle: "Дагаж буй оюун ухаанаас шинэ мэдээ",
    updateBody: (title: string) => title,
  },
  ko: {
    title: "알림",
    empty: "지금 확인할 알림이 없습니다.",
    open: "알림",
    label: "알림",
    keyTitle: "무료 Gemini 키를 추가하세요",
    keyBody: "영상 마이닝에는 내 Gemini 키가 필요합니다. API 관리자에서 한 번 추가하세요.",
    running: "마이닝 진행 중",
    queued: "대기열에서 대기 중",
    pausedQuota: "일시 중지 — 무료 할당량 소진",
    pausedUser: "직접 일시 중지함",
    failed: "마이닝 실패",
    done: "마이닝 완료",
    signedOut: "알림을 보려면 로그인하세요.",
    updateTitle: "구독 중인 Mind의 새 업데이트",
    updateBody: (title: string) => title,
  },
};

function jobNote(job: MiningJob, t: (typeof COPY)["en"]): Note | null {
  const label = job.sourceLabel || job.sourceUrl;
  const pct = jobProgress(job);
  const target = { kind: "mining_" + job.status, projectId: job.projectId ?? null };
  switch (job.status) {
    case "running":
      return {
        id: job.id,
        tone: "info",
        icon: Loader2,
        title: t.running,
        body: `${label} — ${pct}%`,
        target,
        attention: false,
      };
    case "queued":
      return {
        id: job.id,
        tone: "info",
        icon: Loader2,
        title: t.queued,
        body: label,
        target,
        attention: false,
      };
    case "paused_quota":
      return {
        id: job.id,
        tone: "warn",
        icon: PauseCircle,
        title: t.pausedQuota,
        body: label,
        target,
        attention: true,
      };
    case "paused_user":
      return {
        id: job.id,
        tone: "warn",
        icon: PauseCircle,
        title: t.pausedUser,
        body: label,
        target,
        attention: false,
      };
    case "abandoned":
    case "error":
      return {
        id: job.id,
        tone: "warn",
        icon: TriangleAlert,
        title: t.failed,
        body: job.lastError ? `${label} — ${job.lastError.slice(0, 120)}` : label,
        target,
        attention: true,
      };
    case "done":
      return {
        id: job.id,
        tone: "ok",
        icon: CheckCircle2,
        title: t.done,
        body: label,
        target,
        attention: false,
      };
    default:
      return null;
  }
}

export function NotificationCenter(_props: { lang?: Lang }) {
  const { lang } = useLang();
  const navigate = useNavigate();
  const client = useQueryClient();
  const t = pickCopy(COPY, lang);
  const { isAuthenticated, userId } = useAuth();
  const [open, setOpen] = useState(false);
  const [filter, setFilter] = useState(0);
  const loadKeys = useServerFn(getUserAiKeyStatus);
  const { data: hasKey = true } = useQuery({
    queryKey: ["notification-key-ready", userId],
    enabled: open && isAuthenticated && Boolean(userId),
    queryFn: async () => (await loadKeys()).some(
      (key) => key.provider === "gemini" && key.enabled && key.status !== "invalid",
    ),
    staleTime: 60_000,
    retry: false,
  });

  const fetchJobs = useMiningProgress();
  // The owner id is part of the cache name: two accounts can never share one
  // notification list, even for a moment while switching.
  const { data: jobs = [] } = useQuery({
    queryKey: ["mining-jobs", userId, "progress"],
    queryFn: fetchJobs,
    retry: false,
    enabled: isAuthenticated && Boolean(userId),
    // MiningStatusPill already refreshes this shared query.
    refetchInterval: false,
    staleTime: 30_000,
  });

  const fetchUpdates = useServerFn(listUnreadUpdates);
  const { data: updates = [] } = useQuery({
    queryKey: ["unread-creator-updates", userId],
    queryFn: () => fetchUpdates(),
    enabled: isAuthenticated && Boolean(userId),
    refetchInterval: open ? 30_000 : 120_000,
    refetchIntervalInBackground: false,
    staleTime: 60_000,
  });

  const markRead = useServerFn(markUpdateRead);

  const notes: Note[] = [];
  if (isAuthenticated && !hasKey) {
    notes.push({
      id: "gemini-key",
      tone: "warn",
      icon: KeyRound,
      title: t.keyTitle,
      body: t.keyBody,
      target: { kind: "missing_key" },
      attention: true,
    });
  }
  for (const job of jobs.slice(0, 20)) {
    const n = jobNote(job, t);
    if (n) notes.push(n);
  }
  for (const update of updates.slice(0, 10)) {
    notes.push({
      id: `update-${update.id}`,
      tone: "ok",
      icon: Bell,
      title: t.updateTitle,
      body: t.updateBody(update.title),
      updateId: update.id,
      target: {
        kind: "creator_update",
        projectId: update.project_id,
        mindId: update.mind_id,
        deleted: !update.targetExists,
      },
      attention: true,
    });
  }

  const localKey = ["local-notifications", userId];
  const { data: local = [] } = useQuery({
    queryKey: localKey,
    queryFn: loadNotifications,
    enabled: isAuthenticated && !!userId,
    staleTime: 0,
    refetchInterval: open ? 15_000 : 120_000,
  });
  for (const item of isAuthenticated ? local : [])
    notes.push({
      id: "local-" + item.id,
      localId: item.id,
      title: item.title,
      body: item.body,
      tone: "info",
      icon: Bell,
      attention: !item.read,
      target: { kind: "creator_update", mindId: item.mindId },
    });

  const labels = lang === "mn" ? ["Бүгд", "Анхаарах", "Явагдаж буй"] :
    lang === "ko" ? ["전체", "확인 필요", "진행 중"] : ["All", "Needs attention", "In progress"];
  const shown = notes.filter((n) => filter === 0 || (filter === 1 ? n.attention : n.icon === Loader2))
    .sort((a,b) => Number(b.attention) - Number(a.attention));
  const attention = notes.filter((n) => n.attention).length;

  return (
    <>
      <button
        type="button"
        onClick={() => setOpen(true)}
        aria-label={t.open}
        title={t.open}
        className="relative flex h-11 w-11 items-center justify-center rounded-full text-foreground/90 transition-colors hover:text-foreground"
      >
        <span className="relative">
          <Bell className="h-6 w-6 stroke-[2.2]" />
          {attention > 0 && (
            <span className="absolute -right-1.5 -top-1 flex h-4 min-w-4 items-center justify-center rounded-full bg-destructive px-1 text-[9px] font-bold leading-none text-destructive-foreground">
              {attention > 99 ? "99+" : attention}
            </span>
          )}
        </span>
        <span className="hidden lg:inline">{t.open}</span>
      </button>

      <Sheet open={open} onOpenChange={setOpen}>
        <SheetContent side="bottom" className="max-h-[75vh] overflow-y-auto rounded-t-2xl lg:left-auto lg:top-0 lg:w-[28rem] lg:max-h-dvh lg:rounded-none lg:border-l lg:border-t-0 lg:data-[state=open]:slide-in-from-right lg:data-[state=closed]:slide-out-to-right">
          <SheetHeader>
            <SheetTitle>{t.title}</SheetTitle>
          </SheetHeader>
          {isAuthenticated && (
            <div className="sticky top-0 z-10 flex flex-wrap gap-1 bg-background py-3">
              {labels.map((label, i) => (
                <button type="button" key={i} aria-pressed={filter === i} onClick={() => setFilter(i)}
                  className="rounded-full px-3 py-2 text-xs font-medium hover:bg-muted aria-pressed:bg-primary aria-pressed:text-primary-foreground">
                  {label}{i === 1 && attention > 0 ? " · " + attention : ""}
                </button>
              ))}
            </div>
          )}
          <div className="space-y-1 pb-[calc(env(safe-area-inset-bottom)+24px)]">
            {!isAuthenticated && <p className="text-sm text-muted-foreground">{t.signedOut}</p>}
            {isAuthenticated && shown.length === 0 && (
              <p className="text-sm text-muted-foreground">{t.empty}</p>
            )}
            {shown.map((n) => {
              const Icon = n.icon;
              const inner = (
                <div className={`flex items-start gap-3 rounded-2xl p-3 text-left hover:bg-muted ${n.attention ? "bg-primary/5" : ""}`}>
                  <Icon
                    className={`h-9 w-9 shrink-0 rounded-full bg-muted p-2 ${
                      n.tone === "warn"
                        ? "text-destructive"
                        : n.tone === "ok"
                          ? "text-primary"
                          : "text-muted-foreground"
                    } ${n.icon === Loader2 ? "animate-spin" : ""}`}
                  />
                  <div className="min-w-0">
                    <p className="text-sm font-semibold text-foreground">{n.attention && <span className="mr-2 inline-block size-2 rounded-full bg-primary" />}{n.title}</p>
                    <p className="mt-1 line-clamp-2 break-words text-sm text-muted-foreground">{n.body}</p>
                  </div>
                </div>
              );
              const onClick = () => {
                setOpen(false);
                if (n.updateId) {
                  const queryKey = ["unread-creator-updates", userId];
                  client.setQueryData<typeof updates>(queryKey, (old) =>
                    old?.filter((u) => u.id !== n.updateId),
                  );
                  void markRead({ data: { updateId: n.updateId } })
                    .catch(() => undefined)
                    .finally(() => client.invalidateQueries({ queryKey }));
                }
                if (n.localId) {
                  const next = local.map((item) =>
                    item.id === n.localId ? { ...item, read: true } : item,
                  );
                  client.setQueryData(localKey, next);
                  void saveNotifications(next).catch(() =>
                    client.invalidateQueries({ queryKey: localKey }),
                  );
                }
                const { to, params, search } = resolveNotificationHref(n.target);
                void navigate({ to, ...(params && { params }), ...(search && { search }) });
              };
              return (
                <button type="button" key={n.id} onClick={onClick} className="block w-full">
                  {inner}
                </button>
              );
            })}
          </div>
        </SheetContent>
      </Sheet>
    </>
  );
}
