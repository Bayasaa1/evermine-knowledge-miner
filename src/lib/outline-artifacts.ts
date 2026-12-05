/**
 * Deterministic, zero-AI extraction of reusable artifacts from saved mined
 * evidence: verbatim on-screen code/commands, step lists and a timeline of
 * chapters. Pure helpers only — every value is copied from saved evidence.
 */

import { canonicalStamp, cleanCodeSnippet, dedupeScreenItems, isChannelChrome, isDescriptiveEvidence, screenMetadata, stripCommandPrompt, type ScreenMetadata } from "./screen-evidence";

export type CodeSnippet = ScreenMetadata & { title: string; language: string; code: string; timestamp: string; seconds: number; kind?: "code" | "command" | "config"; filePath?: string };
/** An error/warning shown on screen, verbatim, with the next on-screen code/command as the visible follow-up. */
export type ObservedError = { title: string; errorText: string; timestamp: string; seconds: number; filePath?: string; followUp?: string };
export type ActionableStep = ScreenMetadata & { title: string; steps: string[]; timestamp: string; seconds: number };
export type ChapterMarker = { title: string; timestamp: string; seconds: number; summary: string };
/** Bump when deterministic extraction changes so maintenance re-derives saved outlines at zero AI cost. */
export const ARTIFACTS_VERSION = 5;
export type OutlineArtifacts = { codeSnippets: CodeSnippet[]; actionableSteps: ActionableStep[]; chapters: ChapterMarker[]; observedErrors: ObservedError[] };

/** "76:48", "1:16:48", "4600s", "4600" → seconds; -1 when unreadable. */
export function parseTimestampSeconds(ts: unknown): number {
  const s = String(ts ?? "").trim();
  if (!s) return -1;
  if (/^\d+(\.\d+)?s?$/.test(s)) return Math.floor(parseFloat(s));
  const parts = s.split(":").map((p) => Number(p));
  if (parts.length < 2 || parts.length > 3 || parts.some((n) => !Number.isFinite(n) || n < 0)) return -1;
  const [a = 0, b = 0, c = 0] = parts;
  return Math.floor(parts.length === 3 ? a * 3600 + b * 60 + c : a * 60 + b);
}

/** Seconds → canonical "MM:SS", or "HH:MM:SS" past one hour. */
export function formatTimestamp(seconds: number): string {
  if (!Number.isFinite(seconds) || seconds < 0) return "";
  return canonicalStamp(seconds);
}

/** "20:05:00" inside a sub-hour video is MM:SS:frames; prefer the MM:SS reading when it fits. */
function stampSeconds(ts: unknown, maxSeconds: number): number {
  const s = String(ts ?? "").trim();
  const full = parseTimestampSeconds(s);
  const parts = s.split(":");
  if (parts.length === 3 && maxSeconds > 0 && full > maxSeconds) {
    const short = parseTimestampSeconds(`${parts[0]}:${parts[1]}`);
    if (short >= 0 && short <= maxSeconds) return short;
  }
  return full;
}

