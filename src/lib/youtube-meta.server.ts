/**
 * Server-only YouTube metadata helpers.
 * Used to plan the 5-minute chunk schedule and to expand playlist links into
 * the individual videos that get queued through the mining pipeline.
 */
const UA =
  "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0 Safari/537.36";


export type VideoMeta = { videoId: string; url: string; title: string; durationSec: number };

/** Shared with the client parser so every playlist URL form behaves the same. */
export { youtubePlaylistId as playlistId } from "@/lib/import-sources";

async function fetchText(url: string): Promise<string> {
  const res = await fetch(url, { headers: { "User-Agent": UA, "Accept-Language": "en-US,en;q=0.9" } });
  if (!res.ok) throw new Error(`Could not read ${url} (${res.status}).`);
  return res.text();
}

export type PlaylistItem = { videoId: string; title: string; thumbnail: string; durationLabel: string };

/** Every video inside a public playlist with title, thumbnail and length, in order. */
export async function fetchPlaylistVideos(list: string, limit = 50): Promise<PlaylistItem[]> {
  const items: PlaylistItem[] = [];
  const seen = new Set<string>();
  const txt = (v: any): string =>
    typeof v === "string" ? v : v?.simpleText ?? v?.content ?? (v?.runs ?? []).map((r: any) => r?.text ?? "").join("");
  const push = (id: unknown, title: string, durationLabel: string) => {
    if (typeof id !== "string" || !/^[\w-]{11}$/.test(id) || seen.has(id) || items.length >= limit) return;
    seen.add(id);
    items.push({ videoId: id, title, durationLabel, thumbnail: `https://i.ytimg.com/vi/${id}/mqdefault.jpg` });
  };
  const findBadge = (node: any): string => {
    let out = "";
    const w = (n: any) => {
      if (out || !n || typeof n !== "object") return;
      if (n.thumbnailBadgeViewModel?.text) { out = String(n.thumbnailBadgeViewModel.text); return; }
      for (const v of Object.values(n)) w(v);
    };
    w(node);
    return out;
  };
  let token: string | undefined;
  const walk = (n: any) => {
    if (!n || typeof n !== "object") return;
    if (Array.isArray(n)) { n.forEach(walk); return; }
    if (n.playlistVideoRenderer) {
      const r = n.playlistVideoRenderer;
      push(r.videoId, txt(r.title), txt(r.lengthText) || "");
      return;
    }
    if (n.lockupViewModel?.contentType === "LOCKUP_CONTENT_TYPE_VIDEO") {
      const l = n.lockupViewModel;
      push(l.contentId, txt(l.metadata?.lockupMetadataViewModel?.title), findBadge(l.contentImage));
      return;
    }
    if (n.continuationCommand?.token) token = n.continuationCommand.token;
    for (const v of Object.values(n)) walk(v);
  };
  try {
    const client = { clientName: "WEB", clientVersion: "2.20240101.00.00", hl: "en" };
    let body: Record<string, unknown> = { browseId: `VL${list}`, context: { client } };
    for (let page = 0; page < 10 && items.length < limit; page++) {
      const res = await fetch("https://www.youtube.com/youtubei/v1/browse", {
        method: "POST",
        headers: { "Content-Type": "application/json", "User-Agent": UA, "Accept-Language": "en-US,en;q=0.9" },
        body: JSON.stringify(body),
      });
      if (!res.ok) break;
      const before = items.length;
      token = undefined;
      walk(await res.json());
      if (!token || items.length === before) break;
      body = { continuation: token, context: { client } };
    }
  } catch {
    /* fall back below */
  }
  if (items.length === 0) {
    for (const id of await fetchPlaylistVideoIds(list, limit)) push(id, "", "");
  }
  return items;
}

/** Every unique video id inside a public YouTube playlist, in playlist order. */
export async function fetchPlaylistVideoIds(list: string, limit = 50): Promise<string[]> {
  const ids: string[] = [];
  const seen = new Set<string>();
  const add = (text: string) => {
    for (const m of text.matchAll(/"videoId":"([\w-]{11})"/g)) {
      const id = m[1]!;
      if (seen.has(id)) continue;
      seen.add(id);
      ids.push(id);
      if (ids.length >= limit) return;
    }
  };
  // InnerTube browse: works from edge IPs and follows "load more" pages.
  try {
    const client = { clientName: "WEB", clientVersion: "2.20240101.00.00", hl: "en" };
    let body: Record<string, unknown> = { browseId: `VL${list}`, context: { client } };
    for (let page = 0; page < 10 && ids.length < limit; page++) {
      const res = await fetch("https://www.youtube.com/youtubei/v1/browse", {
        method: "POST",
        headers: { "Content-Type": "application/json", "User-Agent": UA, "Accept-Language": "en-US,en;q=0.9" },
        body: JSON.stringify(body),
      });
      if (!res.ok) break;
      const text = await res.text();
      const before = ids.length;
      add(text);
      const token = text.match(/"continuationCommand":\{"token":"([^"]+)"/)?.[1];
      if (!token || ids.length === before) break;
      body = { continuation: token, context: { client } };
    }
  } catch {
    /* fall back to the page below */
  }
  if (ids.length === 0) {
    try {
      add(await fetchText(`https://www.youtube.com/playlist?list=${encodeURIComponent(list)}`));
    } catch {
      /* nothing */
    }
  }
  return ids.slice(0, limit);
}


