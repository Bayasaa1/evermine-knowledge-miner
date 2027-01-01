import { useScreenTranslations } from "@/hooks/use-screen-translations";
import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { feedWindow, preloadFor } from "@/components/feed/window";
import { usePlayback } from "@/components/feed/use-playback";
import {
  MAX_TEAM_TRAY_MINDS,
  buildAssistantTeamSearch,
  toggleTeamTrayMember,
  type TeamTrayMember,
} from "@/lib/team-tray";
import { lazy, Suspense, useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  Bot,
  Heart,
  Loader2,
  MessageCircle,
  MessageSquare,
  Play,
  Pause,
  Share2,
  Star,
  Users,
  Captions,
  Volume2,
  VolumeX,
  X,
} from "lucide-react";
import { toast } from "sonner";

import { useFeedPlatform } from "@/hooks/use-feed-platform";
import { FeedSafari, SafariViewport } from "@/components/feed/FeedSafari";
import { FeedAndroid, AndroidViewport } from "@/components/feed/FeedAndroid";
import { FeedDesktop, DesktopViewport } from "@/components/feed/FeedDesktop";
import type { FeedAction, FeedViewProps } from "@/components/feed/feed-view";
import { EntityImage } from "@/components/entity-image";
import { matchesSharedVideo } from "@/lib/share-content";
import { YouTubeStage } from "@/components/youtube-stage";
import { EpisodeIndicatorDots } from "@/components/episode-indicator-dots";
import { selectProjectEpisode } from "@/lib/episode-navigation";
import { loadFeed, loadFeedTracks, loadProjectEpisodes, rankFeedForViewer, type FeedItem } from "@/lib/feed";
import { readLocalInterests, readLocalSignals, writeLocalInterests, recordWatch, type FeedInterests } from "@/lib/feed-interests";
import { loadFeedInterests, saveFeedInterests } from "@/lib/viewer-brain.functions";
import { HomeFeedStatus } from "@/components/home-feed-status";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { pickCopy, useDisplayText, useDisplayTexts, useDisplayTextsIn, useLang } from "@/lib/i18n";
import { LANGUAGES, type LangCode } from "@/lib/languages";
import { bindDubToMedia, createLiveDub, type LiveDub } from "@/lib/live-dub";
import { Switch } from "@/components/ui/switch";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import type { TimelineMark } from "@/lib/projects";
import { capabilitiesFor, primaryActionFor, type Capability } from "@/lib/capabilities";
import { cancelMind, listPurchases, purchaseMind } from "@/lib/purchases";
import { formatMoney, type PlanLength } from "@/lib/subscription";
import { useAuth } from "@/hooks/use-auth";
import { loadAccountHandles } from "@/lib/account-handles";
import { setChromeVisible, useChromeVisible } from "@/hooks/use-chrome-visible";
import { Button } from "@/components/ui/button";
import { PopoverContent } from "@/components/ui/popover";
import { Slider } from "@/components/ui/slider";

/** Plain wording for the subtitle / voice controls, in the viewer's language. */
const VOICE_COPY = {
  en: {
    subtitleLang: "Subtitle language",
    original: "Original (as spoken)",
    voiceLang: "Voice language",
    speak: "Speak this video",
    speakNote: "Spoken in the creator's own voice, on their account. The original sound stays quiet underneath.",
    noVoice: "This creator has not made a voice yet, so this video cannot be spoken.",
  },
  mn: {
    subtitleLang: "Хадмалын хэл",
    original: "Эх хэлээр нь",
    voiceLang: "Дуу хоолойн хэл",
    speak: "Энэ бичлэгийг ярьж уншуулах",
    speakNote: "Бүтээгчийн өөрийнх нь хоолойгоор, түүний дансаар ярина. Эх дуу нь намуухан үлдэнэ.",
    noVoice: "Энэ бүтээгч хоолой үүсгээгүй тул уншуулах боломжгүй.",
  },
  ko: {
    subtitleLang: "자막 언어",
    original: "원래 언어 그대로",
    voiceLang: "음성 언어",
    speak: "이 영상 말로 듣기",
    speakNote: "제작자의 목소리로, 제작자 계정으로 말합니다. 원래 소리는 작게 유지됩니다.",
    noVoice: "이 제작자는 아직 목소리를 만들지 않아 말로 들을 수 없습니다.",
  },
};

/** Small device-saved viewer preferences (subtitle / voice language). */
function readPref<T extends string>(key: string, fallback: T): T {
  if (typeof window === "undefined") return fallback;
  return (window.localStorage.getItem(key) as T | null) ?? fallback;
}

function writePref(key: string, value: string) {
  if (typeof window !== "undefined") window.localStorage.setItem(key, value);
}

/** mm:ss stamp for mined timeline marks. */
function stamp(sec: number): string {
  const s = Math.max(0, Math.floor(sec));
  return `${String(Math.floor(s / 60)).padStart(2, "0")}:${String(s % 60).padStart(2, "0")}`;
}

/** Latest mark whose timestamp has already passed. */
function markAt(marks: TimelineMark[] | undefined, now: number): TimelineMark | null {
  if (!marks?.length) return null;
  let found: TimelineMark | null = null;
  for (const m of marks) {
    if (m.t <= now + 0.5) found = m;
    else break;
  }
  return found;
}

type TimedCue = { start: number; end: number; speech: string; speaker: string };

const MAX_SUBTITLE_WORDS = 7;
const MAX_SUBTITLE_CHARS = 46;
/** Shortest time a caption phrase may stay on screen. */
const MIN_PART_SECONDS = 1.1;

/** Break dense mined transcript lines into readable caption-sized phrases.
 *  Splits on word count AND character length so long words / CJK text still fit. */
function splitSubtitle(speech: string): string[] {
  const text = speech.trim();
  if (!text) return [];
  const words = text.split(/\s+/).filter(Boolean);
  const parts: string[] = [];
  let current: string[] = [];
  let length = 0;
  const flush = () => {
    if (current.length) parts.push(current.join(" "));
    current = [];
    length = 0;
  };
  for (const word of words) {
    const next = length + word.length + (current.length ? 1 : 0);
    if (current.length && (current.length >= MAX_SUBTITLE_WORDS || next > MAX_SUBTITLE_CHARS)) flush();
    // A single oversized token: hard-wrap it so it can never overflow the frame.
    if (word.length > MAX_SUBTITLE_CHARS) {
      flush();
      for (let i = 0; i < word.length; i += MAX_SUBTITLE_CHARS) parts.push(word.slice(i, i + MAX_SUBTITLE_CHARS));
      continue;
    }
    current.push(word);
    length = next;
  }
  flush();
  return mergeStragglers(parts);
}

/** Fold a tiny trailing fragment ("...and", "ok") back into the previous phrase
 *  so captions never flash one lonely word. */
function mergeStragglers(parts: string[]): string[] {
  const out: string[] = [];
  for (const part of parts) {
    const previous = out[out.length - 1];
    const tiny = part.split(/\s+/).length <= 1 && part.length <= 12;
    if (previous && tiny && previous.length + part.length + 1 <= MAX_SUBTITLE_CHARS + 10) {
      out[out.length - 1] = `${previous} ${part}`;
      continue;
    }
    out.push(part);
  }
  return out;
}

/** Re-join phrases until each one can stay on screen for at least MIN_PART_SECONDS.
 *  Without this a long line inside a short window is shown word-by-word and the
 *  tail of the sentence keeps running after the speaker moved on. */
function fitPartsToWindow(parts: string[], seconds: number): string[] {
  const maxParts = Math.max(1, Math.floor(seconds / MIN_PART_SECONDS));
  if (parts.length <= maxParts) return parts;
  const perChunk = Math.ceil(parts.length / maxParts);
  const merged: string[] = [];
  for (let i = 0; i < parts.length; i += perChunk) merged.push(parts.slice(i, i + perChunk).join(" "));
  return merged;
}


/** Parse "MM:SS", "HH:MM:SS" or a "start - end" range. Returns null when unusable. */
function parseStamp(raw: string): { start: number; end: number | null } | null {
  const parts = String(raw ?? "").split(/[-–—>]+/).map((p) => p.trim()).filter(Boolean);
  // Whole-number groups only: "373:19" is 373 minutes, never "73:19".
  const toSec = (v: string) => {
    const m = v.match(/(?:^|[^\d])(\d+):(\d{1,2})(?::(\d{1,2}))?(?:[.,]\d+)?(?![\d:])/) ?? v.match(/^(\d+):(\d{1,2})(?::(\d{1,2}))?/);
    if (m) return m[3] != null ? Number(m[1]) * 3600 + Number(m[2]) * 60 + Number(m[3]) : Number(m[1]) * 60 + Number(m[2]);
    const only = v.match(/^(\d+)(?:[.,]\d+)?$/);
    return only ? Number(only[1]) : null;
  };
  if (!parts.length) return null;
  const start = toSec(parts[0]!);
  if (start == null) return null;
  const end = parts[1] ? toSec(parts[1]) : null;
  return { start, end };
}

