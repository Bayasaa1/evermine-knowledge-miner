import { mergeLessons } from "@/lib/project-outline";
import { normalizeScreenItems, type ChunkResult } from "@/lib/gemini";
import { canonicalStamp, confineScreenTime, dedupeScreenItems } from "./screen-evidence";

import { CHUNK_SECONDS } from "@/lib/chunking";

function stampSeconds(raw: string): number | null {
  const first = (String(raw ?? "").split(/\s*(?:-|–|—|>)\s*/)[0]?.trim() ?? "").replace(/(\d)\s*s(?:ec)?$/i, "$1");
  if (!first) return null;
  const parts = first.split(":").map(Number);
  if (!parts.length || parts.some((part) => !Number.isFinite(part))) return null;
  if (parts.length === 3) return parts[0]! * 3600 + parts[1]! * 60 + parts[2]!;
  if (parts.length === 2) return parts[0]! * 60 + parts[1]!;
  return parts[0] ?? null;
}

function stampAt(seconds: number): string {
  const total = Math.max(0, Math.round(seconds));
  const hours = Math.floor(total / 3600);
  const minutes = Math.floor((total % 3600) / 60);
  const secs = total % 60;
  return `${String(hours).padStart(2, "0")}:${String(minutes).padStart(2, "0")}:${String(secs).padStart(2, "0")}`;
}

/** Gemini can occasionally return times relative to a checkpoint despite the prompt. */
type Window = { start: number; end: number };

/** Legacy results carry no window; they were always 5-minute checkpoints. */
function windowOf(result: ChunkResult, chunkIndex: number): Window {
  const w = result.window;
  if (w && Number.isFinite(w.start) && Number.isFinite(w.end) && w.end > w.start) return w;
  return { start: chunkIndex * CHUNK_SECONDS, end: (chunkIndex + 1) * CHUNK_SECONDS };
}

function wholeVideoStamp(raw: string, chunkIndex: number, win?: Window): string {
  const parts = String(raw ?? "").split(/\s*(?:-|–|—|>)\s*/).filter(Boolean);
  const values = parts.map(stampSeconds);
  if (!values.length || values[0] == null) return raw;
  const chunkStart = win ? win.start : chunkIndex * CHUNK_SECONDS;
  // A timestamp before this checkpoint is necessarily chunk-local.
  if (chunkStart === 0 || (values[0] ?? 0) >= chunkStart - 10) return canonicalStamp(raw);
  return values.map((value) => value == null ? "" : stampAt(value + chunkStart)).filter(Boolean).join(" - ");
}

/**
 * Some checkpoints come back with spoken lines but no timestamp at all. Spread
 * those lines across the checkpoint's own 5-minute window (weighted by how much
 * was said) so captions stay near the audio instead of being guessed later
 * against the whole video.
 */
function fillMissingTranscriptStamps(result: ChunkResult, chunkIndex: number): ChunkResult {
  const lines = Array.isArray(result.transcript) ? result.transcript : [];
  if (!lines.length || lines.every((l) => String(l.timestamp ?? "").trim())) return result;
  const win = windowOf(result, chunkIndex);
  const chunkStart = win.start;
  const CHUNK_SECONDS = win.end - win.start;
  const anchors = lines.map((l) => {
    const raw = String(l.timestamp ?? "").trim();
    return raw ? stampSeconds(raw) : null;
  });
  const weights = lines.map((l) => Math.max(1, String(l.speech ?? "").length));

  const filled = lines.map((line, index) => {
    if (anchors[index] != null) return line;
    // Nearest known stamps on either side bound the gap; fall back to the chunk window.
    let before = chunkStart;
    for (let i = index - 1; i >= 0; i -= 1) if (anchors[i] != null) { before = anchors[i]!; break; }
    let afterIndex = lines.length;
    let after = chunkStart + CHUNK_SECONDS;
    for (let i = index + 1; i < lines.length; i += 1) if (anchors[i] != null) { afterIndex = i; after = anchors[i]!; break; }
    let startOfRun = index;
    while (startOfRun > 0 && anchors[startOfRun - 1] == null) startOfRun -= 1;
    const runWeights = weights.slice(startOfRun, afterIndex);
    const total = runWeights.reduce((sum, w) => sum + w, 0) || 1;
    const consumed = weights.slice(startOfRun, index).reduce((sum, w) => sum + w, 0);
    const span = Math.max(after - before, runWeights.length * 2);
    const start = before + (span * consumed) / total;
    const end = before + (span * (consumed + weights[index]!)) / total;
    anchors[index] = start;
    return { ...line, timestamp: `${stampAt(start)} - ${stampAt(Math.max(end, start + 1))}` };
  });

  return { ...result, transcript: filled };
}

