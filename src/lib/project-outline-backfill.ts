import { z } from "zod";
import type { VideoOutline } from "./project-outline";
import { ARTIFACTS_VERSION, extractOutlineArtifacts, formatTimestamp, minedEvidence, parseTimestampSeconds } from "./outline-artifacts";

const evidence = z.object({ text: z.string().min(1), quote: z.string().min(12) });
export const OUTLINE_EXTRACTION_VERSION = 3;

// Typography/whitespace equivalence only: never fuzzy-match or remove words.
export function normalizeEvidence(text: string): string {
  return text.normalize("NFC").replace(/[\u2018\u2019]/g, "'").replace(/[\u201c\u201d]/g, '"').replace(/\s+/gu, " ").trim();
}

function sourceValues(value: unknown): string[] {
  if (typeof value === "string") return [value];
  if (Array.isArray(value)) return value.flatMap(sourceValues);
  if (value && typeof value === "object") return Object.values(value).flatMap(sourceValues);
  return [];
}
export const backfillSchema = z.object({
  summary: z.string().min(1),
  readMeFirst: z.string(),
  prerequisites: z.array(evidence),
  guidelines: z.array(evidence),
  architecturalDecisions: z.array(evidence),
  mentalModels: z.array(evidence),
  troubleshooting: z.array(evidence),
  milestones: z.array(evidence),
  chapters: z.array(z.object({ title: z.string(), timestamp: z.string(), keywords: z.array(z.string()), quote: z.string().min(12) })),
  keywords: z.array(z.string()),
  mistakes: z.array(z.object({ timestamp: z.string(), mistake: z.string().min(1), cause: z.string(), fix: z.string().min(1), mistakeQuote: z.string().min(12), fixQuote: z.string().min(12) })),
  gotchas: z.array(evidence),
  recommendations: z.array(evidence),
  capabilities: z.array(evidence),
  limits: z.array(evidence),
});

/** Full string traversal, never a prefix/sample: source quotes must occur in saved evidence. */
export function sourceStrings(value: unknown): string {
  if (typeof value === "string") return value;
  if (Array.isArray(value)) return value.map(sourceStrings).join("\n");
  if (value && typeof value === "object") return Object.values(value).map(sourceStrings).join("\n");
  return "";
}

/** Lossless JSON partitioning; every serialized character is sent exactly once. */
export function partitionPayload(payload: string, size = 350000): string[] {
  const parts: string[] = [];
  for (let offset = 0; offset < payload.length; offset += size) parts.push(payload.slice(offset, offset + size));
  return parts;
}

export function mergeBackfillParts(parts: z.infer<typeof backfillSchema>[]): z.infer<typeof backfillSchema> {
  const first = parts[0];
  if (!first) throw new Error("No completed outline segments.");
  const merged = { ...first, summary: parts.map((p) => p.summary).join("\n"), readMeFirst: parts.map((p) => p.readMeFirst).join("\n") };
  const fields = ["prerequisites", "guidelines", "architecturalDecisions", "mentalModels", "troubleshooting", "milestones", "chapters", "keywords", "mistakes", "gotchas", "recommendations", "capabilities", "limits"] as const;
  for (const field of fields) {
    // Distinct fields have different element types; assigning through a record preserves the parsed arrays.
    (merged as unknown as Record<string, unknown>)[field] = [...new Map(parts.flatMap((p) => p[field] as unknown[]).map((v) => [JSON.stringify(v), v])).values()];
  }
  return merged;
}

