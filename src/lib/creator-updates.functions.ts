import { resolveNotificationHref } from "./notification-links";
/**
 * Creator updates and read receipts.
 */
import { createServerFn } from "@tanstack/react-start";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";

export const createUpdate = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator(
    (input: {
      projectId: string;
      mindId: string;
      title: string;
      body: string;
      kind?: "content" | "version" | "note";
    }) => input,
  )
  .handler(async ({ data, context }) => {
    const { supabase, userId } = context;
    const { error } = await supabase.from("creator_updates").insert({
      creator_user_id: userId,
      project_id: data.projectId,
      mind_id: data.mindId,
      title: data.title,
      body: data.body,
      kind: data.kind ?? "note",
    });
    if (error) throw error;
    return { ok: true };
  });

export const listCreatorUpdates = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: { creatorUserId: string }) => input)
  .handler(async ({ data, context }) => {
    const { supabase } = context;
    const { data: rows, error } = await supabase
      .from("creator_updates")
      .select("*")
      .eq("creator_user_id", data.creatorUserId)
      .order("created_at", { ascending: false });
    if (error) throw error;
    return rows ?? [];
  });

export const listProjectUpdates = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: { projectId: string }) => input)
  .handler(async ({ data, context }) => {
    const { supabase } = context;
    const { data: rows, error } = await supabase
      .from("creator_updates")
      .select("*")
      .eq("project_id", data.projectId)
      .order("created_at", { ascending: false });
    if (error) throw error;
    return rows ?? [];
  });

export const listUnreadUpdates = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    const { supabase, userId } = context;
    const { data: subs, error: subErr } = await supabase
      .from("mind_purchases")
      .select("mind_id")
      .eq("user_id", userId);
    if (subErr) throw subErr;
    const { data: active, error: subscriptionError } = await supabase
      .from("subscriptions")
      .select("target_type,target_id")
      .eq("user_id", userId)
      .or(`expires_at.is.null,expires_at.gt.${new Date().toISOString()}`);
    if (subscriptionError) throw subscriptionError;
    const mindIds = [
      ...new Set([
        ...(subs ?? []).map((s) => s.mind_id),
        ...(active ?? []).flatMap((s) =>
          s.target_type === "project"
            ? [s.target_id, "project:" + s.target_id]
            : s.target_type === "persona"
              ? ["persona:" + s.target_id]
              : [],
        ),
      ]),
    ];
    if (mindIds.length === 0) return [];
    const { data: rows, error } = await supabase
      .from("creator_updates")
      .select("*")
      .in("mind_id", mindIds)
      .order("created_at", { ascending: false })
      .limit(50);
    if (error) throw error;
    const updateIds = (rows ?? []).map((r) => r.id);
    if (!updateIds.length) return [];
    const { data: reads, error: readError } = await supabase
      .from("update_reads")
      .select("update_id")
      .eq("user_id", userId)
      .in("update_id", updateIds);
    if (readError) throw readError;
    const readSet = new Set((reads ?? []).map((r) => r.update_id));
    const unread = (rows ?? [])
      .filter((r) => !readSet.has(r.id))
      .map((row) => ({
        row,
        link: resolveNotificationHref({
          kind: "creator_update",
          projectId: row.project_id,
          mindId: row.mind_id,
        }),
      }));
    async function existing(
      table: "projects" | "creator_personas",
      route: "/project/$id" | "/persona/$id",
    ) {
      const ids = unread.flatMap(({ link }) =>
        link.to === route && link.params ? [link.params.id] : [],
      );
      if (!ids.length) return new Set<string>();
      const result = await supabase.from(table).select("id").in("id", ids);
      if (result.error) throw result.error;
      return new Set(result.data.map((r) => r.id));
    }
    const [projects, personas] = await Promise.all([
      existing("projects", "/project/$id"),
      existing("creator_personas", "/persona/$id"),
    ]);
    return unread.map(({ row, link }) => ({
      ...row,
      targetExists:
        link.to === "/project/$id"
          ? projects.has(link.params.id)
          : link.to === "/persona/$id" && personas.has(link.params.id),
    }));
  });

export const markUpdateRead = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: { updateId: string }) => input)
  .handler(async ({ data, context }) => {
    const { supabase, userId } = context;
    const { error } = await supabase.from("update_reads").upsert(
      { user_id: userId, update_id: data.updateId },
      { onConflict: "user_id,update_id" },
    );
    if (error) throw error;
    return { ok: true };
  });