function normalizeChunkTimeline(result: ChunkResult, chunkIndex: number): ChunkResult {
  if (!Array.isArray(result.transcript)) result = { ...result, transcript: [] };
  // Legacy payloads may predate the gaming layer — give them an empty one.
  const EMPTY: ChunkResult["gaming"] = {
    skills: [], tactics: [], decisions: [], tutorials: [],
    commentaryStyle: [], mistakes: [], communication: [], mindset: [], emotions: [],
  };
  const withGaming: ChunkResult = { ...result, gaming: result.gaming ?? EMPTY };
  const win = windowOf(withGaming, chunkIndex);
  result = withGaming;

  const stamp = (value: string) => wholeVideoStamp(value, chunkIndex, win);
  const g = (result.gaming ?? {}) as ChunkResult["gaming"];
  const arr = <T,>(v: T[] | undefined | null): T[] => (Array.isArray(v) ? v : []);
  const shifted: ChunkResult = {
    ...result,
    gaming: {
      ...g,
      skills: arr(g.skills).map((item) => ({ ...item, timestamp_start: stamp(item.timestamp_start), timestamp_end: stamp(item.timestamp_end) })),
      tactics: arr(g.tactics).map((item) => ({ ...item, timestamp_start: stamp(item.timestamp_start), timestamp_end: stamp(item.timestamp_end) })),
      decisions: arr(g.decisions).map((item) => ({ ...item, timestamp: stamp(item.timestamp) })),
      tutorials: arr(g.tutorials).map((item) => ({ ...item, timestamp_start: stamp(item.timestamp_start), timestamp_end: stamp(item.timestamp_end) })),
      communication: arr(g.communication).map((item) => ({ ...item, timestamp: stamp(item.timestamp) })),
      emotions: arr(g.emotions).map((item) => ({ ...item, timestamp: stamp(item.timestamp) })),
    },
    transcript: arr(result.transcript).map((item) => ({ ...item, timestamp: stamp(item.timestamp) })),
    story: { ...result.story, beats: arr(result.story?.beats).map((item) => ({ ...item, timestamp: stamp(item.timestamp) })) },
    faceData: (result.faceData ?? []).map((item) => ({ ...item, timestamp: stamp(item.timestamp), clipStart: stamp(item.clipStart), clipEnd: stamp(item.clipEnd) })),
    voiceData: (result.voiceData ?? []).map((item) => ({ ...item, start: stamp(item.start), end: stamp(item.end) })),
    audio: { ...result.audio, segments: arr(result.audio?.segments).map((item) => ({ ...item, start: stamp(item.start), end: stamp(item.end) })) },
    subconsciousness: {
      ...result.subconsciousness,
      culturalVocabulary: arr(result.subconsciousness?.culturalVocabulary).map((item) => ({ ...item, timestamp: stamp(item.timestamp) })),
    },
    knowledgeNodes: (result.knowledgeNodes ?? []).map((item) => ({ ...item, timestamp_start: stamp(item.timestamp_start), timestamp_end: stamp(item.timestamp_end) })),
    emotionTimeline: (result.emotionTimeline ?? []).map((item) => ({ ...item, timestamp_start: stamp(item.timestamp_start), timestamp_end: stamp(item.timestamp_end) })),
    copyright: { ...result.copyright, signals: arr(result.copyright?.signals).map((item) => ({ ...item, timestamp: stamp(item.timestamp) })) },
    qaPairs: (result.qaPairs ?? []).map((item) => ({ ...item, timestamp: stamp(item.timestamp) })),
    ...(result.lessons ? { lessons: { ...result.lessons, mistakes: result.lessons.mistakes.map((item) => ({ ...item, timestamp: stamp(item.timestamp) })), ...(result.lessons.unresolvedProblems ? { unresolvedProblems: result.lessons.unresolvedProblems.map((item) => ({ ...item, timestamp: stamp(item.timestamp) })) } : {}) } } : {}),
    entities: (result.entities ?? []).map((item) => ({ ...item, timestamps: arr(item.timestamps).map(stamp) })),
    screenText: (result.screenText ?? []).map((item) => ({ ...item, timestamp: stamp(item.timestamp) })),
    journal: (result.journal ?? []).map((item) => ({ ...item, timestamp: stamp(item.timestamp) })),
    screenItems: normalizeScreenItems(result.screenItems ?? []).map((item) => confineScreenTime(item, win)),
  };
  // Fill after shifting so generated windows land in whole-video time.
  return confineTranscript(fillMissingTranscriptStamps(shifted, chunkIndex), win);
}

