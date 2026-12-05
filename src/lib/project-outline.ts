/**
 * Project outline: a compact index built from mined videos so search and chat
 * read a small keyword/lesson catalog instead of scanning large mined payloads.
 * Pure helpers only; nothing here calls AI or touches the database.
 */
import { ARTIFACTS_VERSION, extractOutlineArtifacts, type ActionableStep, type ChapterMarker, type CodeSnippet, type ObservedError } from "./outline-artifacts";

export type LessonMistake = { timestamp: string; mistake: string; cause: string; fix: string };
export type LessonPack = {
  mistakes: LessonMistake[];
  /** Evidenced problems without a verified correction; never presented as fixes. */
  unresolvedProblems?: LessonMistake[];
  gotchas: string[];
  recommendations: string[];
  capabilities: string[];
  limits: string[];
  keywords: string[];
};

export type VideoOutline = {
  title: string;
  summary: string;
  keywords: string[];
  mistakes: LessonMistake[];
  unresolvedProblems?: LessonMistake[];
  gotchas: string[];
  recommendations: string[];
  capabilities: string[];
  limits: string[];
  /** Verbatim on-screen code, configs and commands (deterministic, from screenItems). */
  artifactsVersion?: number;
  codeSnippets?: CodeSnippet[];
  /** Verbatim errors shown on screen, with the next visible code/command. */
  observedErrors?: ObservedError[];
  /** Ordered step lists shown on screen: agendas, recipes, protocols. */
  actionableSteps?: ActionableStep[];
  /** Timeline across the whole video, from knowledge nodes or the evidence audit. */
  chapters?: ChapterMarker[];
  readMeFirst?: string;
  prerequisites?: string[];
  mentalModels?: string[];
};

export type ProjectOutline = { videos: Record<string, VideoOutline> };

const str = (v: unknown, max = 400) => (typeof v === "string" ? v.trim().slice(0, max) : "");
const strs = (v: unknown, max = 300, cap = 20) =>
  Array.isArray(v) ? [...new Set(v.map((x) => str(x, max)).filter(Boolean))].slice(0, cap) : [];

export function emptyLessons(): LessonPack {
  return { mistakes: [], gotchas: [], recommendations: [], capabilities: [], limits: [], keywords: [] };
}

export function normalizeLessons(raw: unknown): LessonPack {
  const v = raw && typeof raw === "object" ? (raw as Record<string, unknown>) : {};
  const problems = [...(Array.isArray(v["mistakes"]) ? v["mistakes"] : []), ...(Array.isArray(v["unresolvedProblems"]) ? v["unresolvedProblems"] : [])]
    .map((m) => {
      const r = m && typeof m === "object" ? (m as Record<string, unknown>) : {};
      return { timestamp: str(r["timestamp"], 20), mistake: str(r["mistake"], Infinity), cause: str(r["cause"], Infinity), fix: str(r["fix"], Infinity) };
    })
    .filter((m) => m.mistake);
  const mistakes = problems.filter((m) => m.fix && !/^(?:not addressed in (?:the )?clip|unresolved|unknown|not shown)$/i.test(m.fix));
  const unresolvedProblems = problems.filter((m) => !mistakes.includes(m)).map((m) => ({ ...m, fix: '' }));
  return {
    mistakes,
    ...(unresolvedProblems.length ? { unresolvedProblems } : {}),
    gotchas: strs(v["gotchas"], Infinity, Infinity),
    recommendations: strs(v["recommendations"], Infinity, Infinity),
    capabilities: strs(v["capabilities"], Infinity, Infinity),
    limits: strs(v["limits"], Infinity, Infinity),
    keywords: strs(v["keywords"], 60, Infinity),
  };
}

export function mergeLessons(packs: Array<LessonPack | undefined>): LessonPack {
  const all = packs.filter(Boolean) as LessonPack[];
  const uniq = (xs: string[]) => [...new Set(xs)];
  const seen = new Set<string>();
  const mistakes = all.flatMap((p) => p.mistakes).filter((m) => {
    const k = JSON.stringify([m.timestamp, m.mistake, m.cause, m.fix]);
    if (seen.has(k)) return false;
    seen.add(k);
    return true;
  });
  return {
    mistakes,
    unresolvedProblems: all.flatMap((p) => p.unresolvedProblems ?? []),
    gotchas: uniq(all.flatMap((p) => p.gotchas)),
    recommendations: uniq(all.flatMap((p) => p.recommendations)),
    capabilities: uniq(all.flatMap((p) => p.capabilities)),
    limits: uniq(all.flatMap((p) => p.limits)),
    keywords: uniq(all.flatMap((p) => p.keywords)),
  };
}

