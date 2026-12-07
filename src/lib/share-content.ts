export type ShareContent = {
  kind: "video" | "project" | "mind";
  id: string;
  title: string;
  url: string;
  creator?: string | undefined;
  image?: string | null | undefined;
  handle?: string | undefined;
  topics?: string[] | undefined;
  mindId?: string | null | undefined;
  projectId?: string | null | undefined;
  projectTitle?: string | undefined;
  personaId?: string | null | undefined;
};

export function shareUrl(raw: string): string {
  try {
    const url = new URL(raw, "https://ever-mind.dev");
    return ["http:", "https:"].includes(url.protocol) ? url.href : "";
  } catch { return ""; }
}

export function participantId(content: ShareContent): string | null {
  if (content.kind === "video") return null;
  return content.mindId || `${content.kind === "mind" ? "persona" : "project"}:${content.id}`;
}

const bareId = (id: string) => id.replace(/^(video|project|persona|mind):/, "");

/** Share destinations never depend on the source video's external URL. */
export function evermindShareUrl(content: ShareContent, origin: string): string {
  const url = new URL("/", origin);
  if (content.kind === "video") {
    url.searchParams.set("video", bareId(content.id));
    const project = content.projectId || (content.mindId?.startsWith("project:") ? bareId(content.mindId) : null);
    if (project) url.searchParams.set("project", bareId(project));
  } else {
    url.searchParams.set("mind", content.mindId || `${content.kind === "project" ? "project" : "persona"}:${bareId(content.id)}`);
    url.searchParams.set("name", content.title);
  }
  return url.href;
}

export function shareTargets(content: ShareContent): ShareContent[] {
  const targets = [content];
  const project = content.projectId || (content.mindId?.startsWith("project:") ? bareId(content.mindId) : null);
  const persona = content.personaId || (content.mindId?.startsWith("persona:") ? bareId(content.mindId) : null);
  if (content.kind === "video" && project) targets.push({ ...content, kind: "project", id: bareId(project), mindId: `project:${bareId(project)}`, title: content.projectTitle || content.title });
  if (content.kind !== "mind" && persona) targets.push({ ...content, kind: "mind", id: bareId(persona), mindId: `persona:${bareId(persona)}`, title: content.creator || content.title });
  return targets;
}

export function uniqueShareRooms<T extends { id: string }>(rooms: T[]): T[] {
  const seen = new Set<string>();
  return rooms.filter((room) => {
    const key = room.id;
    if (seen.has(key)) return false;
    seen.add(key); return true;
  });
}

export function matchesSharedVideo(item: { id: string; contentId?: string; youtubeId?: string | null }, video: string | undefined): boolean {
  return !!video && (item.contentId === video || item.id === video || item.youtubeId === video);
}