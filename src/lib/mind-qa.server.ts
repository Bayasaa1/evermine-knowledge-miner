import { isValidUuid } from "./mind-id";
/**
 * Creator-written extras for a project mind: official stances (Q&A), bio,
 * tags and greeting. Read with the service client, but only for PUBLISHED
 * projects, and only creator-authored fields are returned.
 */
export type CreatorExtras = {
  personaName: string;
  /** The project's creation category — drives which diagnostic chip chat shows. */
  category: string;
  bio: string;
  greeting: string;
  tags: string[];
  qa: { question: string; answer: string; suggest: boolean }[];
  topics: string[];
  /** Real questions asked in the mined videos. */
  minedQuestions: string[];
  /** Root-map sub-branches per topic, so chat can dig deeper inside one branch. */
  branches: Record<string, string[]>;
  topicAliases?: Record<string, string[]>;
};

type MapTopic = { id: string; title: string; summary?: string; group?: string; parentId?: string; facts?: unknown[] };
const words = (s: string) => new Set((s.toLowerCase().match(/[\p{L}\p{N}]+/gu) ?? []).filter((w) => w.length > 2));

/** Read-only: maps each chat topic to the Root-map branches it covers. */
export function branchesFor(topics: string[], mapTopics: MapTopic[]): Record<string, string[]> {
  const size = (t: MapTopic) => t.facts?.length ?? 0;
  const sorted = [...mapTopics].filter((t) => t.title).sort((a, b) => size(b) - size(a));
  const out: Record<string, string[]> = {};
  for (const topic of Array.from(new Set([...topics, ...sorted.map((t) => t.title)]))) {
    const w = words(topic);
    const exact = sorted.find((t) => t.title.toLowerCase() === topic.toLowerCase());
    let subs = exact ? sorted.filter((t) => t.parentId === exact.id) : [];
    if (!exact && !subs.length) {
      subs = sorted.filter((t) => {
        const tw = words(`${t.title} ${t.group ?? ""} ${t.summary ?? ""}`);
        return [...w].some((x) => tw.has(x) || [...tw].some((y) => y.startsWith(x.slice(0, 5)) && x.length >= 5));
      });
    }
    out[topic] = Array.from(new Set(subs.map((t) => t.title)));
  }
  return out;
}

export async function loadCreatorExtras(mindId: string): Promise<CreatorExtras | null> {
  if (!mindId.startsWith("project:")) return null;
  const projectId = mindId.slice(8);
  if (!isValidUuid(projectId)) return null;
  const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
  const { data: project } = await supabaseAdmin
    .from("projects")
    .select("id, user_id, persona_id, creator_name, published")
    .eq("id", projectId)
    .maybeSingle();
  if (!project || !project.published) return null;
  const [persona, qa, concepts, map, content] = await Promise.all([
    project.persona_id
      ? supabaseAdmin.from("creator_personas").select("name, bio, greeting, tags").eq("id", project.persona_id).eq("user_id", project.user_id).maybeSingle()
      : Promise.resolve({ data: null }),
    supabaseAdmin.from("mind_qa").select("question, answer, suggest").eq("project_id", projectId).order("sort").limit(50),
    supabaseAdmin.from("project_concepts").select("label, count").eq("project_id", projectId).order("count", { ascending: false }).limit(8),
    supabaseAdmin.from("mind_vaults").select("payload").eq("kind", "topics").eq("title", `topics:${projectId}`).limit(1).maybeSingle(),
    supabaseAdmin.from("project_content").select("category").eq("project_id", projectId).limit(50),
  ]);
  // The category most of the project's videos were mined under.
  const counts = new Map<string, number>();
  for (const row of (content.data ?? []) as { category?: string }[]) {
    const c = String(row.category ?? "knowledge");
    counts.set(c, (counts.get(c) ?? 0) + 1);
  }
  const category = [...counts.entries()].sort((a, b) => b[1] - a[1])[0]?.[0] ?? "knowledge";
  const mapTopics = ((map.data?.payload as { topics?: MapTopic[] } | null)?.topics ?? []);
  // Real Root-map topics (richest first) lead; generic concept labels fill in after.
  const rootTopics = mapTopics.filter((t) => t.title && !t.parentId)
    .sort((a, b) => (b.facts?.length ?? 0) - (a.facts?.length ?? 0)).map((t) => t.title);
  const topics = Array.from(new Set(rootTopics.length ? rootTopics : (concepts.data ?? []).map((c) => c.label).filter(Boolean)));
  const p = persona.data as { name: string; bio: string; greeting: string; tags: string[] } | null;
  const personaName = p?.name ?? project.creator_name ?? "";
  return {
    personaName,
    category,
    bio: p?.bio ?? "",
    greeting: p?.greeting ?? "",
    tags: p?.tags ?? [],
    qa: (qa.data ?? []).filter((r) => r.question.trim()),
    topics,
    branches: branchesFor(topics, mapTopics),
    // Entity routing is metadata only; no saved facts are changed or sent.
    topicAliases: Object.fromEntries(mapTopics.map((t) => {
      const facts = (t.facts ?? []) as { text?: string }[];
      const has = (word: string) => facts.some((f) => new RegExp(`\\b${word}\\b`, "i").test(f.text ?? ""));
      return [t.title, [...(has("grok") ? ["grok", "groq", "грок"] : []), ...(has("xai") ? ["xai", "x ai"] : [])]];
    }).sort((a, b) => {
      const richness = (entry: (string | string[])[]) => (mapTopics.find((t) => t.title === entry[0])?.facts as { text?: string }[] | undefined)?.filter((f) => /\bgrok\b|\bxai\b/i.test(f.text ?? "")).length ?? 0;
      return richness(b) - richness(a);
    })),
    minedQuestions: await loadMinedQuestions(supabaseAdmin, projectId, personaName),
  };
}