/** Lowercased, trimmed, deduplicated search keys. */
export function normalizeKeywords(words: string[], cap = 60): string[] {
  return [...new Set(words.map((w) => w.toLowerCase().replace(/\s+/g, " ").trim()).filter((w) => w.length >= 2 && w.length <= 60))].slice(0, cap);
}

export function buildVideoOutline(input: {
  title: string;
  summary?: string;
  tags?: string[];
  concepts?: string[];
  lessons?: LessonPack;
  screenItems?: unknown[];
  knowledgeNodes?: unknown[];
  durationSeconds?: number;
}): VideoOutline {
  const l = input.lessons ?? emptyLessons();
  const a = extractOutlineArtifacts({ screenItems: input.screenItems ?? [], knowledgeNodes: input.knowledgeNodes ?? [], ...(input.durationSeconds ? { durationSeconds: input.durationSeconds } : {}) });
  return {
    title: input.title.slice(0, 200),
    summary: (input.summary ?? "").slice(0, 400),
    keywords: normalizeKeywords([...l.keywords, ...(input.tags ?? []), ...(input.concepts ?? []).slice(0, 15)], 30),
    mistakes: l.mistakes,
    ...(l.unresolvedProblems?.length ? { unresolvedProblems: l.unresolvedProblems } : {}),
    gotchas: l.gotchas,
    recommendations: l.recommendations,
    capabilities: l.capabilities,
    limits: l.limits,
    artifactsVersion: ARTIFACTS_VERSION,
    codeSnippets: a.codeSnippets,
    actionableSteps: a.actionableSteps,
    chapters: a.chapters,
    ...(a.observedErrors.length ? { observedErrors: a.observedErrors } : {}),
  };
}

/** Search keys for one video: its keywords plus chapter titles. */
export function videoSearchKeys(v: VideoOutline): string[] {
  return normalizeKeywords([...v.keywords, ...(v.chapters ?? []).map((c) => c.title)], 80);
}

/** Replaces one video's entry and recomputes the project keyword index. */
export function mergeProjectOutline(
  existing: ProjectOutline | null | undefined,
  contentId: string,
  video: VideoOutline,
): { outline: ProjectOutline; keywords: string[]; videoKeywords: Record<string, string[]> } {
  const videos = { ...(existing?.videos ?? {}), [contentId]: video };
  const videoKeywords: Record<string, string[]> = {};
  for (const [id, v] of Object.entries(videos)) videoKeywords[id] = videoSearchKeys(v);
  const keywords = normalizeKeywords(Object.values(videos).flatMap((v) => v.keywords), 400);
  return { outline: { videos }, keywords, videoKeywords };
}