/**
 * Build playback-aligned cue windows.
 * Cues mined without timestamps are spread across the video proportionally to
 * their spoken length, so subtitles still advance instead of freezing on one line.
 */
function buildCues(cues: FeedItem["transcript"], duration: number): TimedCue[] {
  if (!cues?.length) return [];
  // Drop only back-to-back repeats (same words within a few seconds). Common
  // replies like "Yeah" or "Тийм ээ" are said many times and must all show.
  const lastSeen = new Map<string, number | null>();
  const unique = cues.filter((c) => {
    const key = c.speech.trim();
    if (!key) return false;
    const at = parseStamp(c.timestamp)?.start ?? null;
    if (lastSeen.has(key)) {
      const prev = lastSeen.get(key);
      if (prev == null || at == null || Math.abs(at - prev) < 4) return false;
    }
    lastSeen.set(key, at);
    return true;
  });
  if (!unique.length) return [];

  let parsed = unique.map((c) => ({ cue: c, time: parseStamp(c.timestamp) }));
  // A stamp past the end of the video is a mis-read clock, never a real
  // moment. When the rest of the video is properly timed, such a line is
  // dropped (spreading it would flash a wrong line); otherwise it is untimed.
  if (duration > 0) {
    const timed = parsed.filter((p) => p.time).length;
    const mostlyTimed = timed >= parsed.length * 0.8;
    parsed = parsed.filter((p) => !(mostlyTimed && p.time && p.time.start > duration + 30));
    for (const entry of parsed) if (entry.time && entry.time.start > duration + 30) entry.time = null;
  }
  const list = parsed.map((p) => p.cue);
  if (!list.length) return [];

  // Saved stamps are already whole-video times confined to their 15-minute
  // part. A stamp that runs backwards is one mis-read line: it alone becomes
  // untimed and nothing is ever shifted.
  let previousStart = -1;
  for (const entry of parsed) {
    if (!entry.time) continue;
    if (previousStart >= 0 && entry.time.start < previousStart - 20) {
      entry.time = null;
      continue;
    }
    previousStart = entry.time.start;
  }
  const span = duration > 0 ? duration : Math.max(...parsed.map((p) => p.time?.end ?? p.time?.start ?? 0), list.length * 5);

  // Anchor known timestamps, then spread untimed runs evenly between anchors.
  const starts: number[] = new Array(list.length).fill(0);
  const ends: (number | null)[] = new Array(list.length).fill(null);
  let i = 0;
  while (i < list.length) {
    if (parsed[i]!.time) {
      starts[i] = parsed[i]!.time!.start;
      ends[i] = parsed[i]!.time!.end;
      i += 1;
      continue;
    }
    // Untimed run [i, j): share the gap by how much is actually said in each
    // line, so long lines hold longer and short ones flash by.
    let j = i;
    while (j < list.length && !parsed[j]!.time) j += 1;
    const prev = i > 0 ? starts[i - 1]! + 1 : 0;
    const next = j < list.length ? parsed[j]!.time!.start : span;
    const gap = Math.max(next - prev, (j - i) * 1.2);
    const weights = list.slice(i, j).map((c) => Math.max(1, c.speech.trim().length));
    const total = weights.reduce((sum, w) => sum + w, 0) || 1;
    let used = 0;
    for (let k = i; k < j; k += 1) {
      starts[k] = prev + (gap * used) / total;
      used += weights[k - i]!;
      ends[k] = prev + (gap * used) / total;
    }
    i = j;

  }

  const windows = list.map((c, idx) => {
    const start = starts[idx] ?? 0;
    const next = starts[idx + 1];
    // Reading time grows with the line (~15 chars/s), so long speech no longer
    // vanishes after 8-12 s while the speaker is still talking.
    const readTime = Math.max(2, Math.min(30, c.speech.length / 15));
    const explicitEnd = ends[idx];
    const limit = next != null ? next : start + readTime;
    let end = explicitEnd != null ? Math.min(explicitEnd, limit) : Math.min(start + readTime, limit);
    // Overlapping talk: keep each line readable for at least 2 s.
    end = Math.max(end, next != null ? Math.min(start + 2, next + 0.8) : start + 2);
    const speaker = String(c.speaker ?? "").replace(/^\s*video\s*:\s*/i, "").trim();
    return { start, end, speech: c.speech, speaker };
  }).sort((a, b) => a.start - b.start);

  return windows.flatMap((cue) => {
    const window = Math.max(0.6, cue.end - cue.start);
    const parts = fitPartsToWindow(splitSubtitle(cue.speech), window);
    if (parts.length <= 1) return [cue];
    // Stay strictly inside this line's own window: spilling over is what made
    // captions lag behind the speaker.
    const weights = parts.map((part) => Math.max(1, part.length));
    const totalWeight = weights.reduce((sum, weight) => sum + weight, 0);
    let elapsed = 0;
    return parts.map((speech, index) => {
      const start = cue.start + window * (elapsed / totalWeight);
      elapsed += weights[index] ?? 1;
      const end = index === parts.length - 1 ? cue.end : cue.start + window * (elapsed / totalWeight);
      return { ...cue, start, end: Math.max(start + 0.4, end), speech };
    });
  });
}


/** Active cue at the given playback position; null between cues. */
function cueAt(cues: TimedCue[], now: number): TimedCue | null {
  for (const cue of cues) {
    if (now + 0.25 >= cue.start && now <= cue.end + 0.25) return cue;
    if (cue.start > now + 0.25) break;
  }
  return null;
}


/** Feed chrome copy. Missing locales stream through the dynamic translator. */
const FEED_COPY = {
  en: {
    headline: "Evermind — Talk to real minds",
    like: "Like",
    textChat: "Text Chat",
    previewChat: "Preview Chat",
    voiceCall: "Voice Call",
    videoCall: "Video Call",
    robot: "Deploy to Robot",
    reviews: "Reviews",
    buy: "Subscribe",
    subscribed: "Subscribed",
    unsubscribed: "Subscription cancelled",
    cancelSub: "Cancel subscription",
    free: "Subscribe · Free",
    chooseLength: "Choose your subscription",
    checkoutSoon: "Paid subscriptions are coming soon — card checkout is not connected yet.",
    lifetimeNote: "One payment, never expires",
    lengths: { month: "1 month", quarter: "3 months", year: "1 year", lifetime: "Lifetime" },
    minedTimeline: "Mined timeline",
    emotions: "Emotions",
    signIn: "Sign in to subscribe to this mind.",
    locked: "Subscribe to this mind to unlock this service.",
    addToTeam: "Add to Team",
    inTeam: "In Team",
    teamShort: "Team",
    teamTrayLabel: "Selected Mind team",
    teamStart: "Start",
    teamLimit: `Select up to ${MAX_TEAM_TRAY_MINDS} Minds for a team.`,
  },
  mn: {
    headline: "Evermind — Жинхэнэ оюунтай ярь",
    like: "Таалагдлаа",
    textChat: "Бичвэр чат",
    previewChat: "Туршилтын чат",
    voiceCall: "Дуут дуудлага",
    videoCall: "Видео дуудлага",
    robot: "Робот руу байршуулах",
    reviews: "Сэтгэгдэл",
    buy: "Захиалах",
    subscribed: "Захиалсан",
    unsubscribed: "Захиалга цуцлагдлаа",
    cancelSub: "Захиалга цуцлах",
    free: "Захиалах · Үнэгүй",
    chooseLength: "Захиалгаа сонгоно уу",
    checkoutSoon: "Төлбөртэй захиалга удахгүй — картын төлбөр хараахан холбогдоогүй байна.",
    lifetimeNote: "Нэг удаа төлнө, хэзээ ч дуусахгүй",
    lengths: { month: "1 сар", quarter: "3 сар", year: "1 жил", lifetime: "Насан турш" },
    minedTimeline: "Задлагдсан цагийн хэлхээ",
    emotions: "Сэтгэл хөдлөл",
    signIn: "Захиалахын тулд нэвтэрнэ үү.",
    locked: "Энэ үйлчилгээг нээхийн тулд захиална уу.",
    addToTeam: "Багт нэмэх",
    inTeam: "Багт орсон",
    teamShort: "Баг",
    teamTrayLabel: "Сонгосон Mind баг",
    teamStart: "Эхлүүлэх",
    teamLimit: `Багт хамгийн ихдээ ${MAX_TEAM_TRAY_MINDS} Mind сонгоно.`,
  },
  ko: {
    headline: "Evermind — 진짜 마인드와 대화하세요",
    like: "좋아요",
    textChat: "텍스트 채팅",
    previewChat: "미리보기 채팅",
    voiceCall: "음성 통화",
    videoCall: "영상 통화",
    robot: "로봇에 배포",
    reviews: "리뷰",
    buy: "구독하기",
    subscribed: "구독 중",
    unsubscribed: "구독이 취소되었습니다",
    cancelSub: "구독 취소",
    free: "무료로 구독",
    chooseLength: "구독 기간을 선택하세요",
    checkoutSoon: "유료 구독은 곧 제공됩니다 — 카드 결제가 아직 연결되지 않았습니다.",
    lifetimeNote: "1회 결제, 만료 없음",
    lengths: { month: "1개월", quarter: "3개월", year: "1년", lifetime: "평생" },
    minedTimeline: "마이닝 타임라인",
    emotions: "감정",
    signIn: "구독하려면 로그인하세요.",
    locked: "이 기능을 사용하려면 구독하세요.",
    addToTeam: "팀에 추가",
    inTeam: "팀에 추가됨",
    teamShort: "팀",
    teamTrayLabel: "선택한 마인드 팀",
    teamStart: "시작",
    teamLimit: `팀에 최대 ${MAX_TEAM_TRAY_MINDS}개의 마인드를 선택하세요.`,
  },
};