type Line = { who?: string; kind?: string; text?: string; speaker?: string; speech?: string };

/**
 * Real questions people asked the persona inside the project's videos
 * (interviewer/host lines ending in "?"). Read-only, deterministic, no AI.
 */
// eslint-disable-next-line @typescript-eslint/no-explicit-any
async function loadMinedQuestions(admin: any, projectId: string, personaName: string): Promise<string[]> {
  try {
    const { data } = await admin
      .from("mind_vaults")
      .select("qa:payload->result->qaPairs, journal:payload->result->journal")
      .eq("project_id", projectId)
      .eq("kind", "mine")
      .order("created_at", { ascending: false })
      .limit(12);
    const owner = personaName.trim().toLowerCase();
    const perVideo: string[][] = [];
    for (const row of (data ?? []) as { qa: unknown; journal: unknown }[]) {
      const found: string[] = [];
      for (const q of Array.isArray(row.qa) ? (row.qa as { question?: string }[]) : []) {
        if (q?.question) found.push(q.question.replace(/^Guest context:\s*/i, "").trim());
      }
      for (const l of Array.isArray(row.journal) ? (row.journal as Line[]) : []) {
        if ((l?.kind ?? "speech") !== "speech") continue;
        const who = String(l.who ?? l.speaker ?? "").trim();
        const lw = who.toLowerCase();
        if (!who || lw.startsWith("video:") || lw === "chat" || lw === "donation") continue;
        if (owner && (lw === owner || lw.startsWith(owner))) continue;
        const text = String(l.text ?? l.speech ?? "").trim();
        if (!text.endsWith("?") || text.length < 25 || text.length > 160) continue;
        if (text.split(/\s+/).length < 5) continue;
        found.push(text);
      }
      if (found.length) perVideo.push(found);
    }
    // Round-robin across videos, evenly spaced inside each, so chips stay varied.
    const picks: string[] = [];
    const seen = new Set<string>();
    for (let round = 0; round < 4 && picks.length < 12; round++) {
      for (const list of perVideo) {
        const idx = Math.floor(((round * 2 + 1) * list.length) / 8);
        const q = list[Math.min(idx, list.length - 1)];
        if (!q) continue;
        const key = q.toLowerCase();
        if (seen.has(key)) continue;
        seen.add(key);
        picks.push(q);
        if (picks.length >= 12) break;
      }
    }
    return picks;
  } catch {
    return [];
  }
}
