import { youtubeId } from "./import-sources";

export function singleVideoLink(raw: string) {
  const id = youtubeId(raw);
  // A shared watch URL can also contain a playlist. Never enqueue it implicitly.
  return id && /^[\w-]{11}$/.test(id) ? "https://www.youtube.com/watch?v=" + id : null;
}

type Persona = { id: string; name: string };
type Draft = { id: string; title: string; persona_id: string | null; published: boolean };
export const draftName = "Create · Drafts";

export function privateDestination(
  personas: Persona[],
  drafts: Draft[],
  personaId: string,
  projectId: string,
) {
  const persona = personaId
    ? personas.find((p) => p.id === personaId)
    : (personas.find((p) => p.name === "My Studio") ??
      (personas.length === 1 ? personas[0] : undefined));
  const project =
    persona &&
    drafts.find(
      (p) =>
        p.published === false &&
        p.persona_id === persona.id &&
        (projectId ? p.id === projectId : p.title === draftName),
    );
  if ((personaId && !persona) || (projectId && !project)) return null;
  return { persona, project };
}