/** Share of Cyrillic letters among all letters — tells Mongolian captions from English summaries. */
export function cyrillicShare(text: string): number {
  const letters = String(text ?? "").match(/\p{L}/gu) ?? [];
  if (!letters.length) return 0;
  return letters.filter((c) => /[\u0400-\u04FF]/.test(c)).length / letters.length;
}

/**
 * Every spoken line must sit inside the part it was mined from. A stamp the
 * model wrote as MM:SS:frames ("10:10:04" inside the 10–15 minute part) is read
 * back as minutes; anything still outside the part is dropped, because one
 * stray "10 hours" line used to push every later caption past the video's end.
 * Heard-only lines in another script than the captions are model summaries,
 * not speech, so they never reach the subtitles.
 */
function confineTranscript(result: ChunkResult, win: Window): ChunkResult {
  const SLACK = 15;
  const inside = (sec: number) => sec >= win.start - SLACK && sec <= win.end + SLACK;
  const captioned = result.transcript.filter((l) => l.source === "caption" || l.source === "verified");
  const captionCyrillic = captioned.length
    ? captioned.reduce((sum, l) => sum + cyrillicShare(l.speech), 0) / captioned.length
    : null;
  const out: ChunkResult["transcript"] = [];
  for (const line of result.transcript) {
    if (line.source === "heard" && captionCyrillic != null) {
      const own = cyrillicShare(line.speech);
      if ((captionCyrillic > 0.6 && own < 0.3) || (captionCyrillic < 0.2 && own > 0.6)) continue;
    }
    const parts = String(line.timestamp ?? "").split(/\s*(?:-|–|—|>)\s*/).filter(Boolean);
    const start = stampSeconds(parts[0] ?? "");
    if (start == null) { out.push(line); continue; }
    if (inside(start)) { out.push(line); continue; }
    const asMinutes = (raw: string) => {
      const p = raw.split(":").map(Number);
      return p.length === 3 && p.every(Number.isFinite) ? p[0]! * 60 + p[1]! : null;
    };
    const rescued = asMinutes(parts[0] ?? "");
    if (rescued != null && inside(rescued)) {
      const endRaw = parts[1] ? asMinutes(parts[1]) : null;
      const end = endRaw != null && endRaw > rescued ? Math.min(endRaw, win.end + SLACK) : rescued + 4;
      out.push({ ...line, timestamp: `${stampAt(rescued)} - ${stampAt(end)}` });
    }
    // Otherwise the line is outside its part entirely: drop it.
  }
  return { ...result, transcript: out };
}


function uniqueStrings(values: (string | undefined | null)[]): string[] {
  const seen = new Set<string>();
  const out: string[] = [];
  for (const v of values) {
    const k = String(v ?? "").trim();
    if (!k || seen.has(k.toLowerCase())) continue;
    seen.add(k.toLowerCase());
    out.push(k);
  }
  return out;
}

function uniqueBy<T>(items: T[], key: (item: T) => string): T[] {
  const seen = new Set<string>();
  const out: T[] = [];
  for (const item of items) {
    const k = key(item);
    if (seen.has(k)) continue;
    seen.add(k);
    out.push(item);
  }
  return out;
}

