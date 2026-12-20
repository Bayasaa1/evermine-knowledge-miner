import { otherVideo } from "@/lib/import-sources";
import { cleanHandle } from "@/lib/handle";
/**
 * Global Home Feed: the TikTok/Reels-style content stream. Seeded from the
 * public Mind marketplace, plus everything the signed-in creator publishes
 * from their own dashboard (stored device-locally, scoped to the account).
 */
import { MINDS } from "./minds";
import { idbGet, idbSet, STORES } from "./store";
import { scopedKey } from "./user-scope";
import {
  getPublicContentTracks,
  listPublicVisualContentLight,
  listProjectEpisodesLight,
  type PublicFeedRow,
  type SubtitleCue,
  type TimelineMark,
} from "./projects";

import { normalizeTiers, offeredTiers, type PlanLength } from "./subscription";

import type { CreationCategory } from "./creation-category";

export type FeedItem = {
  id: string;
  /** project_content row id, used to lazily load subtitles for this clip. */
  contentId?: string;

  /** Marketplace mind this clip belongs to, when it is a published Mind. */
  mindId: string | null;
  creator: string;
  handle: string;
  /** Real public account username, when the owner has chosen one. */
  accountHandle?: string;
  /** Persona / creator avatar shown on the feed card. */
  avatarUrl?: string | null;
  title: string;
  description: string;
  category: CreationCategory;
  /** Video source; when absent the poster is shown as a still. */
  src: string | null;
  /** YouTube video id — rendered with the YouTube Iframe player, no hosting cost. */
  youtubeId?: string | null;
  /** Bilibili / VK / Rutube player for clips hosted outside YouTube. */
  embedUrl?: string | null;
  /** Mined knowledge moments aligned to playback time. */
  timeline?: TimelineMark[];
  /** Mined emotion tags aligned to playback time. */
  emotionTimeline?: TimelineMark[];
  /** Verbatim mined subtitles aligned to playback time. */
  transcript?: SubtitleCue[];
  poster: string;
  tags: string[];
  /** Base subscription price set by the creator. 0 = free. */
  price: number;
  currency: string;
  /** Subscription lengths this creator offers (1 month / 3 months / 1 year / lifetime). */
  tiers?: Array<{ length: PlanLength; price: number }>;
  /** Robot deployment token, when a Robot Brain package was published. */
  deployToken?: string;
  publishedAt: string;
  /** Account that owns the clip — used only to mix creators in the feed. */
  ownerId?: string | null;
  projectId?: string;
  projectTitle?: string;
  personaId?: string | null;
  /** 'youtube' | 'native_upload' | 'camera_record'. Native clips get a small ranking boost. */
  sourceType?: string | null;
  sequenceIndex?: number;
  viewCount?: number;
};

const FEED_KEY = () => scopedKey("publishedFeed");


/** Marketplace minds rendered as feed clips. */
export function marketplaceFeed(): FeedItem[] {
  return MINDS.flatMap((mind) =>
    mind.clips.map((clip, i) => ({
      id: `${mind.id}:${clip.id}`,
      mindId: mind.id,
      creator: mind.name,
      handle: `@${mind.shortName.toLowerCase().replace(/\s+/g, "")}`,
      title: i === 0 ? mind.highlight : clip.label,
      description: clip.quote,
      category: "knowledge" as CreationCategory,
      src: clip.src,
      poster: clip.poster,
      tags: mind.tags,
      price: mind.hourly,
      currency: "USD",
      publishedAt: "2026-01-01T00:00:00.000Z",
    })),
  );
}

export async function listPublished(): Promise<FeedItem[]> {
  const raw = await idbGet<FeedItem[]>(STORES.SETTINGS, FEED_KEY());
  return Array.isArray(raw) ? raw : [];
}

/** Publishes a mined mind onto the global home feed. Newest first. */
export async function publishToFeed(item: Omit<FeedItem, "publishedAt">): Promise<FeedItem[]> {
  const existing = await listPublished();
  const next: FeedItem = { ...item, publishedAt: new Date().toISOString() };
  const merged = [next, ...existing.filter((f) => f.id !== next.id)].slice(0, 50);
  await idbSet(STORES.SETTINGS, FEED_KEY(), merged);
  return merged;
}

export async function removeFromFeed(id: string): Promise<FeedItem[]> {
  const rest = (await listPublished()).filter((f) => f.id !== id);
  await idbSet(STORES.SETTINGS, FEED_KEY(), rest);
  return rest;
}

