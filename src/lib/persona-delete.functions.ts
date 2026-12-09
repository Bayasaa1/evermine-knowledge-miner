import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";

import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { personaDeleteMindIds } from "./persona-delete-scope";

const input = z.object({
  personaId: z.string().uuid(),
  mode: z.enum(["keep", "all"]),
});

/**
 * Deletes one owned persona after the owner chose what happens to its work:
 * "keep" moves its projects to the main account, "all" removes them too.
 * Either way the persona's room seats and turns are cleared so it never
 * lingers in chats after deletion.
 */
export const deletePersonaWithChoice = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d) => input.parse(d))
  .handler(async ({ data, context }) => {
    const { supabase, userId } = context;
    const { data: persona, error: readError } = await supabase
      .from("creator_personas").select("id").eq("id", data.personaId).eq("user_id", userId).maybeSingle();
    if (readError) throw new Error(readError.message);
    if (!persona) throw new Error("Persona not found");

    const { data: projects, error: projectError } = await supabase
      .from("projects").select("id").eq("persona_id", data.personaId).eq("user_id", userId);
    if (projectError) throw new Error(projectError.message);
    const projectIds = (projects ?? []).map((p) => p.id);

    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const fail = (e: { message: string } | null) => { if (e) throw new Error(e.message); };

    if (data.mode === "all" && projectIds.length > 0) {
      fail((await supabaseAdmin.from("mining_jobs").delete().eq("user_id", userId).in("project_id", projectIds)).error);
      fail((await supabaseAdmin.from("mind_vaults").delete().eq("user_id", userId).in("project_id", projectIds)).error);
      fail((await supabaseAdmin.from("projects").delete().eq("user_id", userId).in("id", projectIds)).error);
    }
    if (data.mode === "all") {
      fail((await supabaseAdmin.from("mining_jobs").delete().eq("user_id", userId).eq("persona_id", data.personaId)).error);
      fail((await supabaseAdmin.from("mind_vaults").delete().eq("user_id", userId).eq("persona_id", data.personaId)).error);
    }

    const mindIds = personaDeleteMindIds(data.personaId, data.mode === "all" ? projectIds : []);
    // Only touch rooms the caller owns: other people's rooms are never modified.
    const { data: ownRooms, error: roomError } = await supabaseAdmin
      .from("chat_rooms").select("id").eq("owner_id", userId);
    fail(roomError);
    const roomIds = (ownRooms ?? []).map((r) => r.id);
    if (roomIds.length > 0) {
      fail((await supabaseAdmin.from("chat_room_minds").delete().in("room_id", roomIds).in("mind_id", mindIds)).error);
      fail((await supabaseAdmin.from("chat_rooms").update({ active_mind_id: null } as never).eq("owner_id", userId).in("active_mind_id", mindIds)).error);
    }

    fail((await supabase.from("creator_personas").delete().eq("id", data.personaId).eq("user_id", userId)).error);
    return { ok: true, mode: data.mode, projects: projectIds.length };
  });