/** Stable chronological order; untimed items stay right after their preceding timed neighbour. */
export function sortScreenItems<T extends { timestamp: string }>(items: T[]): T[] {
  let last = -1;
  return items
    .map((item, i) => { const sec = String(item.timestamp ?? "").trim() ? stampSeconds(item.timestamp) : null; if (sec != null) last = sec; return { item, key: sec ?? last, i }; })
    .sort((a, b) => a.key - b.key || a.i - b.i)
    .map((x) => x.item);
}

/**
 * Fold every 5-minute checkpoint into one Mind result. Arrays concatenate in
 * chunk order so timestamps stay chronological; single-value profiles take the
 * first non-empty value seen.
 */
export function mergeChunkResults(list: ChunkResult[]): ChunkResult | null {
  if (list.length === 0) return null;
  const normalized = list.map(normalizeChunkTimeline);
  const base = normalized[0];
  if (!base) return null;
  if (list.length === 1) return { ...base, screenItems: dedupeScreenItems(sortScreenItems(base.screenItems ?? [])) };

  const firstNonEmpty = (pick: (r: ChunkResult) => string): string =>
    normalized.map(pick).find((v) => !!v && v.trim().length > 0) ?? "";

  const signals = normalized.flatMap((r) => (r.copyright?.signals ?? []).filter(Boolean));
  const flagged = normalized.some((r) => r.copyright?.flagged);

  return {
    speakers: uniqueBy(
      normalized.flatMap((r) => (r.speakers ?? []).filter(Boolean)),
      (s) => `${s.label}|${s.role}`,
    ),
    transcript: normalized.flatMap((r) => (r.transcript ?? []).filter(Boolean)),
    scenes: normalized.flatMap((r) => (r.scenes ?? []).filter(Boolean)),
    knowledge: uniqueStrings(normalized.flatMap((r) => (r.knowledge ?? []).filter(Boolean))),
    story: {
      summary: uniqueStrings(normalized.map((r) => r.story?.summary)).join(" "),
      tone: firstNonEmpty((r) => r.story?.tone),
      beats: normalized.flatMap((r) => (r.story?.beats ?? []).filter(Boolean)),
    },
    faceData: normalized.flatMap((r) => (r.faceData ?? []).filter(Boolean)),
    voiceData: normalized.flatMap((r) => (r.voiceData ?? []).filter(Boolean)),
    audio: {
      hasMusic: normalized.some((r) => r.audio?.hasMusic),
      atmosphere: firstNonEmpty((r) => r.audio?.atmosphere),
      genres: uniqueStrings(normalized.flatMap((r) => (r.audio?.genres ?? []).filter(Boolean))),
      moods: uniqueStrings(normalized.flatMap((r) => (r.audio?.moods ?? []).filter(Boolean))),
      tempo: firstNonEmpty((r) => r.audio?.tempo),
      segments: normalized.flatMap((r) => (r.audio?.segments ?? []).filter(Boolean)),
      audioSkillAssets: uniqueStrings(normalized.flatMap((r) => (r.audio?.audioSkillAssets ?? []).filter(Boolean))),
    },
    subconsciousness: {
      skills: uniqueStrings(normalized.flatMap((r) => (r.subconsciousness?.skills ?? []).filter(Boolean))),
      beliefs: uniqueStrings(normalized.flatMap((r) => (r.subconsciousness?.beliefs ?? []).filter(Boolean))),
      decisionLogic: uniqueStrings(normalized.flatMap((r) => (r.subconsciousness?.decisionLogic ?? []).filter(Boolean))),
      culturalVocabulary: uniqueBy(
        normalized.flatMap((r) => (r.subconsciousness?.culturalVocabulary ?? []).filter(Boolean)),
        (c) => `${c.phrase}|${c.timestamp}`,
      ),
      expressiveStyle: uniqueStrings(normalized.flatMap((r) => (r.subconsciousness?.expressiveStyle ?? []).filter(Boolean))),
      aestheticProfile: uniqueStrings(normalized.flatMap((r) => (r.subconsciousness?.aestheticProfile ?? []).filter(Boolean))),
    },
    knowledgeNodes: normalized.flatMap((r) => (r.knowledgeNodes ?? []).filter(Boolean)),
    qaPairs: normalized.flatMap((r) => r.qaPairs ?? []),
    lessons: mergeLessons(normalized.map((r) => r.lessons)),
    entities: mergeEntities(normalized.flatMap((r) => r.entities ?? [])),
    screenText: uniqueBy(normalized.flatMap((r) => r.screenText ?? []), (t) => `${t.kind}|${String(t?.text ?? "").trim()}`),
    journal: normalized.flatMap((r, i) => confineToWindow(r.journal ?? [], windowOf(r, i))),
    screenItems: dedupeScreenItems(sortScreenItems(normalized.flatMap((r) => r.screenItems ?? []))),
    emotionTimeline: normalized.flatMap((r) => (r.emotionTimeline ?? []).filter(Boolean)),
    copyright: {
      flagged,
      originality: flagged ? "third-party" : firstNonEmpty((r) => r.copyright?.originality) || "original",
      signals,
      summary: uniqueStrings(normalized.map((r) => r.copyright?.summary)).join(" "),
    },
    gaming: {
      skills: uniqueBy(normalized.flatMap((r) => (r.gaming?.skills ?? []).filter(Boolean)), (s) => String(s?.name ?? "").toLowerCase()),
      tactics: uniqueBy(normalized.flatMap((r) => (r.gaming?.tactics ?? []).filter(Boolean)), (t) => String(t?.name ?? "").toLowerCase()),
      decisions: normalized.flatMap((r) => (r.gaming?.decisions ?? []).filter(Boolean)),
      tutorials: uniqueBy(normalized.flatMap((r) => (r.gaming?.tutorials ?? []).filter(Boolean)), (t) => String(t?.title ?? "").toLowerCase()),
      commentaryStyle: uniqueStrings(normalized.flatMap((r) => (r.gaming?.commentaryStyle ?? []).filter(Boolean))),
      mistakes: uniqueStrings(normalized.flatMap((r) => (r.gaming?.mistakes ?? []).filter(Boolean))),
      communication: normalized.flatMap((r) => (r.gaming?.communication ?? []).filter(Boolean)),
      mindset: uniqueStrings(normalized.flatMap((r) => (r.gaming?.mindset ?? []).filter(Boolean))),
      emotions: normalized.flatMap((r) => (r.gaming?.emotions ?? []).filter(Boolean)),
    },
  };
}

