import { isValidUuid, isProjectMindId, isPersonaMindId } from "../mind-id";
import { findMind } from "../minds";
type Db = typeof import("@/integrations/supabase/client.server").supabaseAdmin;
const fail = (error: string) => ({ ok: false as const, error });
const denied = fail("Access denied (403): you are not a member of this chat room.");
const clean = (s: string) => s.replace(/\[\[(?:clip|yt):[^\]]*\]\]/gi, "").trim();
const trim = (v: unknown) => (typeof v === "string" ? v.trim() : "");
export async function resolveMind(db: Db, user: string, mindId: string) {
  const id = mindId.slice(8);
  if (isProjectMindId(mindId)) {
    const { data } = await db
      .from("projects")
      .select("title")
      .eq("user_id", user)
      .eq("id", id)
      .maybeSingle();
    return data && { mindId, name: data.title, kind: "project" as const };
  }
  if (isPersonaMindId(mindId)) {
    const { data } = await db
      .from("creator_personas")
      .select("name")
      .eq("user_id", user)
      .eq("id", id)
      .maybeSingle();
    return data && { mindId, name: data.name, kind: "persona" as const };
  }
  const m = findMind(mindId);
  return m?.access === "public" ? { mindId, name: m.name, kind: "builtin" as const } : null;
}
async function destination(db: Db, user: string, id: string) {
  if (!isValidUuid(id)) return fail("Invalid roomId");
  const { data: member } = await db
    .from("chat_room_members")
    .select("id,display_name")
    .eq("room_id", id)
    .eq("user_id", user)
    .maybeSingle();
  if (!member) return denied;
  const { data } = await db.from("chat_rooms").select("title").eq("id", id).single();
  return data ? { ok: true as const, title: data.title, member } : denied;
}
export async function resolveRoomForApproval(
  user: string,
  id: string,
): Promise<{ ok: true; title: string } | { ok: false; error: string }> {
  return destination(
    (await import("@/integrations/supabase/client.server")).supabaseAdmin,
    user,
    id,
  );
}
export async function chatTool(db: Db, user: string, name: string, args: Record<string, unknown>) {
  const { roomId, limit } = args;
  const cap = (fallback: number, max: number) =>
    typeof limit === "number" && Number.isFinite(limit)
      ? Math.min(max, Math.max(1, Math.floor(limit)))
      : fallback;
  if (name === "evermind.create_chat_room") {
    const title = trim(args["title"]),
      raw = args["mindIds"] === undefined ? [] : args["mindIds"];
    if (
      !title ||
      title.length > 80 ||
      !Array.isArray(raw) ||
      raw.length > 4 ||
      raw.some((i) => typeof i !== "string")
    )
      return fail("Invalid title or mindIds");
    const attachedMindIds = [...new Set<string>(raw)];
    const minds = [];
    for (const id of attachedMindIds) {
      const mind = await resolveMind(db, user, id);
      if (!mind) return fail("Access denied (403): Mind is not owned or accessible.");
      minds.push(mind);
    }
    const { data: room } = await db
      .from("chat_rooms")
      .insert({ owner_id: user, title })
      .select("id")
      .throwOnError()
      .single();
    try {
      await db
        .from("chat_room_members")
        .insert({ room_id: room.id, user_id: user, role: "owner", display_name: "You" })
        .throwOnError();
      if (minds.length)
        await db
          .from("chat_room_minds")
          .insert(
            minds.map((m, sort) => ({
              room_id: room.id,
              mind_id: m.mindId,
              mind_name: m.name,
              added_by: user,
              role: "debater",
              sort,
            })),
          )
          .throwOnError();
    } catch (e) {
      await db.from("chat_rooms").delete().eq("id", room.id).eq("owner_id", user);
      throw e;
    }
    return { ok: true, data: { roomId: room.id, title, attachedMindIds } };
  }
  if (name === "evermind.send_room_message") {
    const body = trim(args["body"]);
    if (!isValidUuid(roomId) || !body || body.length > 2000) return fail("Invalid roomId or body");
    const dest = await destination(db, user, roomId);
    if (!dest.ok) return dest;
    const { data } = await db
      .from("chat_room_messages")
      .insert({
        room_id: roomId,
        sender_user_id: user,
        sender_kind: "user",
        author_name: dest.member.display_name || "You",
        body,
      })
      .select("id")
      .throwOnError()
      .single();
    await db.from("chat_rooms").update({ updated_at: new Date().toISOString() }).eq("id", roomId);
    return { ok: true, data: { messageId: data.id, roomId, roomTitle: dest.title, body } };
  }
  if (name === "evermind.read_chat_summary") {
    if (!isValidUuid(roomId)) return fail("Invalid roomId");
    const { data: member } = await db
      .from("chat_room_members")
      .select("id,role,display_name")
      .eq("room_id", roomId)
      .eq("user_id", user)
      .maybeSingle();
    if (!member) return denied;
    const { data: room } = await db
      .from("chat_rooms")
      .select("title,kind")
      .eq("id", roomId)
      .throwOnError()
      .single();
    const { data, count } = await db
      .from("chat_room_messages")
      .select("id,author_name,sender_kind,body,created_at", { count: "exact" })
      .eq("room_id", roomId)
      .order("created_at", { ascending: false })
      .limit(cap(25, 40))
      .throwOnError();
    return {
      ok: true,
      data: {
        room: { roomId, ...room },
        totalMessages: count ?? data.length,
        messages: data.reverse().map((m) => ({ ...m, body: clean(m.body).slice(0, 400) })),
      },
    };
  }
  const { data: members } = await db
    .from("chat_room_members")
    .select("room_id,last_read_at,role")
    .eq("user_id", user)
    .throwOnError();
  let ids = members.map((m) => m.room_id);
  if (name === "evermind.list_my_chats") {
    if (!ids.length) return { ok: true, data: { chats: [] } };
    const { data } = await db
      .from("chat_rooms")
      .select(
        "id,title,kind,updated_at,chat_room_members(count),chat_room_minds(count),chat_room_messages(body)",
      )
      .in("id", ids)
      .order("updated_at", { ascending: false })
      .limit(20)
      .order("created_at", { referencedTable: "chat_room_messages", ascending: false })
      .limit(1, { referencedTable: "chat_room_messages" })
      .throwOnError();
    return {
      ok: true,
      data: {
        chats: data.map((r) => ({
          roomId: r.id,
          title: r.title,
          kind: r.kind,
          updatedAt: r.updated_at,
          memberCount: r.chat_room_members[0]?.count ?? 0,
          mindCount: r.chat_room_minds[0]?.count ?? 0,
          lastMessagePreview: clean(r.chat_room_messages[0]?.body ?? "").slice(0, 120),
        })),
      },
    };
  }
  const query = trim(args["query"]);
  if (!query) return fail("query is required");
  if (roomId !== undefined) {
    if (!isValidUuid(roomId) || !ids.includes(roomId)) return denied;
    ids = [roomId];
  }
  if (!ids.length) return { ok: true, data: { query, totalMatches: 0, matches: [] } };
  const { data } = await db
    .from("chat_room_messages")
    .select("room_id,author_name,body,created_at,chat_rooms(title)")
    .in("room_id", ids)
    .order("created_at", { ascending: false })
    .limit(120)
    .throwOnError();
  const terms = [...new Set(query.toLowerCase().split(/\s+/))].slice(0, 20);
  const hits = data
    .map((m) => {
      const body = clean(m.body),
        lower = body.toLowerCase();
      const positions = terms.map((t) => lower.indexOf(t)).filter((i) => i >= 0);
      const start = Math.max(0, Math.min(...positions) - 60);
      return {
        score: positions.length,
        match: {
          roomId: m.room_id,
          roomTitle: m.chat_rooms?.title,
          authorName: m.author_name,
          snippet: body.slice(start, start + 240),
          createdAt: m.created_at,
        },
      };
    })
    .filter((h) => h.score)
    .sort((a, b) => b.score - a.score);
  return {
    ok: true,
    data: {
      query,
      totalMatches: hits.length,
      matches: hits.slice(0, cap(8, 10)).map((h) => h.match),
    },
  };
}
