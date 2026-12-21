/** Shared, zero-AI evidence rules. Cleaning never reconstructs unseen code. */
export type ScreenMetadata = {
  phase?: "demo" | "build" | "explanation" | "unknown";
  scope?: "file" | "block" | "line" | "patch" | "unknown";
  screenContext?: "editor" | "terminal" | "browser_console" | "channel_chrome" | "slide" | "unknown";
  rawContent?: string;
  rawTimestamp?: string;
  timingStatus?: "unverified";
  evidenceStatus?: "unverified";
};

export function canonicalStamp(raw: unknown): string {
  const input = String(raw ?? "").trim();
  if (!input) return "";
  const range = input.split(/\s+(?:-|–|—|>)\s+/);
  if (range.length > 1) return range.map(canonicalStamp).join(" - ");
  const s = input.includes(":") && /[A-Za-z]/.test(input)
    ? input.split(":").filter((p) => /^\d+(?:\.\d+)?$/.test(p.trim())).join(":") : input;
  let seconds: number;
  if (/^\d+(?:\.\d+)?s?$/.test(s)) seconds = parseFloat(s);
  else {
    if (!/^\d+:\d{1,2}(?:\.\d+)?$|^\d+:\d{1,2}:\d{1,2}(?:\.\d+)?$/.test(s)) return input;
    const p = s.split(":").map(Number);
    const [a = 0, b = 0, c = 0] = p;
    if (b >= 60 || (p.length === 3 && c >= 60)) return input;
    seconds = p.length === 3 ? a * 3600 + b * 60 + c : a * 60 + b;
  }
  const t = Math.floor(seconds), h = Math.floor(t / 3600);
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${h ? `${pad(h)}:` : ""}${pad(Math.floor(t / 60) % 60)}:${pad(t % 60)}`;
}

export function stripCommandPrompt(raw: string): string {
  return raw.split("\n").map((line) => line
    .replace(/^[\w.-]+=[#>]\s*/u, "")
    .replace(/^(?:mysql|sqlite|ghci|node|irb|iex|redis)>\s*/iu, "")
    .replace(/^(?:python)?>>>\s*/iu, "")
    .replace(/^\d{1,3}(?:\.\d{1,3}){3}:\d+(?:\[\d+\])?>\s*/u, "")
    .replace(/^PS [^>\n]{1,200}>\s*/u, "")
    .replace(/^[\w.-]{1,40}@[\w.-]{1,60}(?::[^\s$#%]*)?\s?[$#%]\s*/u, "")
    .replace(/^[a-z][\w.-]{1,30}:(?:~[\w./-]*)?(?:\s?[$%#]\s*)?(?=[a-z.~/])/iu, "")
    .replace(/^[$%]\s+/u, "")).join("\n");
}

export function cleanCodeSnippet(raw: string, command = false): string {
  // Keep tabs/newlines/CR; literal escaped strings such as "\\u0001" are code.
  // eslint-disable-next-line no-control-regex
  let value = raw.replace(/[\x00-\x08\x0B\x0C\x0E-\x1F\x7F]/g, "");
  const lines = value.split("\n");
  const nonempty = lines.filter((line) => line.trim());
  // A bare leading number is legitimate Python/SQL/data. Only an explicit gutter
  // separator on every nonempty line is deterministic evidence of editor chrome.
  if (nonempty.length >= 2 && nonempty.every((line, i) => {
    const match = line.match(/^\s*(\d+)\s*\|\s?(.*)$/);
    const first = nonempty[0]?.match(/^\s*(\d+)\s*\|/);
    return match && first && Number(match[1]) === Number(first[1]) + i && !/^\d/.test(match[2] ?? '');
  })) {
    value = lines.map((line) => line.replace(/^\s*\d+\s*\|\s?/, "")).join("\n");
  }
  return command ? stripCommandPrompt(value) : value;
}

const CHANNEL_PITCH = /\b(notification bell|like (?:and|&) subscribe|smash (?:that|the) like|subscribe to (?:my|this|the) channel)\b/i;
/** Descriptions are retained for auditing, never promoted to verbatim code. */
export function isDescriptiveEvidence(content: string): boolean {
  return /^(?:refactoring instructions visible in slide|video clip featuring [^\n]+|(?:code|text|instructions) (?:visible|shown) (?:on screen|in (?:the )?slide))\.?$/i.test(content.trim());
}
export function isChannelChrome(item: { title?: unknown; filePath?: unknown; screenContext?: unknown }): boolean {
  return item.screenContext === "channel_chrome" || (!item.filePath && CHANNEL_PITCH.test(String(item.title ?? "")));
}

export function screenMetadata(raw: Record<string, unknown>): ScreenMetadata {
  const out: ScreenMetadata = { phase: 'unknown', scope: 'unknown', screenContext: 'unknown' };
  const phase = raw['phase'], scope = raw['scope'], context = raw['screenContext'];
  if (phase === 'demo' || phase === 'build' || phase === 'explanation' || phase === 'unknown') out.phase = phase;
  if (scope === 'file' || scope === 'block' || scope === 'line' || scope === 'patch' || scope === 'unknown') out.scope = scope;
  if (context === 'editor' || context === 'terminal' || context === 'browser_console' || context === 'channel_chrome' || context === 'slide' || context === 'unknown') out.screenContext = context;
  if (typeof raw['rawContent'] === 'string') out.rawContent = raw['rawContent'];
  if (typeof raw['rawTimestamp'] === 'string') out.rawTimestamp = raw['rawTimestamp'];
  if (raw['timingStatus'] === 'unverified') out.timingStatus = 'unverified';
  if (raw['evidenceStatus'] === 'unverified') out.evidenceStatus = 'unverified';
  return out;
}

/** Screen times are absolute by contract; never turn a stray time into invented proof. */
export function confineScreenTime<T extends ScreenMetadata & { timestamp: string }>(item: T, window: { start: number; end: number }): T & ScreenMetadata {
  const stamp = canonicalStamp(item.timestamp);
  const [a = 0, b = 0, c = 0] = stamp.split(':').map(Number);
  const seconds = /^\d+:\d{2}(?::\d{2})?$/.test(stamp) ? (stamp.split(':').length === 3 ? a * 3600 + b * 60 + c : a * 60 + b) : null;
  if (seconds != null && seconds >= window.start && seconds <= window.end) return { ...item, timestamp: stamp };
  return { ...item, timestamp: '', rawTimestamp: item.rawTimestamp ?? item.timestamp, timingStatus: 'unverified' };
}

/** Optional prose organization is never allowed to replace watched screen evidence. */
export function preserveScreenEvidence<T extends { screenItems?: unknown[]; lessons?: unknown; qaPairs?: unknown[]; knowledgeNodes?: unknown[] }>(source: T, organized: T): T {
  return { ...organized, screenItems: source.screenItems ?? [],
    ...(source.lessons !== undefined ? { lessons: source.lessons } : {}),
    ...(source.qaPairs !== undefined ? { qaPairs: source.qaPairs } : {}),
    ...(source.knowledgeNodes !== undefined ? { knowledgeNodes: source.knowledgeNodes } : {}),
  };
}

type EvidenceItem = ScreenMetadata & { timestamp: string; kind: string; content: string; filePath?: string; language?: string; url?: string; interaction?: string; steps?: string[]; embodied?: unknown };
/** Only collapse adjacent duplicate captures, never different files or later states. */
export function dedupeScreenItems<T extends EvidenceItem>(items: T[]): T[] {
  const out: T[] = [];
  const lastByKey = new Map<string, { index: number; seconds: number }>();
  for (const item of items) {
    const stamp = canonicalStamp(item.timestamp);
    const p = stamp.split(':').map(Number);
    const [a = 0, b = 0, c = 0] = p;
    const seconds = /^\d+:\d{2}(?::\d{2})?$/.test(stamp) ? (p.length === 3 ? a * 3600 + b * 60 + c : a * 60 + b) : null;
    const technical = item.kind === 'code' || item.kind === 'config';
    const family = technical && item.filePath ? 'file-code' : item.kind;
    const key = JSON.stringify([family, item.filePath ?? '', item.language ?? '', item.url ?? '', item.phase ?? '', item.scope ?? '', item.screenContext ?? '', item.content, item.interaction ?? '', item.steps ?? [], item.embodied ?? null]);
    const last = lastByKey.get(key);
    if (seconds != null && last && seconds >= last.seconds && seconds - last.seconds <= 15) continue;
    out.push(item);
    if (seconds != null) lastByKey.set(key, { index: out.length - 1, seconds });
  }
  return out;
}

export const SCREEN_EVIDENCE_RULES = `EVIDENCE CONTRACT:
- Capture all readable technical content; there is no numeric screen-item quota. Never invent items to fill a minute. A static slide needs one faithful record, not repeated logos.
- Copy the whole VISIBLE code block with visible imports/enclosing structure. Never invent off-screen imports, braces or missing lines to make it compile. Preserve partial edits as partial evidence.
- Every item must include phase, scope, and screenContext with one of the listed values; use unknown rather than omit these keys.
- content is readable text, not a placeholder such as "Refactoring instructions visible in slide". Put visual descriptions in image/ui records; never substitute a description for technical text. Preserve sponsor and channel observations as UI evidence, not technical instructions. A real /marker command or test identifier remains real evidence; never invent one from your instructions.
- steps contains verbatim ordered instructions only when the video explicitly shows or states their connection. Temporal proximity alone does not make commands a recipe. Use [] when no ordered sequence is evidenced.
- scope: file only when the entire file is visible; otherwise block, line, patch, or unknown. phase: demo for an explicitly shown finished preview, build for actual implementation, explanation for discussion, unknown when unclear. Demo code is evidence, not an earlier build step.
- screenContext: editor, terminal, browser_console, channel_chrome, slide, or unknown. command means an entered terminal/CLI/REPL command; browser JavaScript is code in browser_console, never a shell instruction. Genuine subscription APIs and Redis SUBSCRIBE are technical content, not channel chrome.
- Exclude editor gutter numbers from content without removing numbers that belong to code. Preserve indentation, case, comments, strings and every flag. Do not copy control-byte artifacts.
- Timestamp each state when that exact text becomes visible/completed, not at chunk start or the start of typing. Do not backdate a later full state. Whole-video MM:SS below one hour, HH:MM:SS thereafter. Stay inside the requested range. Uncertain time must be empty, not guessed.
- Channel overlays are UI observations only, never executable code; do not synthesize DOM click scripts from an animated subscribe button. Keep real development of such a button as editor code.
- A following edit is NOT a verified error fix without visible success or the instructor explicitly connecting it. Keep unresolved errors and partial evidence honestly.`;