/**
 * InnerTube player endpoint — the only YouTube surface that reliably returns
 * duration, description and publish date from a server/edge runtime (the plain
 * watch page is frequently served as a consent/bot wall to datacenter IPs).
 */
type PlayerMeta = {
  title: string;
  description: string;
  durationSec: number;
  channel: string;
  publishedAt: string;
  thumbnail: string;
};

export async function fetchPlayerMeta(videoId: string): Promise<Partial<PlayerMeta>> {
  try {
    const res = await fetch("https://www.youtube.com/youtubei/v1/player", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "User-Agent": UA,
        "Accept-Language": "en-US,en;q=0.9",
      },
      body: JSON.stringify({
        videoId,
        contentCheckOk: true,
        racyCheckOk: true,
        context: { client: { clientName: "WEB", clientVersion: "2.20240726.00.00", hl: "en", gl: "US" } },
      }),
    });
    if (!res.ok) return {};
    const j = (await res.json()) as {
      videoDetails?: {
        title?: string;
        shortDescription?: string;
        lengthSeconds?: string;
        author?: string;
        thumbnail?: { thumbnails?: { url?: string; width?: number }[] };
      };
      microformat?: { playerMicroformatRenderer?: { publishDate?: string; uploadDate?: string } };
    };
    const d = j.videoDetails;
    const micro = j.microformat?.playerMicroformatRenderer;
    const thumbs = d?.thumbnail?.thumbnails ?? [];
    const best = thumbs.slice().sort((a, b) => (b.width ?? 0) - (a.width ?? 0))[0]?.url;
    const len = Number(d?.lengthSeconds ?? 0);
    const out: Partial<PlayerMeta> = {};
    if (d?.title) out.title = d.title;
    if (d?.shortDescription) out.description = d.shortDescription;
    if (Number.isFinite(len) && len > 0) out.durationSec = len;
    if (d?.author) out.channel = d.author;
    const pub = micro?.publishDate || micro?.uploadDate;
    if (pub) out.publishedAt = pub;
    if (best) out.thumbnail = best;
    return out;
  } catch {
    return {};
  }
}

export async function fetchVideoMeta(videoId: string): Promise<VideoMeta> {
  const url = `https://www.youtube.com/watch?v=${videoId}`;
  let title = videoId;
  let durationSec = 0;

  const player = await fetchPlayerMeta(videoId);
  if (player.durationSec) durationSec = player.durationSec;
  if (player.title) title = player.title;
  if (durationSec > 0) return { videoId, url, title, durationSec };

  try {
    const html = await fetchText(url);

    const len = html.match(/"lengthSeconds":"(\d+)"/);
    if (len?.[1]) {
      const n = Number(len[1]);
      if (Number.isFinite(n) && n > 0) durationSec = n;
    }
    // YouTube often hides lengthSeconds from servers but still ships the
    // stream's approxDurationMs — without it a 3-hour video became 20 minutes.
    if (durationSec <= 0) {
      const ms = html.match(/"approxDurationMs":"(\d+)"/);
      const n = ms?.[1] ? Math.round(Number(ms[1]) / 1000) : 0;
      if (Number.isFinite(n) && n > 0) durationSec = n;
    }
    if (durationSec <= 0) {
      const iso = html.match(/itemprop="duration" content="PT(?:(\d+)H)?(?:(\d+)M)?(?:(\d+)S)?"/);
      if (iso) durationSec = Number(iso[1] ?? 0) * 3600 + Number(iso[2] ?? 0) * 60 + Number(iso[3] ?? 0);
    }
    const t = html.match(/<meta name="title" content="([^"]{1,200})"/);
    if (t?.[1]) title = t[1].replace(/&amp;/g, "&").replace(/&quot;/g, '"').replace(/&#39;/g, "'");
  } catch {
    // Metadata is best effort — the chunk plan falls back to a safe default.
  }
  // Never guess a length: a guess is what cut long videos off at 20 minutes.
  if (durationSec <= 0) {
    const { captionsLengthSec } = await import("@/lib/youtube-captions.server");
    durationSec = await captionsLengthSec(videoId).catch(() => 0);
  }
  if (durationSec <= 0) throw new Error("Could not read this video's length from YouTube. Try again in a minute.");
  return { videoId, url, title, durationSec };
}

