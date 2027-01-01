type Issue = {
  part: number;
  reason: "missing" | "empty" | "skipped" | "repeat";
  original: number | null;
};
const fields: Record<string, string[]> = {
  knowledge: [],
  transcript: ["speech"],
  journal: ["text"],
  scenes: ["description"],
  screenText: ["text"],
  screenItems: ["content", "url"],
  knowledgeNodes: ["concept_title", "detailed_explanation"],
  qaPairs: ["question", "answer"],
  entities: ["name"],
};
function clean(value: unknown) {
  return typeof value === "string"
    ? value.normalize("NFKC").trim().replace(/\s+/gu, " ").toLowerCase()
    : "";
}
// Compare the full text across channels, ignoring absolute timestamps and speaker IDs.
// Never return checkpoint content or the comparison keys to the browser.
export function inspectQuality(parts: unknown[], processed: number, total: number) {
  const planned = Math.max(0, Math.trunc(total));
  const expected = Math.min(planned, Math.max(0, Math.trunc(processed)));
  const checked = parts.length ? expected : 0;
  const issues: Issue[] = [];
  const seen = new Map<string, number>();
  const notes = new Set<string>();
  let repeatedNotes = 0;
  for (let index = 0; index < checked; index++) {
    const part = index + 1;
    const row = parts[index] as Record<string, unknown> | null;
    if (!row || typeof row !== "object" || Array.isArray(row)) {
      issues.push({ part, reason: "missing", original: null });
      continue;
    }
    if (row["skipped"] === true) {
      issues.push({ part, reason: "skipped", original: null });
      continue;
    }
    const evidence: string[][] = [];
    for (const [channel, keys] of Object.entries(fields)) {
      const list = row[channel];
      if (!Array.isArray(list)) continue;
      for (const entry of list) {
        const text = keys.length
          ? keys
              .map((k) => clean(entry?.[k]))
              .join(" ")
              .trim()
          : clean(entry);
        if (!text) continue;
        evidence.push([channel, text]);
        if (channel === "knowledge") {
          if (notes.has(text)) repeatedNotes++;
          notes.add(text);
        }
      }
    }
    if (!evidence.length) {
      issues.push({ part, reason: "empty", original: null });
      continue;
    }
    const key = JSON.stringify(evidence);
    const original = seen.get(key);
    if (original) issues.push({ part, reason: "repeat", original });
    else seen.set(key, part);
  }
  const distinct = checked - issues.length;
  return {
    checked,
    distinct,
    pending: planned - expected,
    issues,
    repeatedNotes,
    score: checked
      ? Math.min(issues.length ? 99 : 100, Math.round((100 * distinct) / checked))
      : null,
  };
}