/** Playable YouTube clips published inside public Projects. */
export async function projectFeed(signal?: AbortSignal): Promise<FeedItem[]> {
  return rowsToFeedItems(await listPublicVisualContentLight(undefined, signal));
}

/** All episodes of one project, sorted by the creator's sequence — not limited by the feed size. */
export async function loadProjectEpisodes(projectId: string): Promise<FeedItem[]> {
  return rowsToFeedItems(await listProjectEpisodesLight(projectId)).sort(
    (a, b) => (a.sequenceIndex ?? 0) - (b.sequenceIndex ?? 0),
  );
}

function rowsToFeedItems(rows: PublicFeedRow[]): FeedItem[] {
  return rows
    .filter((row) => row.youtube_id || otherVideo(row.source_url))
    .map((row) => {
      const other = row.youtube_id ? null : otherVideo(row.source_url);
      const raw = (row.project?.plan_tiers ?? null) as Record<string, unknown> | null;
      // A creator selling access marks plan_tiers.enabled; otherwise the mind is free.
      const tiers = raw?.['enabled'] === true ? offeredTiers(normalizeTiers(raw)) : [];
      const cheapest = tiers.length ? Math.min(...tiers.map((t) => t.price)) : null;
      return {
      id: `project:${row.id}`,
      contentId: row.id,
      mindId: `project:${row.project_id}`,
      creator: (row.project?.creator_name || "").trim() || "Creator",
      avatarUrl: row.project?.creator_avatar_url ?? null,
      ...(row.project?.account_handle ? { accountHandle: row.project.account_handle } : {}),
      // Use the public account username for profile links; older rows retain a readable label.
      handle: row.project?.account_handle ? `@${row.project.account_handle}` : cleanHandle(row.project?.creator_name),
      title: row.title,
      description: row.description,
      category: (row.category ?? "knowledge") as CreationCategory,
      src: other?.platform === "direct" ? other.url : null,
      youtubeId: row.youtube_id || null,
      sourceType: (row as { source_type?: string | null }).source_type ?? "youtube",
      embedUrl: other?.embedUrl ?? null,
      poster: row.youtube_id ? `https://i.ytimg.com/vi/${row.youtube_id}/hqdefault.jpg` : "",
      tags: row.tags,
      price: cheapest ?? Number(row.project?.price ?? 0),
      currency: (raw?.['currency'] as string | undefined) || row.project?.currency || "USD",
      tiers,
      publishedAt: row.created_at,
      ownerId: (row.project as { user_id?: string } | null)?.user_id ?? null,
      projectId: row.project_id,
      projectTitle: row.project?.title || row.title,
      personaId: row.project?.persona_id ?? null,
      sequenceIndex: row.sequence_index,
      viewCount: row.view_count,
      };
    });
}

/** Subtitles + mined moments for the clip currently on screen. */
export async function loadFeedTracks(contentId: string) {
  return getPublicContentTracks(contentId);
}

/**
 * Full home feed. The database is the single source of truth: only published
 * project videos that still exist are shown. Deleting a video removes it from
 * the feed immediately — no device-local copies, no demo filler.
 */
export async function loadFeed(signal?: AbortSignal): Promise<FeedItem[]> {
  const rows = await projectFeed(signal);
  // One card per video: repeated minings of the same source collapse into the
  // newest one instead of stacking duplicates in the feed.
  const seen = new Set<string>();
  const unique = rows.filter((item) => {
    const key = item.youtubeId ?? item.id;
    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  });
  // Transparent, zero-credit ranking: popularity, freshness, mined-card
  // completeness, then creator diversity. No AI is called for recommendations.
  const now = Date.now();
  const score = (item: FeedItem) => {
    const ageDays = Math.max(0, (now - new Date(item.publishedAt).getTime()) / 86_400_000);
    const popularity = Math.log2(1 + Math.max(0, item.viewCount ?? 0)) * 2;
    const freshness = 10 / (1 + ageDays / 21);
    const quality = Math.min(3, item.tags.length * 0.35) + (item.description.trim() ? 1 : 0);
    // Stable exploration prevents an upload-date conveyor belt and gives new,
    // unseen creators a fair chance without making the feed jump on refresh.
    const discovery = [...item.id].reduce((sum, char) => (sum * 31 + char.charCodeAt(0)) % 997, 7) / 249.25;
    return popularity + freshness + quality + discovery;
  };
  unique.sort((a, b) => score(b) - score(a));

  // Mix creators after ranking so one account never occupies the whole feed.
  const byOwner = new Map<string, FeedItem[]>();
  for (const item of unique) {
    const owner = item.ownerId ?? item.creator;
    const list = byOwner.get(owner);
    if (list) list.push(item);
    else byOwner.set(owner, [item]);
  }
  const queues = [...byOwner.values()];
  const mixed: FeedItem[] = [];
  while (queues.some((q) => q.length)) {
    for (const q of queues) {
      const next = q.shift();
      if (next) mixed.push(next);
    }
  }
  return mixed;
}