type Rec = Record<string, unknown>;
const rec = (v: unknown): Rec => (v && typeof v === "object" ? (v as Rec) : {});
const text = (v: unknown, max: number) => (typeof v === "string" ? v.trim().slice(0, max) : "");
const CODE_LANG = /^(nginx|shell|bash|sh|zsh|javascript|typescript|js|ts|jsx|tsx|python|py|sql|go|rust|java|c|cpp|c\+\+|csharp|c#|ruby|php|yaml|yml|json|toml|ini|dockerfile|docker|html|css|scss|kotlin|swift|lua|elixir|haskell|nim|zig|powershell|graphql|xml|makefile|hcl|terraform|conf|config|apache|vim|r|scala|dart)$/i;

/** Reads screenItems/knowledgeNodes from a mined result or a saved vault payload ({ result }). */
export function minedEvidence(payload: unknown): { screenItems: Rec[]; knowledgeNodes: Rec[] } {
  const root = rec(payload);
  const result = rec(root["result"] ?? root);
  const arr = (v: unknown) => (Array.isArray(v) ? v.map(rec) : []);
  return { screenItems: arr(result["screenItems"]), knowledgeNodes: arr(result["knowledgeNodes"]) };
}

/** Strips a captured shell prompt ("josh:", "user@host:~/app$", "PS C:\\x>", "$ ") from the first line of a command. */
export function stripShellPrompt(cmd: string): string {
  return stripCommandPrompt(cmd);
}
export function extractOutlineArtifacts(input: { screenItems?: unknown[]; knowledgeNodes?: unknown[]; durationSeconds?: number }): OutlineArtifacts {
  const items = (input.screenItems ?? []).map(rec);
  const nodes = (input.knowledgeNodes ?? []).map(rec);
  const nodeEnds = nodes.map((n) => parseTimestampSeconds(n["timestamp_end"] ?? n["timestamp_start"]));
  // A known video length is the truth; otherwise infer it from the latest plausible stamp.
  const maxSeconds = input.durationSeconds && input.durationSeconds > 0
    ? Math.ceil(input.durationSeconds)
    : Math.max(0, ...nodeEnds, ...items.map((i) => parseTimestampSeconds(i["timestamp"])).filter((n) => n >= 0 && n < 6 * 3600));

  // Code: verbatim content of code-typed screen items with a real language or multi-line body.
  const codeSnippets: CodeSnippet[] = [];
  for (const it of items) {
    const kind = String(it["kind"] ?? "");
    const raw = typeof it["content"] === "string" ? (it["content"] as string).replace(/\s+$/u, "") : "";
    const metadata = screenMetadata(it);
    const code = cleanCodeSnippet(raw, kind === "command" && metadata.screenContext !== "browser_console" && !/^(javascript|typescript|js|ts)$/i.test(String(it['language'] ?? '')));
    const language = text(it["language"], 30).toLowerCase();
    const technical = kind === "code" || kind === "command" || kind === "config";
    // Short commands ("ls", "bun dev") are deliberate steps, never noise.
    if (!code.trim() || metadata.evidenceStatus === 'unverified' || isDescriptiveEvidence(raw)) continue;
    if (isChannelChrome(it) || kind === 'ui' || kind === 'image') continue;
    if (!technical && !(language && CODE_LANG.test(language))) continue;
    const filePathRaw = text(it["filePath"], 300);
    const seconds = stampSeconds(it["timestamp"], maxSeconds);
    const filePath = stripShellPrompt(filePathRaw).replace(/\s*[$#%>]$/u, "").trim();
    codeSnippets.push({
      title: text(it["title"], 160), language, code, timestamp: formatTimestamp(seconds), seconds,
      kind: kind === "command" && (metadata.screenContext === "browser_console" || /^(javascript|typescript|js|ts)$/i.test(language)) ? "code" : kind === "command" || kind === "config" ? kind : "code",
      ...(filePath ? { filePath } : {}),
      ...metadata,
      ...(seconds < 0 ? { timingStatus: 'unverified' as const } : {}),
      ...(code !== raw && !metadata.rawContent ? { rawContent: raw } : {}),
    });
  }

  // Steps: lesson/text items that carry an explicit ordered step list (agendas, recipes, protocols).
  const seenSteps = new Set<string>();
  const actionableSteps: ActionableStep[] = [];
  for (const it of items) {
    if (isChannelChrome(it) || it['evidenceStatus'] === 'unverified') continue;
    const steps = Array.isArray(it["steps"]) ? (it["steps"] as unknown[]).map((s) => text(s, Infinity)).filter(Boolean) : [];
    if (steps.length < 2) continue;
    const metadata = screenMetadata(it);
    const key = JSON.stringify([steps, metadata.phase, metadata.scope, metadata.screenContext]);
    if (seenSteps.has(key)) continue;
    seenSteps.add(key);
    const seconds = stampSeconds(it["timestamp"], maxSeconds);
    actionableSteps.push({ title: text(it["title"], 160) || steps[0]?.slice(0, 160) || '', steps, timestamp: formatTimestamp(seconds), seconds, ...metadata });
  }

  // Chapters: confident knowledge nodes in time order, grouped into ~even windows across the whole video.
  const timed = nodes
    .filter((n) => !String(n["concept_title"] ?? "").startsWith("Guest context:"))
    .filter((n) => typeof n["confidence_score"] !== "number" || (n["confidence_score"] as number) >= 0.8)
    .map((n) => ({ title: text(n["concept_title"], 160), summary: text(n["detailed_explanation"], 300), seconds: stampSeconds(n["timestamp_start"], maxSeconds) }))
    .filter((n) => n.title && n.seconds >= 0)
    .sort((a, b) => a.seconds - b.seconds);
  const chapters: ChapterMarker[] = [];
  if (timed.length) {
    const span = Math.max(1, (timed[timed.length - 1]!.seconds) - timed[0]!.seconds);
    // One chapter per ~5 minutes of real content, with no ceiling: long videos keep every section.
    const target = Math.max(3, Math.round(span / 300));
    const gap = span / target;
    let lastStart = -Infinity;
    for (const n of timed) {
      if (n.seconds - lastStart < gap && chapters.length) continue;
      chapters.push({ title: n.title, timestamp: formatTimestamp(n.seconds), seconds: n.seconds, summary: n.summary });
      lastStart = n.seconds;
    }
  }

  codeSnippets.sort((a, b) => a.seconds - b.seconds);
  // Keep real file evolution and preview evidence; only duplicate captures collapse.
  const uniqueCode = dedupeScreenItems(codeSnippets.map((c) => ({ ...c, content: c.code, kind: c.kind ?? 'code' })));
  codeSnippets.splice(0, codeSnippets.length, ...uniqueCode.map(({ content: _content, ...c }) => c));
  const norm = (c: string) => c.replace(/\s+/g, " ").trim();

  // Errors: verbatim on-screen error output, paired with the next code/command shown after it.
  const seenErr = new Set<string>();
  const observedErrors: ObservedError[] = [];
  for (const it of items) {
    if (it["kind"] !== "error_log") continue;
    const errorText = typeof it["content"] === "string" ? (it["content"] as string).trim() : "";
    if (!errorText) continue;
    const key = errorText.replace(/\s+/g, " ").toLowerCase();
    if (seenErr.has(key)) continue;
    seenErr.add(key);
    const seconds = stampSeconds(it["timestamp"], maxSeconds);
    // The fix is the next shown code/command that is not the error text itself.
    const next = seconds >= 0 ? codeSnippets.find((c) => c.seconds > seconds && c.seconds - seconds <= 300 && c.phase !== 'demo'
      && (!it['filePath'] || c.filePath === it['filePath'])
      && !norm(c.code).toLowerCase().includes(key) && !key.includes(norm(c.code).toLowerCase()))
      : undefined;
    const filePath = text(it["filePath"], 300);
    observedErrors.push({
      title: text(it["title"], 160), errorText, timestamp: formatTimestamp(seconds), seconds,
      ...(filePath ? { filePath } : {}),
      ...(next ? { followUp: `${next.timestamp} ${next.code}` } : {}),
    });
  }
  observedErrors.sort((a, b) => a.seconds - b.seconds);
  actionableSteps.sort((a, b) => a.seconds - b.seconds);
  return { codeSnippets, actionableSteps, chapters, observedErrors };
}
