import { supabase } from "@/integrations/supabase/client";
import { searchPeople } from "@/lib/friends";

export type ChatDirectoryItem = {
  id: string;
  kind: "persona" | "account" | "project" | "chat";
  title: string;
  subtitle: string;
  image: string | null;
  updatedAt: string;
};

type ProjectRow = {
  id: string;
  title: string;
  creator_name: string;
  creator_avatar_url: string | null;
  cover_url: string | null;
  persona_id: string | null;
  updated_at: string;
};
type PersonaRow = { id: string; name: string; handle: string; avatar_url: string | null; updated_at: string };
type ContentImageRow = { project_id: string; youtube_id: string; thumbnail_url: string | null; created_at: string };

export function parseChatSearch(raw: string) {
  const value = raw.trim();
  const mode = value.startsWith("@") ? "people" : value.startsWith("#") ? "projects" : "all";
  return { mode, term: value.replace(/^[@#]/, "").trim().toLocaleLowerCase() } as const;
}

function matchRank(item: ChatDirectoryItem, term: string) {
  if (!term) return 0;
  const title = item.title.toLocaleLowerCase();
  const subtitle = item.subtitle.toLocaleLowerCase().replace(/^@/, "");
  if (title.startsWith(term)) return 0;
  if (subtitle.startsWith(term)) return 1;
  if (title.includes(term)) return 2;
  if (subtitle.includes(term)) return 3;
  return -1;
}

/** Loaded rows filter synchronously; prefix matches always precede substring matches. */
export function filterChatDirectory(items: ChatDirectoryItem[], raw: string): ChatDirectoryItem[] {
  const { mode, term } = parseChatSearch(raw);
  if (!term && mode !== "projects") return [];
  return items
    .filter((item) => mode === "people" ? item.kind === "persona" || item.kind === "account" : mode === "projects" ? item.kind === "project" : true)
    .map((item) => ({ item, rank: matchRank(item, term) }))
    .filter(({ rank }) => rank >= 0)
    .sort((a, b) => a.rank - b.rank || b.item.updatedAt.localeCompare(a.item.updatedAt) || a.item.title.localeCompare(b.item.title))
    .map(({ item }) => item);
}

export function mergeChatDirectory(...groups: ChatDirectoryItem[][]): ChatDirectoryItem[] {
  const out = new Map<string, ChatDirectoryItem>();
  for (const item of groups.flat()) {
    const key = `${item.kind}:${item.id}`;
    if (!out.has(key)) out.set(key, item);
  }
  return [...out.values()];
}

function safeRemoteImage(value: string | null) {
  return value && /^https?:\/\//i.test(value) ? value : null;
}

function contentImage(row: ContentImageRow | undefined) {
  const stored = safeRemoteImage(row?.thumbnail_url ?? null);
  if (stored) return stored;
  return row?.youtube_id && /^[\w-]{11}$/.test(row.youtube_id) ? `https://i.ytimg.com/vi/${row.youtube_id}/hqdefault.jpg` : null;
}

async function latestProjectImages(projects: ProjectRow[]) {
  const latest = new Map<string, ContentImageRow>();
  for (let start = 0; start < projects.length; start += 60) {
    const ids = projects.slice(start, start + 60).map((p) => p.id);
    if (!ids.length) continue;
    const { data } = await supabase
      .from("project_content")
      .select("project_id,youtube_id,thumbnail_url,created_at")
      .in("project_id", ids)
      .eq("kind", "VISUAL_CONTENT")
      .order("created_at", { ascending: false })
      .limit(1000);
    for (const row of data ?? []) if (!latest.has(row.project_id)) latest.set(row.project_id, row);
  }
  return latest;
}

function projectItem(project: ProjectRow, latest: Map<string, ContentImageRow>): ChatDirectoryItem {
  return {
    id: `project:${project.id}`,
    kind: "project",
    title: project.title || project.creator_name || "Project",
    subtitle: project.creator_name,
    image: safeRemoteImage(project.cover_url) ?? contentImage(latest.get(project.id)) ?? safeRemoteImage(project.creator_avatar_url),
    updatedAt: project.updated_at,
  };
}

function personaItems(personas: PersonaRow[], projects: ProjectRow[], latest: Map<string, ContentImageRow>): ChatDirectoryItem[] {
  return personas.map((persona) => {
    const project = projects.find((item) => item.persona_id === persona.id);
    return {
      id: `persona:${persona.id}`,
      kind: "persona",
      title: persona.name,
      subtitle: persona.handle ? `@${persona.handle.replace(/^@/, "")}` : "",
      image: safeRemoteImage(persona.avatar_url) ?? (project ? projectItem(project, latest).image : null),
      updatedAt: persona.updated_at,
    };
  });
}

function cleanTerm(term: string) {
  return term.replace(/[%_,().*\\",:;]/g, " ").trim().slice(0, 40);
}

/** Bounded, lightweight directory lookup. RLS determines visible public and owned rows. */
export async function loadChatDirectory(raw: string): Promise<ChatDirectoryItem[]> {
  const { mode, term: rawTerm } = parseChatSearch(raw);
  const term = cleanTerm(rawTerm);
  const wantPeople = mode !== "projects" && !!term;
  const wantProjects = mode !== "people";
  const wantPersonas = mode !== "projects";

  let projectQuery = supabase
    .from("projects")
    .select("id,title,creator_name,creator_avatar_url,cover_url,persona_id,updated_at")
    .order("updated_at", { ascending: false })
    .limit(40);
  if (term) projectQuery = projectQuery.or(`title.ilike.%${term}%,creator_name.ilike.%${term}%`);
  let personaQuery = supabase
    .from("creator_personas")
    .select("id,name,handle,avatar_url,updated_at")
    .order("updated_at", { ascending: false })
    .limit(40);
  if (term) personaQuery = personaQuery.or(`name.ilike.%${term}%,handle.ilike.%${term}%`);

  const [projectResult, personaResult, people] = await Promise.all([
    wantProjects ? projectQuery : Promise.resolve({ data: [] as ProjectRow[] }),
    wantPersonas ? personaQuery : Promise.resolve({ data: [] as PersonaRow[] }),
    wantPeople ? searchPeople(term).catch(() => []) : Promise.resolve([]),
  ]);
  let projectRows = (projectResult.data ?? []) as ProjectRow[];
  const personaRows = (personaResult.data ?? []) as PersonaRow[];
  const missingPersonaIds = personaRows.filter((persona) => !projectRows.some((project) => project.persona_id === persona.id)).map((persona) => persona.id);
  if (missingPersonaIds.length) {
    const { data } = await supabase
      .from("projects")
      .select("id,title,creator_name,creator_avatar_url,cover_url,persona_id,updated_at")
      .in("persona_id", missingPersonaIds)
      .order("updated_at", { ascending: false })
      .limit(1000);
    projectRows = [...projectRows, ...((data ?? []) as ProjectRow[])];
  }
  const latest = await latestProjectImages(projectRows);
  const projects = projectRows.map((project) => projectItem(project, latest));
  const personas = personaItems(personaRows, projectRows, latest);
  const accounts: ChatDirectoryItem[] = people.map((person) => ({
    id: person.id,
    kind: "account",
    title: person.name,
    subtitle: person.username ? `@${person.username}` : "",
    image: person.avatar,
    updatedAt: "",
  }));
  return mergeChatDirectory(personas, accounts, projects);
}

/** Images for existing inbox Mind threads, including private owned projects through RLS. */
export async function loadMindImages(mindIds: string[]): Promise<Map<string, string>> {
  const projectIds = [...new Set(mindIds.filter((id) => id.startsWith("project:")).map((id) => id.slice(8)))];
  const personaIds = [...new Set(mindIds.filter((id) => id.startsWith("persona:")).map((id) => id.slice(8)))];
  const projectRows: ProjectRow[] = [];
  const personaRows: PersonaRow[] = [];
  for (let start = 0; start < Math.max(projectIds.length, personaIds.length); start += 60) {
    const pIds = projectIds.slice(start, start + 60);
    const personaChunk = personaIds.slice(start, start + 60);
    const [byId, byPersona, personaResult] = await Promise.all([
      pIds.length ? supabase.from("projects").select("id,title,creator_name,creator_avatar_url,cover_url,persona_id,updated_at").in("id", pIds) : Promise.resolve({ data: [] as ProjectRow[] }),
      personaChunk.length ? supabase.from("projects").select("id,title,creator_name,creator_avatar_url,cover_url,persona_id,updated_at").in("persona_id", personaChunk).order("updated_at", { ascending: false }).limit(1000) : Promise.resolve({ data: [] as ProjectRow[] }),
      personaChunk.length ? supabase.from("creator_personas").select("id,name,handle,avatar_url,updated_at").in("id", personaChunk) : Promise.resolve({ data: [] as PersonaRow[] }),
    ]);
    projectRows.push(...((byId.data ?? []) as ProjectRow[]), ...((byPersona.data ?? []) as ProjectRow[]));
    personaRows.push(...((personaResult.data ?? []) as PersonaRow[]));
  }
  const uniqueProjects = [...new Map(projectRows.map((project) => [project.id, project])).values()];
  const latest = await latestProjectImages(uniqueProjects);
  const items = projectItemList(uniqueProjects, latest);
  const images = new Map(items.map((item) => [item.id, item.image]).filter((entry): entry is [string, string] => !!entry[1]));
  for (const persona of personaRows) {
    const project = uniqueProjects.find((item) => item.persona_id === persona.id);
    const image = safeRemoteImage(persona.avatar_url) ?? (project ? projectItem(project, latest).image : null);
    if (image) images.set(`persona:${persona.id}`, image);
  }
  return images;
}

function projectItemList(projects: ProjectRow[], latest: Map<string, ContentImageRow>) {
  return projects.map((project) => projectItem(project, latest));
}