// ---------------------------------------------------------------------------
// Reels-style personalised ranking. Deterministic and signal-based: never an
// AI call. Weights: interest 40%, engagement 25%, behaviour 20%, fresh 15%.
// ---------------------------------------------------------------------------
import { ALL_INTEREST_TAGS, type FeedInterests, type ViewerSignals } from "./feed-interests";

export type RankOptions = {
  interests?: FeedInterests | null;
  signals?: ViewerSignals | null;
  liked?: Record<string, boolean>;
  /** Max consecutive cards from one creator. */
  diversityCap?: number;
};

const creatorKeyOf = (i: FeedItem) => i.mindId ?? i.handle ?? i.creator;

function interestScore(item: FeedItem, interests?: FeedInterests | null): number {
  if (!interests?.tags.length) return 0;
  const hay = `${item.title} ${item.description} ${item.creator} ${item.handle} ${item.tags.join(" ")}`.toLowerCase();
  let hits = 0;
  for (const id of interests.tags) {
    const tag = ALL_INTEREST_TAGS.find((x) => x.id === id);
    if (tag?.keywords.some((k) => hay.includes(k))) hits += 1;
  }
  const kw = Math.min(1, hits / 2);
  const cat = interests.categories.includes(item.category) ? 1 : 0;
  return 0.6 * kw + 0.4 * cat;
}

function engagementScore(item: FeedItem, liked?: Record<string, boolean>): number {
  const richness = Math.min(1, ((item.timeline?.length ?? 0) + (item.transcript?.length ?? 0) / 10) / 20);
  return 0.7 * richness + (liked?.[item.id] ? 0.3 : 0);
}

function behaviourScore(item: FeedItem, signals?: ViewerSignals | null): number {
  if (!signals) return 0.5;
  const s = signals.byItem[item.id];
  const creatorMs = signals.byCreator[creatorKeyOf(item)] ?? 0;
  let v = 0.5 + Math.min(0.4, creatorMs / 150_000);
  if (s?.liked || s?.chatted) v += 0.1;
  if (s && s.skips > 0) v -= Math.min(0.5, 0.25 * s.skips);
  return Math.max(0, Math.min(1, v));
}

function freshnessScore(item: FeedItem, signals?: ViewerSignals | null): number {
  const seen = signals?.byItem[item.id];
  const creatorSeen = signals?.byCreator[creatorKeyOf(item)];
  return seen ? 0.2 : creatorSeen ? 0.6 : 1;
}

/** Small boost so creators who upload or record directly get early visibility. */
export const NATIVE_BOOST = 0.08;
export function isNativeItem(item: FeedItem): boolean {
  return !!item.sourceType && item.sourceType !== "youtube";
}

export function scoreFeedItem(item: FeedItem, o: RankOptions = {}): number {
  return (isNativeItem(item) ? NATIVE_BOOST : 0) + (
    0.4 * interestScore(item, o.interests) +
    0.25 * engagementScore(item, o.liked) +
    0.2 * behaviourScore(item, o.signals) +
    0.15 * freshnessScore(item, o.signals)
  );
}

/** Rank and then break up runs so one creator never fills > cap cards in a row. */
export function rankFeedForViewer(items: FeedItem[], o: RankOptions = {}): FeedItem[] {
  const cap = Math.max(1, o.diversityCap ?? 2);
  const ranked = items
    .map((item, idx) => ({ item, idx, s: scoreFeedItem(item, o) }))
    .sort((a, b) => b.s - a.s || a.idx - b.idx)
    .map((x) => x.item);
  const out: FeedItem[] = [];
  const pool = [...ranked];
  while (pool.length) {
    const tail = out.slice(-cap).map(creatorKeyOf);
    const blocked = tail.length === cap && tail.every((k) => k === tail[0]) ? tail[0] : null;
    const at = blocked ? pool.findIndex((x) => creatorKeyOf(x) !== blocked) : 0;
    out.push(pool.splice(at < 0 ? 0 : at, 1)[0]!);
  }
  return out;
}
