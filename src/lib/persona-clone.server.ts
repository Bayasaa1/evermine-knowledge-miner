import { isPersonaMindId, isProjectMindId } from "./mind-id";
/**
 * Server-side lookup of a persona's live clones.
 *
 * Clone rows are owner-only, so a listener's browser can never read them. The
 * call endpoints resolve the clone here instead, and only ever return the
 * engine id needed to speak — never keys, samples or settings.
 */
export type LiveClone = { engine: string; remoteId: string; ownerId: string };

export async function getLiveClone(mindId: string, kind: "voice" | "face"): Promise<LiveClone | null> {
  try {
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    return await resolveLiveClone(supabaseAdmin, mindId, kind);
  } catch {
    return null;
  }
}

export async function resolveLiveClone(db: typeof import("@/integrations/supabase/client.server").supabaseAdmin,
  mindId: string, kind: "voice" | "face"): Promise<LiveClone | null> {
  try {
    if (!isProjectMindId(mindId) && !isPersonaMindId(mindId)) return null;
    const id = mindId.slice(8);
    let personaId = id;
    let owner: string | undefined;
    if (isProjectMindId(mindId)) {
      const { data: project } = await db
        .from("projects")
        .select("persona_id,published,user_id")
        .eq("id", id)
        .maybeSingle();
      if (!project?.persona_id || !project.published) return null;
      personaId = project.persona_id;
      owner = project.user_id;
    }

    // A project may only borrow a persona its own creator owns; otherwise a
    // creator could point their project at someone else's cloned likeness.
    const { data: persona } = await db
      .from("creator_personas")
      .select("user_id")
      .eq("id", personaId)
      .maybeSingle();
    if (!persona || (owner && persona.user_id !== owner)) return null;
    if (isPersonaMindId(mindId)) {
      const { data } = await db.from("projects").select("id").eq("persona_id", id)
        .eq("user_id", persona.user_id).eq("published", true).limit(1).maybeSingle();
      if (!data) return null;
    }

    const { data: clone } = await db
      .from("persona_clones")
      .select("engine,remote_id,status,consent,user_id")
      .eq("persona_id", personaId)
      .eq("kind", kind).eq("user_id", persona.user_id).eq("status", "ready").eq("consent", true)
      .maybeSingle();
    if (!clone || clone.status !== "ready" || !clone.consent || !clone.remote_id) return null;
    if (clone.user_id !== persona.user_id) return null;
    // The clone's owner pays with their own voice key, never the platform.
    return { engine: clone.engine, remoteId: clone.remote_id, ownerId: clone.user_id };
  } catch {
    return null;
  }
}