/** One entry per entity across all parts: timestamps and links are combined. */
function mergeEntities(list: import("@/lib/gemini").MinedEntity[]): import("@/lib/gemini").MinedEntity[] {
  const map = new Map<string, import("@/lib/gemini").MinedEntity>();
  for (const e of list) {
    const k = String(e?.name ?? "").toLowerCase().trim();
    const prev = map.get(k);
    if (!prev) { map.set(k, { ...e, timestamps: [...e.timestamps], relations: [...e.relations] }); continue; }
    if (!prev.description && e.description) prev.description = e.description;
    prev.timestamps = [...new Set([...prev.timestamps, ...e.timestamps])];
    const seen = new Set(prev.relations.map((r) => `${r.target.toLowerCase()}|${r.relation.toLowerCase()}`));
    for (const r of e.relations) if (!seen.has(`${r.target.toLowerCase()}|${r.relation.toLowerCase()}`)) prev.relations.push(r);
  }
  return [...map.values()];
}

/** Parts may run past their end (a 0–15 min part writing up to 17:06); keep each moment only in its own part.
 *  Moments that came back with no time are kept and spread evenly inside their own part,
 *  so their subtitles land near the right place instead of being guessed against the whole video. */
function confineToWindow<T extends { timestamp: string }>(items: T[], win: Window): T[] {
  const kept = items.filter((item) => {
    const sec = stampSeconds(item.timestamp);
    return sec == null || (sec >= win.start - 2 && sec < win.end + 2);
  });
  const untimed = kept.filter((item) => stampSeconds(item.timestamp) == null).length;
  if (!untimed || untimed < kept.length) return kept; // mixed: player fills gaps between real anchors
  const span = Math.max(1, win.end - win.start);
  return kept.map((item, i) => ({ ...item, timestamp: stampAt(win.start + (span * i) / kept.length) }));
}