/** Rich metadata for zero-touch onboarding: oEmbed + watch-page scrape. */
export type VideoDetails = {
  videoId: string;
  url: string;
  title: string;
  description: string;
  publishedAt: string;
  durationSec: number;
  thumbnail: string;
  channel: string;
  /** oEmbed author_name (falls back to channel / title parsing). */
  authorName: string;
  /** Channel @handle from oEmbed author_url, or "" when unknown. */
  channelHandle: string;
};

/** Pulls a speaker name from titles like "Name - Topic", "Interview with X", "X | Topic". */
export function authorFromTitle(title: string): string {
  const t = title.trim();
  const w = t.match(/\b(?:interview|conversation|podcast|chat|talk)\s+with\s+([A-Z][\w.'-]+(?:\s+[A-Z][\w.'-]+){0,3})/i);
  if (w?.[1]) return w[1].trim();
  const d = t.match(/^([A-Z][\w.'-]+(?:\s+[A-Z][\w.'-]+){0,3})\s*[-–—|:]\s+\S/);
  if (d?.[1]) return d[1].trim();
  return "";
}

export function handleFromAuthorUrl(u: string | undefined): string {
  const m = (u ?? "").match(/youtube\.com\/(@[\w.-]+)/i);
  return m?.[1] ?? "";
}

function decodeEntities(s: string): string {
  return s
    .replace(/&amp;/g, "&")
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">");
}

export async function fetchVideoDetails(videoId: string): Promise<VideoDetails> {
  const url = `https://www.youtube.com/watch?v=${videoId}`;
  const details: VideoDetails = {
    videoId,
    url,
    title: "",
    description: "",
    publishedAt: "",
    durationSec: 0,
    thumbnail: `https://i.ytimg.com/vi/${videoId}/maxresdefault.jpg`,
    channel: "",
    authorName: "",
    channelHandle: "",
  };

  // InnerTube first: it returns duration, description and publish date reliably.
  const player = await fetchPlayerMeta(videoId);
  if (player.title) details.title = player.title;
  if (player.description) details.description = player.description;
  if (player.durationSec) details.durationSec = player.durationSec;
  if (player.channel) details.channel = player.channel;
  if (player.publishedAt) details.publishedAt = player.publishedAt;
  if (player.thumbnail) details.thumbnail = player.thumbnail;

  // oEmbed is a reliable secondary source for title + author.
  try {
    const res = await fetch(
      `https://www.youtube.com/oembed?url=${encodeURIComponent(url)}&format=json`,
      { headers: { "User-Agent": UA } },
    );
    if (res.ok) {
      const j = (await res.json()) as { title?: string; author_name?: string; author_url?: string; thumbnail_url?: string };
      if (j.title && !details.title) details.title = j.title;
      if (j.author_name) details.authorName = j.author_name.trim();
      details.channelHandle = handleFromAuthorUrl(j.author_url);
      if (!details.authorName) details.authorName = details.channel || authorFromTitle(j.title ?? details.title) || (details.channelHandle.replace(/^@/, ""));
      if (j.author_name && !details.channel) details.channel = j.author_name;
      if (j.thumbnail_url && !player.thumbnail)
        details.thumbnail = j.thumbnail_url.replace("hqdefault", "maxresdefault");
    }
  } catch {
    // best effort
  }

  try {
    const html = await fetchText(url);
    const len = html.match(/"lengthSeconds":"(\d+)"/);
    if (len?.[1] && details.durationSec <= 0) {
      const n = Number(len[1]);
      if (Number.isFinite(n) && n > 0) details.durationSec = n;
    }
    const desc = details.description ? "" :
      html.match(/"shortDescription":"((?:[^"\\]|\\.)*)"/)?.[1] ??
      html.match(/<meta name="description" content="([^"]*)"/)?.[1] ??
      "";
    if (desc && !/^Enjoy the videos and music you love/i.test(desc.trim())) {
      try {
        details.description = JSON.parse(`"${desc.replace(/"/g, '\\"').replace(/\\\\"/g, '\\"')}"`) as string;
      } catch {
        details.description = decodeEntities(desc.replace(/\\n/g, "\n"));
      }
    }
    const published =
      html.match(/"publishDate":"([^"]+)"/)?.[1] ??
      html.match(/<meta itemprop="datePublished" content="([^"]+)"/)?.[1] ??
      html.match(/"uploadDate":"([^"]+)"/)?.[1] ??
      "";
    if (published && !details.publishedAt) details.publishedAt = published;
    if (!details.title) {
      const t = html.match(/<meta name="title" content="([^"]{1,200})"/);
      if (t?.[1]) details.title = decodeEntities(t[1]);
    }
    if (!details.channel) {
      const c = html.match(/"ownerChannelName":"([^"]{1,120})"/);
      if (c?.[1]) details.channel = decodeEntities(c[1]);
    }
  } catch {
    // best effort — the UI still gets whatever oEmbed returned
  }

  if (!details.title) details.title = videoId;
  if (!details.authorName) details.authorName = details.channel || authorFromTitle(details.title);
  if (!details.channel) details.channel = details.authorName;
  return details;
}
