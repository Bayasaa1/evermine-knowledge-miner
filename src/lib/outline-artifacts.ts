/**
 * Deterministic, zero-AI extraction of reusable artifacts from saved mined
 * evidence: verbatim on-screen code/commands, step lists and a timeline of
 * chapters. Pure helpers only — every value is copied from saved evidence.
 */

export type CodeSnippet = { title: string; language: string; code: string; timestamp: string; seconds: number; kind?: "code" | "command" | "config"; filePath?: string };
/** An error/warning shown on screen, verbatim, with the next on-screen code/command as the visible follow-up. */
export type ObservedError = { title: string; errorText: string; timestamp: string; seconds: number; filePath?: string; followUp?: string };
export type ActionableStep = { title: string; steps: string[]; timestamp: string; seconds: number };
export type ChapterMarker = { title: string; timestamp: string; seconds: number; summary: string };
/** Bump when deterministic extraction changes so maintenance re-derives saved outlines at zero AI cost. */
export const ARTIFACTS_VERSION = 3;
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

/** Seconds → "MM:SS", or "H:MM:SS" past one hour. */
export function formatTimestamp(seconds: number): string {
  if (!Number.isFinite(seconds) || seconds < 0) return "";
  const t = Math.floor(seconds);
  const h = Math.floor(t / 3600), m = Math.floor((t % 3600) / 60), sec = t % 60;
  const pad = (n: number) => String(n).padStart(2, "0");
  return h ? `${h}:${pad(m)}:${pad(sec)}` : `${pad(m)}:${pad(sec)}`;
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
  const [first = "", ...rest] = cmd.split("\n");
  const cleaned = first
    .replace(/^PS [^>\n]{1,200}>\s*/u, "")
    .replace(/^[\w.-]{1,40}@[\w.-]{1,60}(?::[^\s$#%]*)?\s?[$#%]\s*/u, "")
    .replace(/^[a-z][\w.-]{1,30}:(?:~[\w./-]*)?(?:\s?[$%#]\s*)?(?=[a-z.~/])/iu, "")
    .replace(/^[$%]\s+/u, "");
  return [cleaned, ...rest].join("\n");
}
/** Only unambiguous channel pitches are chrome; bare "subscribe" is often real code. */
const CHANNEL_UI = /\b(notification bell|like (?:and|&) subscribe|smash (?:that|the) like|subscribe to (?:my|this|the) channel)\b/i;

export function extractOutlineArtifacts(input: { screenItems?: unknown[]; knowledgeNodes?: unknown[]; durationSeconds?: number }): OutlineArtifacts {
  const items = (input.screenItems ?? []).map(rec);
  const nodes = (input.knowledgeNodes ?? []).map(rec);
  const nodeEnds = nodes.map((n) => parseTimestampSeconds(n["timestamp_end"] ?? n["timestamp_start"]));
  // A known video length is the truth; otherwise infer it from the latest plausible stamp.
  const maxSeconds = input.durationSeconds && input.durationSeconds > 0
    ? Math.ceil(input.durationSeconds)
    : Math.max(0, ...nodeEnds, ...items.map((i) => parseTimestampSeconds(i["timestamp"])).filter((n) => n >= 0 && n < 6 * 3600));

  // Code: verbatim content of code-typed screen items with a real language or multi-line body.
  const seenCode = new Set<string>();
  const codeSnippets: CodeSnippet[] = [];
  for (const it of items) {
    const kind = String(it["kind"] ?? "");
    const raw = typeof it["content"] === "string" ? (it["content"] as string).replace(/\s+$/u, "") : "";
    const code = kind === "command" ? stripShellPrompt(raw) : raw;
    const language = text(it["language"], 30).toLowerCase();
    const technical = kind === "code" || kind === "command" || kind === "config";
    // Short commands ("ls", "bun dev") are deliberate steps, never noise.
    if (!code.trim() || (kind !== "command" && code.trim().length < 4)) continue;
    if (!technical && !(language && CODE_LANG.test(language))) continue;
    const filePathRaw = text(it["filePath"], 300);
    if (!filePathRaw && CHANNEL_UI.test(String(it["title"] ?? ""))) continue;
    const key = code.replace(/\s+/g, " ").toLowerCase();
    if (seenCode.has(key)) continue;
    seenCode.add(key);
    const seconds = stampSeconds(it["timestamp"], maxSeconds);
    const filePath = stripShellPrompt(filePathRaw).replace(/\s*[$#%>]$/u, "").trim();
    codeSnippets.push({
      title: text(it["title"], 160), language, code, timestamp: formatTimestamp(seconds), seconds,
      kind: kind === "command" || kind === "config" ? kind : "code",
      ...(filePath ? { filePath } : {}),
    });
  }

  // Steps: lesson/text items that carry an explicit ordered step list (agendas, recipes, protocols).
  const seenSteps = new Set<string>();
  const actionableSteps: ActionableStep[] = [];
  for (const it of items) {
    const steps = Array.isArray(it["steps"]) ? (it["steps"] as unknown[]).map((s) => text(s, 1000)).filter(Boolean) : [];
    if (steps.length < 2) continue;
    const key = steps.join("|").toLowerCase();
    if (seenSteps.has(key)) continue;
    seenSteps.add(key);
    const seconds = stampSeconds(it["timestamp"], maxSeconds);
    actionableSteps.push({ title: text(it["title"], 160) || steps[0]!.slice(0, 160), steps, timestamp: formatTimestamp(seconds), seconds });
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
  // File state: an earlier snippet of the same file fully contained in a later one is an intermediate state.
  const norm = (c: string) => c.replace(/\s+/g, " ").trim();
  for (let i = codeSnippets.length - 1; i >= 0; i--) {
    const a = codeSnippets[i]!;
    if (!a.filePath) continue;
    const na = norm(a.code);
    if (codeSnippets.some((b, j) => j > i && b.filePath === a.filePath && b.code.length > a.code.length && norm(b.code).includes(na))) codeSnippets.splice(i, 1);
  }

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
    const next = codeSnippets.find((c) => c.seconds >= seconds && c.seconds - seconds <= 300
      && !norm(c.code).toLowerCase().includes(key) && !key.includes(norm(c.code).toLowerCase()));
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