const InterestOnboardingModal = lazy(() => import("@/components/interest-onboarding-modal").then(m=>({default:m.InterestOnboardingModal})));
const TalkToMindModal = lazy(() => import("@/components/talk-to-mind-modal").then(m=>({default:m.TalkToMindModal})));
const ShareSheet = lazy(() => import("@/components/share-sheet").then(m=>({default:m.ShareSheet})));
const RobotSyncModal = lazy(() => import("@/components/robot-sync-modal").then(m=>({default:m.RobotSyncModal})));
const MindFeedback = lazy(() => import("@/components/mind-feedback").then(m=>({default:m.MindFeedback})));

export const Route = createFileRoute("/")({
  validateSearch: (search: Record<string, unknown>): { video?: string; project?: string; mind?: string; name?: string } => ({
    ...(typeof search['video'] === "string" ? { video: search['video'] } : {}),
    ...(typeof search['project'] === "string" ? { project: search['project'] } : {}),
    ...(typeof search['mind'] === "string" ? { mind: search['mind'] } : {}),
    ...(typeof search['name'] === "string" ? { name: search['name'] } : {}),
  }),
  head: () => ({
    meta: [
      { title: "Evermind Feed — Talk to real minds" },
      {
        name: "description",
        content:
          "A vertical video feed of AI Minds mined from real creators. Talk to any mind instantly, or unlock its VLA robot brain after purchase.",
      },
      { property: "og:title", content: "Evermind Feed — Talk to real minds" },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
      {
        property: "og:description",
        content: "Scroll real creators' minds, ask them anything, and unlock robot deployment after buying.",
      },
    ],
  }),
  // The feed must always come fresh from the database, never from a CDN or browser cache.
  headers: () => ({
    "Cache-Control": "no-store, no-cache, must-revalidate, max-age=0",
  }),
  component: HomeFeed,
});

const mindKey = (item: FeedItem) => item.mindId ?? item.id;

const feedViews = {
  safari: { Card: FeedSafari, Viewport: SafariViewport },
  android: { Card: FeedAndroid, Viewport: AndroidViewport },
  desktop: { Card: FeedDesktop, Viewport: DesktopViewport },
};