export function groundedOutline(raw: unknown, payload: unknown, title: string) {
  const parsed = backfillSchema.parse(raw);
  const values = sourceValues(payload);
  const normalized = values.map(normalizeEvidence);
  const verified = (quote: string) => {
    const candidate = normalizeEvidence(quote);
    return candidate.length >= 12 && normalized.some((value) => value.includes(candidate));
  };
  const items = (xs: z.infer<typeof evidence>[]) => xs.filter((x) => verified(x.quote));
  const mistakes = parsed.mistakes.filter((m) => verified(m.mistakeQuote) && verified(m.fixQuote));
  const chapters = parsed.chapters.filter((c) => verified(c.quote));
  const grounded = {
    ...parsed, mistakes, chapters,
    prerequisites: items(parsed.prerequisites), guidelines: items(parsed.guidelines),
    architecturalDecisions: items(parsed.architecturalDecisions), mentalModels: items(parsed.mentalModels),
    troubleshooting: items(parsed.troubleshooting), milestones: items(parsed.milestones),
    gotchas: items(parsed.gotchas), recommendations: items(parsed.recommendations),
    capabilities: items(parsed.capabilities), limits: items(parsed.limits),
  };
  const keywords = [...new Set([...parsed.keywords, ...chapters.flatMap((c) => c.keywords)].map((s) => s.trim().toLowerCase()).filter(Boolean))];
  // Code, step lists and the knowledge-node timeline come verbatim from saved evidence, never from the model.
  const artifacts = extractOutlineArtifacts(minedEvidence(payload));
  const auditChapters = chapters
    .map((c) => ({ title: c.title, seconds: parseTimestampSeconds(c.timestamp), summary: "" }))
    .map((c) => ({ ...c, timestamp: formatTimestamp(c.seconds) }));
  const video: VideoOutline = {
    title, summary: parsed.summary, keywords, mistakes,
    gotchas: grounded.gotchas.map((x) => x.text), recommendations: grounded.recommendations.map((x) => x.text),
    capabilities: grounded.capabilities.map((x) => x.text), limits: grounded.limits.map((x) => x.text),
    artifactsVersion: ARTIFACTS_VERSION, codeSnippets: artifacts.codeSnippets, actionableSteps: artifacts.actionableSteps,
    ...(artifacts.observedErrors.length ? { observedErrors: artifacts.observedErrors } : {}),
    chapters: artifacts.chapters.length >= auditChapters.length ? artifacts.chapters : auditChapters,
    prerequisites: grounded.prerequisites.map((x) => x.text), mentalModels: grounded.mentalModels.map((x) => x.text),
  };
  const fields = ["prerequisites", "guidelines", "architecturalDecisions", "mentalModels", "troubleshooting", "milestones", "gotchas", "recommendations", "capabilities", "limits", "mistakes", "chapters"] as const;
  const evidenceAudit = Object.fromEntries(fields.map((field) => [field, {
    proposed: parsed[field].length, retained: grounded[field].length,
    rejected: parsed[field].length - grounded[field].length,
  }]));
  return { ...video, readMeFirst: grounded.readMeFirst, auditChapters: chapters, evidence: grounded,
    validation: { extractionVersion: OUTLINE_EXTRACTION_VERSION, sourceStringCount: values.length, evidenceAudit, semanticCompletenessVerified: false } };
}
/** Adds deterministic artifacts to an already-audited entry; Gemini-audited chapters convert to the timeline shape. */
export function enrichVideoArtifacts(entry: Record<string, unknown>, payload: unknown): Record<string, unknown> {
  const artifacts = extractOutlineArtifacts(minedEvidence(payload));
  const oldChapters = Array.isArray(entry["chapters"]) ? (entry["chapters"] as Array<Record<string, unknown>>) : [];
  const audit = oldChapters
    .filter((c) => typeof c["title"] === "string")
    .map((c) => {
      const seconds = typeof c["seconds"] === "number" ? (c["seconds"] as number) : parseTimestampSeconds(c["timestamp"]);
      return { title: String(c["title"]), seconds, timestamp: formatTimestamp(seconds), summary: typeof c["summary"] === "string" ? (c["summary"] as string) : "" };
    });
  const ev = (entry["evidence"] ?? {}) as Record<string, Array<{ text?: string }> | undefined>;
  const texts = (k: string) => (ev[k] ?? []).map((x) => x.text ?? "").filter(Boolean);
  return {
    ...entry,
    codeSnippets: artifacts.codeSnippets,
    artifactsVersion: ARTIFACTS_VERSION,
    actionableSteps: artifacts.actionableSteps,
    ...(artifacts.observedErrors.length ? { observedErrors: artifacts.observedErrors } : {}),
    chapters: artifacts.chapters.length >= audit.length ? artifacts.chapters : audit,
    ...(oldChapters.length && !("auditChapters" in entry) ? { auditChapters: oldChapters } : {}),
    prerequisites: Array.isArray(entry["prerequisites"]) ? entry["prerequisites"] : texts("prerequisites"),
    mentalModels: Array.isArray(entry["mentalModels"]) ? entry["mentalModels"] : texts("mentalModels"),
  };
}