/** Chat block: project scope plus the author's known mistakes with their fixes. */
export function outlinePromptBlock(outline: ProjectOutline | null | undefined, query = "", maxChars = 16000): string {
  const videos = Object.values(outline?.videos ?? {});
  if (!videos.length) return "";
  const q = query.toLowerCase().split(/[^\p{L}\p{N}]+/u).filter((w) => w.length > 2);
  const score = (s: string) => q.reduce((n, w) => (s.toLowerCase().includes(w) ? n + 1 : n), 0);
  const ranked = <T,>(xs: T[], text: (x: T) => string, n: number) =>
    xs.map((x, i) => ({ x, s: score(text(x)), i })).sort((a, b) => b.s - a.s || a.i - b.i).slice(0, n).map((r) => r.x);
  const all = mergeLessons(videos.map((v) => ({ ...v, keywords: v.keywords })));
  // Query-matched chapters, steps and verbatim code get a reserved share; whole code blocks only, never cut mid-block.
  const relevant: string[] = [];
  const reserve = Math.floor(maxChars * 0.6);
  let used = 0;
  const addRelevant = (line: string) => { if (used + line.length + 1 > reserve) return false; relevant.push(line); used += line.length + 1; return true; };
  if (q.length) {
    const chapters = videos.flatMap((v) => (v.chapters ?? []).map((c) => ({ ...c, video: v.title })));
    const chHits = ranked(chapters, (c) => `${c.title} ${c.summary} ${c.video}`, 10).filter((c) => score(`${c.title} ${c.summary} ${c.video}`) > 0);
    if (chHits.length) addRelevant(`RELEVANT CHAPTERS:\n${chHits.map((c) => `- [${c.video} @ ${c.timestamp}] ${c.title}${c.summary ? `: ${c.summary.slice(0, 140)}` : ""}`).join("\n")}`);
    const steps = videos.flatMap((v) => (v.actionableSteps ?? []).map((st) => ({ ...st, video: v.title })));
    for (const st of ranked(steps, (x) => `${x.title} ${x.steps.join(" ")}`, 4).filter((x) => score(`${x.title} ${x.steps.join(" ")}`) > 0)) {
      addRelevant(`STEPS SHOWN [${st.video} @ ${st.timestamp}] ${st.title}${st.phase === 'demo' ? ' PREVIEW ONLY — not an implementation step.' : ''}: ${st.steps.map((x, i) => `${i + 1}. ${x}`).join(" ")}`);
    }
    const code = videos.flatMap((v) => (v.codeSnippets ?? []).map((c) => ({ ...c, video: v.title })));
    const codeHits = ranked(code, (c) => `${c.title} ${c.language} ${c.code}`, 8).filter((c) => score(`${c.title} ${c.language} ${c.code}`) > 0);
    if (codeHits.length && addRelevant("VERBATIM CODE SHOWN ON SCREEN (quote exactly; never alter):")) {
      for (const c of codeHits) addRelevant(`[${c.video} @ ${c.timestamp || 'unverified time'}]${c.filePath ? ` ${c.filePath}` : ""} ${c.title} [phase=${c.phase ?? 'unknown'}; scope=${c.scope ?? 'unknown'}; context=${c.screenContext ?? 'unknown'}]${c.phase === 'demo' ? ' PREVIEW ONLY — not an implementation step.' : ''}${c.timingStatus === 'unverified' ? ' NO VERIFIED VIDEO TIMESTAMP.' : ''}\n\`\`\`${c.language}\n${c.code}\n\`\`\``);
      if (relevant.at(-1)?.startsWith("VERBATIM")) relevant.pop();
    }
    const errs = videos.flatMap((v) => (v.observedErrors ?? []).map((e) => ({ ...e, video: v.title })));
    const errHits = ranked(errs, (e) => `${e.title} ${e.errorText}`, 4).filter((e) => score(`${e.title} ${e.errorText}`) > 0);
    for (const e of errHits) addRelevant(`ERROR SHOWN ON SCREEN [${e.video} @ ${e.timestamp}]${e.filePath ? ` ${e.filePath}` : ""}: ${e.errorText.slice(0, 600)}${e.followUp ? `\nNext shown on screen: ${e.followUp.slice(0, 400)}` : ""}`);
  }
  // Core order puts the fixes first so a tight budget trims generic lists, never the corrections.
  const lines: string[] = [];
  lines.push(`PROJECT OUTLINE (${videos.length} videos): ${ranked(videos.map((v) => v.title), (t) => t, 12).join(" | ")}`);
  if (all.mistakes.length) {
    lines.push(`KNOWN MISTAKES IN THE VIDEOS AND THEIR VERIFIED FIXES — never present the mistaken version as correct; always give the fix:`);
    for (const m of ranked(all.mistakes, (m) => `${m.mistake} ${m.cause} ${m.fix}`, 8)) {
      lines.push(`- Mistake: ${m.mistake}${m.cause ? ` (cause: ${m.cause})` : ""} → Fix: ${m.fix}`);
    }
  }
  if (all.gotchas.length) lines.push(`PITFALLS TO WARN ABOUT: ${ranked(all.gotchas, (x) => x, 6).join("; ")}`);
  if (all.unresolvedProblems?.length) lines.push(`UNRESOLVED PROBLEMS — no correction verified in the video; do not invent a fix: ${ranked(all.unresolvedProblems, (m) => m.mistake, 8).map((m) => m.mistake).join('; ')}`);
  if (all.capabilities.length) lines.push(`WHAT THIS PROJECT COVERS: ${ranked(all.capabilities, (x) => x, 8).join("; ")}`);
  if (all.limits.length) lines.push(`OUT OF SCOPE (say so honestly instead of inventing): ${ranked(all.limits, (x) => x, 6).join("; ")}`);
  if (all.recommendations.length) lines.push(`MY RECOMMENDATIONS: ${ranked(all.recommendations, (x) => x, 6).join("; ")}`);
  const prereq = [...new Set(videos.flatMap((v) => v.prerequisites ?? []))];
  if (prereq.length) lines.push(`PREREQUISITES: ${ranked(prereq, (x) => x, 5).join("; ")}`);
  const models = [...new Set(videos.flatMap((v) => v.mentalModels ?? []))];
  if (models.length) lines.push(`MENTAL MODELS: ${ranked(models, (x) => x, 4).join("; ")}`);
  const tail = relevant.join("\n");
  const core = lines.join("\n").slice(0, Math.max(0, maxChars - tail.length - 1));
  return tail ? `${core}\n${tail}` : core;
}