function HomeFeed() {
  const { Card, Viewport } = feedViews[useFeedPlatform()];
  const navigate = useNavigate();
  const selectedVideo = Route.useSearch();
  const { user } = useAuth();
  const [team, setTeam] = useState<TeamTrayMember[]>([]);
  const queryClient = useQueryClient();
  const { lang } = useLang();
  const c = pickCopy(FEED_COPY, lang);
  const toggleTeam = useCallback(
    (item: FeedItem) => {
      if (!item.mindId) return;
      const res = toggleTeamTrayMember(team, {
        mindId: item.mindId,
        name: item.projectTitle || item.creator || "Mind",
        image: item.avatarUrl ?? item.poster,
      });
      if (res.limitReached) {
        toast.info(c.teamLimit);
        return;
      }
      setTeam(res.next);
    },
    [team, c.teamLimit],
  );
  const startTeam = useCallback(() => {
    if (team.length === 0) return;
    void navigate({ to: "/chats/assistant", search: buildAssistantTeamSearch(team) });
  }, [navigate, team]);
  const {
    data: clips = [],
    isLoading,
    isFetching,
    isError,
    error: feedError,
    refetch,
  } = useQuery({
    queryKey: ["home-feed"],
    queryFn: ({ signal }) => loadFeed(signal),
    refetchOnWindowFocus: false,
    staleTime: 60_000,
    // The feed bounds each source. Avoid stacking retries or pausing forever offline.
    networkMode: "always",
    retry: false,
  });
  // Paint playable rows immediately. Optional public usernames hydrate separately.
  const owners = useMemo(() => [...new Set(clips.map(c => c.ownerId).filter((id): id is string => !!id))], [clips]);
  const { data: handles } = useQuery({
    queryKey: ["home-feed", "handles", owners],
    queryFn: ({ signal }) => loadAccountHandles(owners, signal),
    enabled: owners.length > 0,
    retry: false,
    staleTime: 60_000,
  });
  const allItems = useMemo(() => clips.map(item => {
    const handle = item.ownerId && handles?.get(item.ownerId);
    return handle ? { ...item, accountHandle: handle, handle: "@" + handle } : item;
  }), [clips, handles]);
  const { data: selectedEpisodes = [] } = useQuery({
    queryKey: ["search-selected-project", selectedVideo.project],
    queryFn: () => selectedVideo.project ? loadProjectEpisodes(selectedVideo.project) : Promise.resolve([]),
    enabled: !!selectedVideo.video && !!selectedVideo.project,
    staleTime: 60_000,
  });
  // Videos YouTube refuses to play outside its own site (age limits, embedding
  // off) are dropped from the feed instead of showing an error card.
  const [unplayable, setUnplayable] = useState<Record<string, true>>({});
  // Personalised order: interests + behaviour snapshot taken once per visit so
  // the feed never reshuffles under the clip that is playing.
  const [interests, setInterests] = useState<FeedInterests | null>(null);
  const [showInterests, setShowInterests] = useState(false);
  const [signalsSnap] = useState(() => readLocalSignals());
  // Never auto-open the interest picker here: the feed must play immediately.
  // Picking happens at sign-up and from Profile; "Tune feed" stays on demand.
  useEffect(() => {
    const local = readLocalInterests();
    setInterests(local);
    if (!user) return;
    loadFeedInterests()
      .then((remote) => {
        if (remote) { setInterests(remote); writeLocalInterests(remote.tags); }
      })
      .catch(() => undefined);
  }, [user]);
  const saveInterests = (tags: string[]) => {
    setInterests(writeLocalInterests(tags));
    setShowInterests(false);
    if (user) void saveFeedInterests({ data: { tags } }).catch(() => undefined);
  };
  const items = useMemo(
    () => {
      const selected = allItems.find((item) => matchesSharedVideo(item, selectedVideo.video)) ?? selectedEpisodes.find((item) => matchesSharedVideo(item, selectedVideo.video));
      const pool = selected && !allItems.some((item) => item.id === selected.id) ? [...allItems, selected] : allItems;
      const ranked = rankFeedForViewer(pool.filter((i) => !unplayable[i.id]), { interests, signals: signalsSnap });
      // An explicit Search choice stays visible while account interests load;
      // every other clip retains the normal recommendation order.
      return selected && !unplayable[selected.id] ? [selected, ...ranked.filter((item) => item.id !== selected.id)] : ranked;
    },
    [allItems, unplayable, interests, signalsSnap, selectedEpisodes, selectedVideo.video],
  );




  // Newly mined VISUAL_CONTENT shows up instantly, without a page reload.
  useEffect(() => {
    let timer: ReturnType<typeof setTimeout> | undefined;
    const refresh = () => {
      if (timer !== undefined) return;
      timer = setTimeout(() => {
        timer = undefined;
        void queryClient.invalidateQueries({ queryKey: ["home-feed"], exact: true }, { cancelRefetch: false });
      }, 1500);
    };
    const channel = supabase
      .channel("home-feed-live")
      .on("postgres_changes", { event: "*", schema: "public", table: "project_content" }, refresh)
      .on("postgres_changes", { event: "*", schema: "public", table: "projects" }, refresh)
      .subscribe();
    return () => {
      clearTimeout(timer);
      void supabase.removeChannel(channel);
    };
  }, [queryClient]);

  const [muted, setMuted] = useState(true);

  const [slot, setActive] = useState(0);
  const {active,start,end}=feedWindow(items.length,slot);
  const viewport=useRef<HTMLElement>(null);
  const goToVideo = useCallback((index: number) => {
    const el = viewport.current;
    if (!el || index < 0 || index >= items.length) return;
    el.scrollTo({ top: index * el.clientHeight, behavior: "instant" });
    setActive(index);
  }, [items.length]);

  const [saveData,setSaveData]=useState(true);
  useEffect(()=>{
    const connection=(navigator as Navigator & {connection?:{saveData?:boolean;effectiveType?:string}}).connection;
    setSaveData(!!connection?.saveData||!!connection?.effectiveType?.includes("2g"));
  },[]);
  const openedSearchVideo = useRef("");
  useEffect(() => {
    const video = selectedVideo.video;
    if (!video) { openedSearchVideo.current = ""; return; }
    if (isLoading) return;
    if (openedSearchVideo.current === video) return;
    const index = items.findIndex((item) => matchesSharedVideo(item, video));
    if (index < 0) return;
    const frame = requestAnimationFrame(() => {
      const card = viewport.current;
      if (!card) return;
      openedSearchVideo.current = video;
      setActive(index);
      card.scrollTop = index * card.clientHeight;
    });
    return () => cancelAnimationFrame(frame);
  }, [items, selectedVideo.video, isLoading]);
  // Dwell time per clip feeds the ranker next visit (<3s = quick skip).
  useEffect(() => {
    const it = items[active];
    if (!it) return;
    const started = Date.now();
    return () => recordWatch(it.id, it.mindId ?? it.handle ?? it.creator, Date.now() - started);
  }, [active, items]);
  const [talk, setTalk] = useState<FeedItem | null>(null);
  const [linkedMind, setLinkedMind] = useState<string | null>(selectedVideo.mind ?? null);
  useEffect(() => { setLinkedMind(selectedVideo.mind ?? null); }, [selectedVideo.mind]);
  const [sharing, setSharing] = useState<FeedItem | null>(null);
  const [robot, setRobot] = useState<FeedItem | null>(null);
  const [feedback, setFeedback] = useState<FeedItem | null>(null);
  const [liked, setLiked] = useState<Record<string, boolean>>({});
  const [owned, setOwned] = useState<Record<string, boolean>>({});
  const [buying, setBuying] = useState<string | null>(null);
  const [planPicker, setPlanPicker] = useState<FeedItem | null>(null);
  // Creator identity opens its dedicated public page instead of a temporary feed popup.
  const openCreator = (item: FeedItem) => {
    if (item.accountHandle) void navigate({ to: "/u/$handle", params: { handle: item.accountHandle } });
    else if (item.projectId) void navigate({ to: "/project/$id", params: { id: item.projectId } });
    else if (item.personaId) void navigate({ to: "/persona/$id", params: { id: item.personaId } });
  };
  const [swapped, setSwapped] = useState<Record<string, FeedItem>>({});
  // Full episode lists per project, loaded straight from the database so a
  // 12-video project shows all 12 — the feed itself only holds a ranked slice.
  const [episodes, setEpisodes] = useState<Record<string, FeedItem[]>>({});
  const episodeLoads = useRef<Record<string, Promise<FeedItem[]>>>({});
  const ensureEpisodes = useCallback((projectId: string): Promise<FeedItem[]> => {
    const existing = episodeLoads.current[projectId];
    if (existing) return existing;
    const load = loadProjectEpisodes(projectId)
      .then((list) => {
        setEpisodes((s) => ({ ...s, [projectId]: list }));
        return list;
      })
      .catch(() => {
        delete episodeLoads.current[projectId];
        return [] as FeedItem[];
      });
    episodeLoads.current[projectId] = load;
    return load;
  }, []);
  // Preload the series of the clip on screen so its "2 / 12" label is ready.
  useEffect(() => {
    const base = items[active];
    const shown = base ? swapped[base.id] ?? base : undefined;
    if (shown?.projectId) void ensureEpisodes(shown.projectId);
  }, [active, items, swapped, ensureEpisodes]);
  const swipeProject = useCallback(async (item: FeedItem, direction: "older" | "newer") => {
    if (!item.projectId) return;
    let projectVideos = await ensureEpisodes(item.projectId);
    if (!projectVideos.length) {
      projectVideos = items
        .filter((candidate) => candidate.projectId === item.projectId)
        .sort((a, b) => (a.sequenceIndex ?? 0) - (b.sequenceIndex ?? 0));
    }
    const current = projectVideos.findIndex((candidate) => candidate.id === item.id);
    const target = projectVideos[current + (direction === "newer" ? 1 : -1)];
    if (!target) {
      toast(direction === "newer" ? "No newer video in this project" : "No earlier video in this project");
      return;
    }
    // Swap the video in place so the vertical feed never jumps.
    setSwapped((s) => {
      const slot = Object.keys(s).find((k) => s[k]?.id === item.id) ?? item.id;
      return { ...s, [slot]: target };
    });
  }, [items, ensureEpisodes]);


  const refreshPurchases = useCallback(async () => {
    if (!user) {
      setOwned({});
      return;
    }
    const rows = await listPurchases().catch(() => []);
    setOwned(Object.fromEntries(rows.map((r) => [r.mind_id, true])));
  }, [user]);

  useEffect(() => {
    void refreshPurchases();
  }, [refreshPurchases]);

  const subscribe = async (item: FeedItem, plan: PlanLength = "month") => {
    if (!user) {
      toast.error(c.signIn);
      void navigate({ to: "/auth" });
      return;
    }
    const key = mindKey(item);
    setBuying(key);
    const { error } = await purchaseMind({ mindId: key, category: item.category, plan });
    setBuying(null);
    setPlanPicker(null);
    if (error) {
      toast.error(error.includes("Checkout is not connected") ? c.checkoutSoon : error);
      return;
    }
    await refreshPurchases();
    toast.success(`${c.subscribed} — ${item.creator}`);
  };

  /** Cancelling is always the viewer's own decision — nothing else changes. */
  const unsubscribe = async (item: FeedItem) => {
    const key = mindKey(item);
    setBuying(key);
    const { error } = await cancelMind(key);
    setBuying(null);
    if (error) {
      toast.error(error);
      return;
    }
    setOwned((s) => {
      const next = { ...s };
      delete next[key];
      return next;
    });
    toast.success(c.unsubscribed);
  };


  /** Paid minds ask for a length first; free minds subscribe straight away. */
  const onSubscribe = (item: FeedItem) => {
    const paid = (item.tiers ?? []).filter((t) => t.price > 0);
    if (paid.length) {
      setPlanPicker(item);
      return;
    }
    void subscribe(item, "month");
  };

  const runPrimary = (item: FeedItem) => {
    const action = primaryActionFor(item.category);
    if (action.capability === "robot") setRobot(item);
    else if (action.capability === "voice") setTalk(item);
    else void navigate({ to: "/profile" });
  };

  return (
    <div className="dark flex h-dvh flex-col overflow-hidden bg-black text-white">
      {/* No app label over the video — the feed stays clean. */}
      {showInterests && (
        <Suspense fallback={null}><InterestOnboardingModal
          initial={interests?.tags ?? []}
          onSave={saveInterests}
          onClose={() => {
            setShowInterests(false);
          }}
        /></Suspense>
      )}

      {team.length > 0 && !talk && !linkedMind && !sharing && (
        <div
          role="region"
          aria-label={c.teamTrayLabel}
          style={{ paddingTop: "max(0.375rem, env(safe-area-inset-top, 0px))" }}
          className="z-40 flex w-full shrink-0 items-center justify-between gap-1.5 border-b border-white/15 bg-zinc-950/95 px-2.5 pb-1.5 text-white backdrop-blur-md lg:fixed lg:left-1/2 lg:top-3.5 lg:w-auto lg:max-w-[calc(100vw-28rem)] lg:-translate-x-1/2 lg:rounded-full lg:border lg:px-2 lg:py-1 lg:pt-1 lg:shadow-2xl"
        >
          <div className="flex min-w-0 flex-1 items-center gap-1 overflow-x-auto [scrollbar-width:none]">
            {team.map((member) => (
              <span
                key={member.mindId}
                className="inline-flex shrink-0 items-center gap-1 rounded-full bg-white/10 py-0.5 pl-2 pr-1 text-[11px] font-medium"
              >
                <span className="max-w-[92px] truncate">{member.name}</span>
                <button
                  type="button"
                  aria-label={member.name}
                  onClick={() => setTeam((prev) => prev.filter((m) => m.mindId !== member.mindId))}
                  className="grid size-6 place-items-center rounded-full text-white/70 hover:bg-white/15 hover:text-white"
                >
                  <X className="size-3" />
                </button>
              </span>
            ))}
          </div>
          <button
            type="button"
            onClick={startTeam}
            className="inline-flex min-h-9 shrink-0 items-center gap-1 rounded-full bg-[oklch(0.87_0.12_192)] px-3 text-xs font-semibold text-zinc-950 hover:brightness-110"
          >
            <Users className="size-3.5" />
            <span>
              {c.teamStart} ({team.length})
            </span>
          </button>
        </div>
      )}

      <Viewport ref={viewport} style={{overflowAnchor:"none",height:"100%",flex:"1 1 0%",minHeight:0}} onScroll={({currentTarget:el})=>{
        if(el.clientHeight)setActive(feedWindow(items.length,Math.round(el.scrollTop/el.clientHeight)).active);
      }}>
        {items.length === 0 && (
          <HomeFeedStatus
            error={feedError}
            state={isFetching ? "loading" : isError ? "error" : "empty"}
            onRetry={() => {
              setUnplayable({});
              void refetch();
            }}
          />
        )}
        {start>0 && <div aria-hidden style={{height:start*100+"%"}} />}
        {items.slice(start,end).map((base, offset) => {
          const i=start+offset;
          const item = swapped[base.id] ?? base;
          return (
            <FeedCard
              View={Card}
              desktopFeed={Card === FeedDesktop ? {
                total: items.length,
                goTo: goToVideo,
                upcoming: active === i ? items.slice(i + 1, i + 4).map(next => swapped[next.id] ?? next) : [],
              } : undefined}
              key={`${base.id}:${item.id}`}
              item={item}
              muted={muted}
              onMute={() => setMuted((m) => !m)}
              index={i}
              preload={preloadFor(active===i,active+1===i,saveData)}
              // The Mind chat can play its own source clips, so the feed pauses while it is open.
              isActive={active === i && !talk && !linkedMind}
              // Only the current clip and its immediate neighbours load a player;
              // mounting every video at once is what made the feed stutter.
              near={Math.abs(active - i) <= 1}
              liked={!!liked[item.id]}
              inTeam={!!item.mindId && team.some((m) => m.mindId === item.mindId)}
              purchased={!!owned[mindKey(item)]}
              buying={buying === mindKey(item)}
              onLike={() => setLiked((s) => ({ ...s, [item.id]: !s[item.id] }))}
              onAddToTeam={() => toggleTeam(item)}
              onBuy={() => onSubscribe(item)}
              onPrimary={() => runPrimary(item)}
              onCancel={() => void unsubscribe(item)}
              onTalk={() => setTalk(item)}
              onShare={() => setSharing(item)}
              onRobot={() => setRobot(item)}
              onBlocked={() => setUnplayable((s) => ({ ...s, [item.id]: true }))}
              onFeedback={() => setFeedback(item)}
              onCreator={() => openCreator(item)}
              onProjectSwipe={(direction) => void swipeProject(item, direction)}
              onSelectEpisode={(targetIndex) => {
                const list = item.projectId ? episodes[item.projectId] : undefined;
                const target = selectProjectEpisode(list ?? [], item.projectId, targetIndex);
                if (!target || target.id === item.id) return;
                // Use the stable vertical slot, including after repeated episode jumps.
                setSwapped((state) => ({ ...state, [base.id]: target }));
              }}
              episode={(() => {
                const list = item.projectId ? episodes[item.projectId] : undefined;
                const at = list ? list.findIndex((v) => v.id === item.id) : -1;
                return list && at >= 0 && list.length > 1
                  ? { index: at + 1, total: list.length }
                  : undefined;
              })()}
            />
          );
        })}
        {end<items.length && <div aria-hidden style={{height:(items.length-end)*100+"%"}} />}
      </Viewport>

      {sharing && <Suspense fallback={null}><ShareSheet
        open={!!sharing}
        onClose={() => setSharing(null)}
        onTuneFeed={() => setShowInterests(true)}
        title={sharing ? `${sharing.creator} — ${sharing.title}` : ""}
        content={sharing ? { kind: "video", id: sharing.contentId || sharing.id, title: sharing.title, creator: sharing.creator, image: sharing.poster, handle: sharing.handle, topics: sharing.tags, mindId: sharing.mindId, projectId: sharing.projectId, projectTitle: sharing.projectTitle, personaId: sharing.personaId, url: "/" } : undefined}
        url="/"
      /></Suspense>}

      {(talk||linkedMind) && <Suspense fallback={null}><TalkToMindModal
        open={!!talk || !!linkedMind}
        onClose={() => { setTalk(null); setLinkedMind(null); }}
        mindId={talk?.mindId ?? linkedMind}
        mindName={talk?.creator ?? selectedVideo.name ?? ""}
        onReview={talk ? () => { const t = talk; setTalk(null); setFeedback(t); } : undefined}
        onAddToTeam={(talk?.mindId ?? linkedMind) ? () => {
          const targetId = talk?.mindId ?? linkedMind;
          setTalk(null);
          setLinkedMind(null);
          if (targetId) void navigate({ to: "/chats/assistant", search: { mindId: targetId } });
        } : undefined}
      /></Suspense>}
      {planPicker && (
        <div className="fixed inset-0 lg:left-60 z-[85] flex items-end justify-center bg-black/70 sm:items-center sm:p-4">
          <div className="w-full max-w-md rounded-t-2xl bg-background p-4 sm:rounded-2xl">
            <div className="mb-3 flex items-center gap-3">
              <h2 className="min-w-0 flex-1 truncate text-sm font-semibold text-foreground">{c.chooseLength}</h2>
              <button
                type="button" className="grid size-11 place-items-center"
                aria-label={lang === "mn" ? "Хаах" : lang === "ko" ? "닫기" : "Close"}
                onClick={() => setPlanPicker(null)}
              >
                <X className="h-5 w-5 text-foreground" />
              </button>
            </div>
            <div className="grid gap-2">
              {(planPicker.tiers ?? []).map((tier) => (
                <button
                  key={tier.length}
                  type="button"
                  disabled={buying === mindKey(planPicker)}
                  onClick={() => void subscribe(planPicker, tier.length)}
                  className="flex items-center gap-3 rounded-xl border border-border bg-card px-4 py-3 text-left transition-colors hover:border-primary disabled:opacity-60"
                >
                  <span className="min-w-0 flex-1">
                    <span className="block text-sm font-semibold text-foreground">{c.lengths[tier.length]}</span>
                    {tier.length === "lifetime" && (
                      <span className="block text-xs text-muted-foreground">{c.lifetimeNote}</span>
                    )}
                  </span>
                  <span className="font-mono text-sm font-semibold text-primary">
                    {tier.price > 0 ? formatMoney(tier.price, planPicker.currency) : c.free}
                  </span>
                </button>
              ))}
            </div>
            <p className="mt-3 text-xs leading-relaxed text-muted-foreground">{c.checkoutSoon}</p>
          </div>
        </div>
      )}

      {robot && <Suspense fallback={null}><RobotSyncModal open={!!robot} onClose={() => setRobot(null)} item={robot} /></Suspense>}
      {feedback && (
        <div className="fixed inset-0 lg:left-60 z-[80] flex items-end justify-center bg-black/70 sm:items-center sm:p-4">
          <div className="max-h-[85vh] w-full max-w-lg overflow-y-auto rounded-t-2xl bg-background p-4 sm:rounded-2xl">
            <div className="mb-3 flex items-center gap-3">
              <h2 className="min-w-0 flex-1 truncate text-sm font-semibold text-foreground">{feedback.title}</h2>
              <button
                type="button" className="grid size-11 place-items-center"
                aria-label={lang === "mn" ? "Хаах" : lang === "ko" ? "닫기" : "Close"}
                onClick={() => setFeedback(null)}
              >
                <X className="h-5 w-5 text-foreground" />
              </button>
            </div>
            <Suspense fallback={null}><MindFeedback mindId={mindKey(feedback)} lang={lang} purchased={!!owned[mindKey(feedback)]} /></Suspense>
          </div>
        </div>
      )}
    </div>
  );
}

type FeedCardProps = {
  desktopFeed?: Pick<NonNullable<FeedViewProps["desktop"]>, "total" | "goTo" | "upcoming"> | undefined;
  item: FeedItem;
  muted: boolean;
  index: number;
  isActive: boolean;
  near: boolean;
  preload: "auto" | "metadata";
  liked: boolean;
  inTeam: boolean;
  purchased: boolean;
  buying: boolean;
  onLike: () => void;
  onAddToTeam: () => void;
  onBuy: () => void;
  onPrimary: () => void;
  onCancel: () => void;
  onMute: () => void;
  onTalk: () => void;
  onShare: () => void;
  onRobot: () => void;
  onBlocked: () => void;
  onFeedback: () => void;
  onCreator: () => void;
  onProjectSwipe: (direction: "older" | "newer") => void;
  onSelectEpisode: (index: number) => void;
  /** Position inside the project series, e.g. 2 of 12. */
  episode?: { index: number; total: number } | undefined;
};

function FeedCard({
  View,
  ...props
}: FeedCardProps & { View: React.ComponentType<FeedViewProps> }) {
  const view = useFeedCard(props);
  return <View {...view} />;
}

function useFeedCard({
  desktopFeed,
  item,
  muted,
  index,
  isActive,
  near,
  preload,
  liked,
  inTeam,
  purchased,
  buying,
  onLike,
  onAddToTeam,
  onBuy,
  onPrimary,
  onCancel,
  onMute,
  onTalk,
  onShare,
  onRobot,
  onBlocked,
  onFeedback,
  onCreator,
  onProjectSwipe,
  onSelectEpisode,
  episode,
}: FeedCardProps): FeedViewProps {
  const ref = useRef<HTMLElement>(null);
  const infoRef = useRef<HTMLDivElement>(null);
  const videoRef = useRef<HTMLVideoElement>(null);
  /** The player frame itself — used for rotate-to-fullscreen on wide videos. */
  const stageRef = useRef<HTMLDivElement>(null);
  const [paused, setPaused] = useState(false);
  const [now, setNow] = useState(0);
  const [duration, setDuration] = useState(0);
  // Single active iframe rule: only the card that is mostly on screen
  // (>65% visible) mounts a YouTube player; all others show a still image.
  const [inView, setInView] = useState(false);
  useEffect(() => {
    const el = ref.current;
    if (!el || typeof IntersectionObserver === "undefined" || !item.youtubeId) return;
    const io = new IntersectionObserver(
      ([entry]) => setInView(!!entry && entry.intersectionRatio > 0.65),
      { threshold: [0, 0.65, 1] },
    );
    io.observe(el);
    return () => io.disconnect();
  }, [item.youtubeId]);
  const [captions, setCaptions] = useState(true);
  const [subtitleSize, setSubtitleSize] = useState(18);
  const [subtitlePosition, setSubtitlePosition] = useState(desktopFeed ? 8 : 38);
  const [subtitleOffset, setSubtitleOffset] = useState(0);
  const [expanded, setExpanded] = useState(false);
  // Subtitle + voice language are the viewer's own choice for this player and
  // stay on the device; they are deliberately independent of the app language.
  // "app" (default) follows the top language button; the viewer can still pin
  // another language or the original wording for this device.
  const [subtitleLang, setSubtitleLang] = useState<LangCode | "source" | "app">(() =>
    readPref("evermind:subtitle-lang2", "app"),
  );
  const [voiceLang, setVoiceLang] = useState<LangCode>(() => readPref("evermind:voice-lang", "en"));
  const [speakOn, setSpeakOn] = useState(false);
  const [speaking, setSpeaking] = useState(false);
  const [voiceBlocked, setVoiceBlocked] = useState<string | null>(null);
  const swipeStart = useRef<{ x: number; y: number } | null>(null);
  // Lets the viewer jump to any moment of the video by dragging the bar.
  const ytSeek = useRef<((seconds: number) => void) | null>(null);
  const setYtSeek = useCallback((fn: ((seconds: number) => void) | null) => {
    ytSeek.current = fn;
  }, []);
  const seekTo = useCallback((seconds: number) => {
    setNow(seconds);
    if (videoRef.current) videoRef.current.currentTime = seconds;
    ytSeek.current?.(seconds);
  }, []);

  // Subtitles and mined moments are large; fetch them only for the clip on
  // screen (and keep them cached so scrolling back is instant).
  const { data: tracks } = useQuery({
    queryKey: ["feed-tracks", item.contentId],
    queryFn: () => loadFeedTracks(item.contentId!),
    enabled: !!item.contentId && isActive,
    retry: false,
    staleTime: 10 * 60_000,
    gcTime: 30 * 60_000,
  });
  const transcript = tracks?.transcript ?? item.transcript;
  const timeline = tracks?.timeline ?? item.timeline;
  const emotionTimeline = tracks?.emotion_timeline ?? item.emotionTimeline;

  const { lang } = useLang();
  const c = pickCopy(FEED_COPY, lang);
  const vc = pickCopy(VOICE_COPY, lang);
  const shownTitle = useDisplayText(item.title);
  const shownDescription = useDisplayText(item.description);
  const shownTags = useDisplayTexts(item.tags);
  // Translating every mined label of every card at once flooded the app with
  // requests — only the visible card needs translated moment labels.
  const shownMarks = useDisplayTexts(isActive ? (timeline ?? []).map((m) => m.label) : []);
  const shownEmotions = useDisplayTexts(
    isActive ? (emotionTimeline ?? []).map((m) => m.emotion ?? m.label) : [],
  );

  const caps = capabilitiesFor(item.category);
  const primary = primaryActionFor(item.category);
  const shownPrimary = useDisplayText(primary.en);
  const has = (c: Capability) => caps.includes(c);
  const activeMark = markAt(timeline, now);
  const activeEmotion = markAt(emotionTimeline, now);
  const timedCues = useMemo(() => buildCues(transcript, duration), [transcript, duration]);
  const activeSubtitle = cueAt(timedCues, now + subtitleOffset);
  // Subtitles follow the chosen language too. The whole line list of the visible
  // card is translated ahead of time so lines never lag behind the speech.
  // Only the line on screen and the next few are asked for — queueing every
  // line of a long video put the current line hundreds of places back, so it
  // stayed in the original language until the whole video had been translated.
  const activeIdxForWindow = activeSubtitle ? timedCues.indexOf(activeSubtitle) : 0;
  const windowStart = Math.max(0, activeIdxForWindow - 1);
  const cueTexts = useMemo(
    () =>
      isActive
        ? timedCues.map((cue, i) => (i >= windowStart && i < windowStart + 12 ? cue.speech : null))
        : [],
    [isActive, timedCues, windowStart],
  );
  // "source" keeps the mined wording; any other choice runs through the same
  // cached translation path the rest of the app uses (the Translating job in
  // the API Manager, with its automatic key switching).
  const activeCueIndex = activeSubtitle ? timedCues.indexOf(activeSubtitle) : -1;
  // Only the lines just ahead of playback are translated, in batches.
  const shownCues = useScreenTranslations(cueTexts, subtitleLang === "app" ? lang : subtitleLang, activeCueIndex);
  const shownSubtitle =
    activeCueIndex >= 0 ? (shownCues[activeCueIndex] ?? activeSubtitle?.speech ?? "") : "";
  // Spoken lines can be in a different language than the written ones.
  const spokenCues = useDisplayTextsIn(speakOn ? cueTexts : [], voiceLang);

  // One speaker per card. It speaks the line on screen, prepares the next one
  // while that plays, and stops the moment the picture moves on or pauses.
  const dubRef = useRef<LiveDub | null>(null);
  const cueIndexRef = useRef(activeCueIndex);
  cueIndexRef.current = activeCueIndex;
  useEffect(() => {
    if (!speakOn || !item.mindId || !isActive) return;
    const dub = createLiveDub({
      mindId: item.mindId,
      lang: voiceLang,
      onSpeaking: setSpeaking,
      onFailure: (failure) => {
        setSpeakOn(false);
        setSpeaking(false);
        setVoiceBlocked(failure.message);
        toast.error(failure.message);
      },
      stillCurrent: (id) => id === String(cueIndexRef.current),
    });
    dubRef.current = dub;
    // Native video: pause/seek/unload cancel the voice queue immediately.
    const unbind = bindDubToMedia(dub, videoRef.current);
    return () => {
      unbind();
      dub.dispose();
      dubRef.current = null;
      setSpeaking(false);
    };
  }, [speakOn, voiceLang, isActive, item.mindId]);

  useEffect(() => {
    const dub = dubRef.current;
    if (!dub) return;
    if (paused || activeCueIndex < 0) {
      dub.stop();
      return;
    }
    const line = spokenCues[activeCueIndex];
    if (line) dub.speak(String(activeCueIndex), line);
    const next = spokenCues[activeCueIndex + 1];
    if (next) dub.prefetch(next);
  }, [activeCueIndex, paused, spokenCues]);



  const playback=usePlayback(videoRef,isActive&&!paused,item.src);

  // Uploaded clips get the same ducking the YouTube player does.
  useEffect(() => {
    if (videoRef.current) videoRef.current.volume = speaking ? 0.18 : 1;
  }, [speaking]);

  const toggle = useCallback(() => setPaused((p) => !p), []);
  const locked = () => toast.error(c.locked);
  // Wide (16:9) clips leave black space above and below on a phone — the title
  // and the subtitles go there so nothing ever covers the picture.
  const isLandscape = !!(item.youtubeId || item.embedUrl);

  const chrome = useChromeVisible();
  const [controlsHost, setControlsHost] = useState<HTMLDivElement | null>(null);

  // Caption expansion and long creator names must also move subtitles clear.
  useEffect(() => {
    const info = infoRef.current;
    const card = ref.current;
    if (!info || !card || typeof ResizeObserver === "undefined") return;
    const measure = () => card.style.setProperty("--feed-info-height", `${info.offsetHeight}px`);
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(info);
    return () => observer.disconnect();
  }, []);

  const beginSwipe = (event: React.PointerEvent<HTMLElement>) => {
    const target = event.target as HTMLElement;
    if (desktopFeed && !target.closest("[data-feed-stage]")) return;
    if (target.closest("button,input,select,a,[role='slider']")) return;
    swipeStart.current = { x: event.clientX, y: event.clientY };
  };
  const finishSwipe = (event: React.PointerEvent<HTMLElement>) => {
    const start = swipeStart.current;
    swipeStart.current = null;
    if (!start) return;
    const dx = event.clientX - start.x;
    const dy = event.clientY - start.y;
    if (Math.abs(dx) < 64 || Math.abs(dx) < Math.abs(dy) * 1.3) {
      // A plain tap (not a swipe) shows or hides the controls.
      if (Math.abs(dx) < 12 && Math.abs(dy) < 12) setChromeVisible(!chrome);
      return;
    }
    onProjectSwipe(dx > 0 ? "newer" : "older");
  };

  const actions: FeedAction[] = [
    {
      id: "mute",
      icon: muted ? VolumeX : Volume2,
      name: muted ? "Unmute" : "Mute",
      onClick: onMute,
    },
  ];
  if (transcript?.length) {
    actions.push({
      id: "captions",
      icon: Captions,
      name: "Subtitles",
      label: "CC",
      pressed: captions,
      settings: (
        <PopoverContent side="left" align="start" className="w-64 space-y-4">
          <label className="flex items-center justify-between text-xs">
            <span>Subtitles</span>
            <Switch
              checked={captions}
              onCheckedChange={setCaptions}
              aria-label="Subtitles on or off"
            />
          </label>
          <div>
            <div className="mb-2 flex items-center justify-between text-xs">
              <span>Subtitle size</span>
              <span>{subtitleSize}px</span>
            </div>
            <Slider
              min={14}
              max={30}
              step={1}
              value={[subtitleSize]}
              onValueChange={(value) => setSubtitleSize(value[0] ?? 18)}
              aria-label="Subtitle size"
            />
          </div>
          <div>
            <div className="mb-2 flex items-center justify-between text-xs">
              <span>Vertical position</span>
              <span>{subtitlePosition}%</span>
            </div>
            <Slider
              min={desktopFeed ? 3 : 18}
              max={72}
              step={1}
              value={[subtitlePosition]}
              onValueChange={(value) => setSubtitlePosition(value[0] ?? 38)}
              aria-label="Subtitle vertical position"
            />
          </div>
          <div>
            <div className="mb-2 flex items-center justify-between text-xs">
              <span>{lang === "mn" ? "Хугацаа" : lang === "ko" ? "타이밍" : "Timing"}</span>
              <span>
                {subtitleOffset > 0 ? "+" : ""}
                {subtitleOffset.toFixed(1)}s
              </span>
            </div>
            <Slider
              min={-10}
              max={10}
              step={0.5}
              value={[subtitleOffset]}
              onValueChange={(value) => setSubtitleOffset(value[0] ?? 0)}
              aria-label="Subtitle timing"
            />
          </div>
          <div className="space-y-2 border-t pt-3">
            <span className="text-xs">{vc.subtitleLang}</span>
            <Select
              value={subtitleLang}
              onValueChange={(value) => {
                setSubtitleLang(value as LangCode | "source" | "app");
                writePref("evermind:subtitle-lang2", value);
              }}
            >
              <SelectTrigger className="h-11 text-xs">
                <SelectValue />
              </SelectTrigger>
              <SelectContent className="max-h-64">
                <SelectItem value="app">
                  {lang === "mn"
                    ? "Апп-ын хэлээр"
                    : lang === "ko"
                      ? "앱 언어 따르기"
                      : "Follow app language"}
                </SelectItem>
                <SelectItem value="source">{vc.original}</SelectItem>
                {Object.entries(LANGUAGES).map(([code, meta]) => (
                  <SelectItem key={code} value={code}>
                    {meta.native}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
          <div className="space-y-2 border-t pt-3">
            <span className="text-xs">{vc.voiceLang}</span>
            <Select
              value={voiceLang}
              onValueChange={(value) => {
                setVoiceLang(value as LangCode);
                writePref("evermind:voice-lang", value);
                setVoiceBlocked(null);
              }}
            >
              <SelectTrigger className="h-11 text-xs">
                <SelectValue />
              </SelectTrigger>
              <SelectContent className="max-h-64">
                {Object.entries(LANGUAGES).map(([code, meta]) => (
                  <SelectItem key={code} value={code}>
                    {meta.native}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs">{vc.speak}</span>
              <Switch
                checked={speakOn}
                disabled={!item.mindId}
                onCheckedChange={(on) => {
                  setVoiceBlocked(null);
                  setSpeakOn(on);
                }}
                aria-label={vc.speak}
              />
            </div>
            <p className="text-[11px] leading-snug text-muted-foreground">
              {voiceBlocked ?? (item.mindId ? vc.speakNote : vc.noVoice)}
            </p>
          </div>
        </PopoverContent>
      ),
    });
  }
  const comment = lang === "mn" ? "Сэтгэгдэл" : lang === "ko" ? "댓글" : "Comment";
  const share = lang === "mn" ? "Хуваалцах" : lang === "ko" ? "공유" : "Share";
  actions.push(
    { id: "like", icon: Heart, name: c.like, label: c.like, pressed: liked, onClick: onLike },
    { id: "comment", icon: MessageSquare, name: comment, label: comment, onClick: onFeedback },
  );
  if (has("chat")) {
    actions.push({
      id: "chat",
      icon: MessageCircle,
      name: purchased ? c.textChat : c.previewChat,
      label: lang === "mn" ? "Чат" : lang === "ko" ? "채팅" : "Chat",
      onClick: onTalk,
    });
  }
  if (item.mindId) {
    actions.push({
      id: "team",
      icon: Users,
      name: inTeam ? c.inTeam : c.addToTeam,
      label: c.teamShort,
      pressed: inTeam,
      onClick: onAddToTeam,
    });
  }
  actions.push({ id: "share", icon: Share2, name: share, label: share, onClick: onShare });
  if (isActive && item.contentId) {
    actions.push({
      id: "save",
      item: {
        kind: "video",
        id: item.contentId,
        title: item.title,
        image: item.poster,
        ...(item.projectId ? { projectId: item.projectId } : {}),
      },
    });
  }
  if (has("robot") && purchased) {
    actions.push({ id: "robot", icon: Bot, name: c.robot, onClick: onRobot });
  }

  const nativeControls = chrome && isActive && item.src && !item.youtubeId && !item.embedUrl && playback.state === "idle" && (
    <button
      type="button"
      onClick={toggle}
      aria-label={paused ? "Play" : "Pause"}
      className={desktopFeed ? "grid size-11 place-items-center" : "absolute left-3 top-4 z-20 grid size-11 place-items-center rounded-full bg-black/40"}
    >
      {paused ? <Play /> : <Pause />}
    </button>
  );

  return {
    desktop: desktopFeed && {
      ...desktopFeed, index, active: isActive, lang, nativeControls,
      time: duration > 1 ? `${stamp(now)} / ${stamp(duration)}` : "",
    },
    card: {
      ref,
      id: `feed-card-${index}`,
      onPointerDown: beginSwipe,
      onPointerUp: finishSwipe,
      onPointerCancel: () => {
        swipeStart.current = null;
      },
    },
    wide: isLandscape,
    ...(isLandscape && near && item.poster ? { backdrop: item.poster } : {}),
    series: !!episode,
    chrome,
    controlsRef: setControlsHost,
    stageRef,
    infoRef,
    actions,
    subtitle: captions && activeSubtitle ? shownSubtitle || activeSubtitle.speech : null,
    subtitleSize,
    subtitlePosition,
    media: (
      <>
        {item.embedUrl && !item.youtubeId ? (
          isActive ? (
            <iframe
              src={item.embedUrl}
              title={item.title}
              allow="autoplay; encrypted-media; fullscreen; picture-in-picture"
              allowFullScreen
              className="absolute inset-0 h-full w-full border-0 bg-black"
            />
          ) : (
            <EntityImage
              kind="video"
              src={item.poster}
              name={item.title}
              imageClassName="md:object-contain"
            />
          )
        ) : item.youtubeId && isActive && inView ? (
          <YouTubeStage
            controlsHost={controlsHost}
            controlsVisible={chrome}
            videoId={item.youtubeId}
            active={isActive}
            muted={muted}
            paused={paused}
            duck={speaking}
            onTime={(seconds, total) => {
              setNow(seconds);
              if (total > 0) setDuration((d) => (Math.abs(d - total) > 1 ? total : d));
            }}
            onToggle={toggle}
            onSeekRef={setYtSeek}
            onBlocked={onBlocked}
            onPrev={item.projectId ? () => onProjectSwipe("older") : undefined}
            onNext={item.projectId ? () => onProjectSwipe("newer") : undefined}
          />
        ) : item.youtubeId ? (
          <div className="relative h-full w-full bg-black">
            <EntityImage
              kind="video"
              src={`https://i.ytimg.com/vi/${item.youtubeId}/hqdefault.jpg`}
              name={item.title}
              imageClassName="md:object-contain"
            />
            <div className="pointer-events-none absolute inset-0 flex items-center justify-center">
              <span className="flex h-16 w-16 items-center justify-center rounded-full bg-black/70 text-white">
                <Play className="h-7 w-7 fill-current" />
              </span>
            </div>
          </div>
        ) : item.src && near ? (
          <video
            ref={videoRef}
            preload={preload}
            {...playback.events}
            src={item.src}
            poster={item.poster}
            muted={muted}
            loop
            playsInline
            onTimeUpdate={(event) => setNow(event.currentTarget.currentTime)}
            onLoadedMetadata={(event) => setDuration(event.currentTarget.duration || 0)}
            data-feed-video
          />
        ) : (
          <EntityImage
            kind="video"
            src={item.poster}
            name={item.title}
            imageClassName="md:object-contain"
          />
        )}

        {chrome && isActive && !paused && item.src && !item.youtubeId && !item.embedUrl && (
          playback.state==="waiting" ? (
            <Loader2 role="status" aria-label={lang==="mn"?"Ачаалж байна":"Buffering"} className="pointer-events-none absolute inset-0 z-20 m-auto size-9 animate-spin text-white" />
          ) : playback.state!=="idle" && (
            <button type="button" onClick={playback.retry} className="absolute inset-0 z-20 m-auto flex h-12 w-fit items-center gap-2 rounded-full bg-black/80 px-5 text-sm font-semibold text-white">
              <Play className="size-5" />
              {playback.state==="blocked" ? (lang==="mn"?"Тоглуулах":lang==="ko"?"재생":"Play") : (lang==="mn"?"Дахин оролдох":lang==="ko"?"다시 시도":"Retry")}
            </button>
          )
        )}
        {!desktopFeed && nativeControls}
      </>
    ),
    markers:
      activeMark || activeEmotion ? (
        <>
          {activeMark && (
            <p className="line-clamp-2 rounded-xl bg-black/55 px-2.5 py-1.5 text-[11px] leading-snug backdrop-blur">
              <span className="mr-1.5 font-mono text-primary">{stamp(activeMark.t)}</span>
              {shownMarks[(timeline ?? []).indexOf(activeMark)] || activeMark.label}
            </p>
          )}
          {activeEmotion && (
            <span className="inline-flex shrink-0 items-center rounded-full bg-primary/25 px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wide text-primary backdrop-blur">
              {shownEmotions[(emotionTimeline ?? []).indexOf(activeEmotion)] ||
                activeEmotion.emotion ||
                activeEmotion.label}
            </span>
          )}
        </>
      ) : null,
    info: (
      <div className={desktopFeed ? "desk-details" : "feed-text-contrast space-y-1.5"}>
        {item.projectId && item.projectTitle && (
          <Link
            to="/project/$id"
            params={{ id: item.projectId }}
            className="pointer-events-auto inline-flex max-w-full min-w-0 items-center py-0.5 text-feed-ink"
          >
            <span className="inline-flex max-w-full min-w-0 items-center rounded-full border border-feed-ink/20 bg-feed-shade/45 px-2.5 py-0.5 text-[11px] font-semibold leading-tight text-feed-ink">
              <span className="min-w-0 truncate">#{item.projectTitle}</span>
            </span>
          </Link>
        )}
        <div className="flex min-w-0 flex-wrap items-center justify-between gap-2">
          <Button
            variant="ghost"
            type="button"
            onClick={onCreator}
            className="pointer-events-auto h-auto min-w-0 flex-1 justify-start gap-2 p-0 text-left hover:bg-transparent hover:text-feed-ink"
            aria-label={item.creator}
          >
            <EntityImage
              kind={item.personaId ? "persona" : "user"}
              entityId={item.personaId || item.ownerId}
              src={item.avatarUrl}
              name={item.creator}
              className="h-9 w-9 shrink-0 rounded-full text-xs font-semibold"
            />

            <span className="min-w-0 text-feed-ink">
              <span className="block truncate text-sm font-semibold leading-tight">{item.creator}</span>
              <span className="block truncate text-[11px] leading-tight text-feed-muted">{item.handle}</span>
            </span>
          </Button>
          <Button
            variant="ghost"
            type="button"
            onClick={purchased ? onCancel : onBuy}
            title={purchased ? c.cancelSub : undefined}
            disabled={buying}
            className={`pointer-events-auto h-11 w-fit max-w-full shrink-0 gap-1.5 rounded-full px-3.5 text-[11px] font-semibold disabled:opacity-60 ${
              purchased
                ? "border border-feed-ink/40 bg-feed-shade/30 text-feed-ink hover:bg-feed-shade/50 hover:text-feed-ink"
                : "bg-feed-ink text-feed-canvas hover:bg-feed-ink/90 hover:text-feed-canvas [text-shadow:none]"
            }`}
          >
            {buying && <Loader2 className="h-3 w-3 animate-spin" />}
            {purchased
              ? c.subscribed
              : item.price > 0
                ? `${c.buy} · ${formatMoney(item.price, item.currency)}`
                : c.free}
          </Button>
        </div>
        <Button
          variant="ghost"
          type="button"
          onClick={() => setExpanded((v) => !v)}
          className="pointer-events-auto block h-auto max-h-[22dvh] w-full overflow-y-auto whitespace-normal p-0 text-left hover:bg-transparent hover:text-feed-ink"
          aria-expanded={expanded}
        >
          <p className={`break-words text-sm font-medium leading-snug ${expanded ? "" : "line-clamp-2"}`}>
            {episode && (
              <span className="mr-1.5 inline-block rounded bg-feed-ink/15 px-1.5 py-0.5 align-middle text-[10px] font-semibold tabular-nums">
                {episode.index}/{episode.total}
              </span>
            )}
            {shownTitle}
          </p>
          {expanded && (
            <>
              <p className="mt-1 line-clamp-3 break-words text-xs text-feed-muted">
                {shownDescription}
              </p>
              <div className="mt-2 flex flex-wrap gap-1.5">
                {item.tags.slice(0, 3).map((tag, ti) => (
                  <span
                    key={tag}
                    className="max-w-full truncate rounded-full bg-feed-ink/10 px-2 py-0.5 text-[10px] text-feed-muted"
                  >
                    #{shownTags[ti] || tag}
                  </span>
                ))}
              </div>
            </>
          )}
          {!expanded && (shownDescription || item.tags.length > 0) && (
            <span className="mt-0.5 inline-block text-[11px] font-medium text-feed-muted">
              {lang === "mn" ? "Дэлгэрэнгүй" : lang === "ko" ? "더 보기" : "More"}
            </span>
          )}
        </Button>
      </div>
    ),
    episodes:
      chrome && isActive && episode ? (
        <EpisodeIndicatorDots
          current={episode.index}
          total={episode.total}
          lang={lang}
          onSelect={onSelectEpisode}
        />
      ) : null,
    seek:
      duration > 1 ? (
        <input
          type="range"
          min={0}
          max={Math.round(duration)}
          step={1}
          value={Math.min(Math.round(now), Math.round(duration))}
          onChange={(e) => seekTo(Number(e.target.value))}
          aria-label={
            lang === "mn" ? "Бичлэгийн байрлал" : lang === "ko" ? "영상 위치" : "Video position"
          }
          className="pointer-events-auto block h-11 w-full cursor-pointer accent-primary"
        />
      ) : null,
  };
}
