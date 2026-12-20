import type { SearchHit as Hit } from "@/components/search-results";
import type { supabase } from "@/integrations/supabase/client";

function rows<T>(res: { data: T[] | null; error: unknown }): T[] {
  if (res.error) throw res.error;
  return res.data ?? [];
}

export async function loadDiscoveryIndex(
  db: Pick<typeof supabase, "from">,
  offset: number,
  signal: AbortSignal,
) {
  const [projects, content, personas] = await Promise.all([
    db
      .from("projects")
      .select("id,title,description,creator_name,creator_avatar_url,cover_url")
      .eq("published", true)
      .order("created_at", { ascending: false })
      .order("id", { ascending: false })
      .range(offset, offset + 23)
      .abortSignal(signal)
      .then(rows),
    db
      .from("project_content")
      .select(
        "id,title,tags,youtube_id,thumbnail_url,source_url,project_id,view_count,projects!inner(creator_name,published)",
      )
      .eq("kind", "VISUAL_CONTENT")
      .eq("projects.published", true)
      .order("created_at", { ascending: false })
      .order("id", { ascending: false })
      .range(offset, offset + 23)
      .abortSignal(signal)
      .then(rows),
    db
      .from("creator_personas")
      .select("id,name,handle,bio,avatar_url")
      .order("id")
      .range(offset, offset + 23)
      .abortSignal(signal)
      .then(rows),
  ]);
  const projectIds = [
    ...new Set([...projects.map((p) => p.id), ...content.map((c) => c.project_id)]),
  ];
  const outlines = projectIds.length
    ? rows(
        await db
          .from("project_outlines")
          .select("project_id,keywords,video_keywords")
          .in("project_id", projectIds)
          .abortSignal(signal),
      )
    : [];
  const projectKeys = new Map(outlines.map((o) => [o.project_id, o.keywords ?? []]));
  const videoKeys = new Map<string, string[]>();
  for (const o of outlines) {
    const vk = (o.video_keywords ?? {}) as Record<string, unknown>;
    for (const [id, words] of Object.entries(vk))
      if (Array.isArray(words)) videoKeys.set(id, words.map(String));
  }

  const hits: Hit[] = [];
  for (const p of personas) {
    hits.push({
      id: `persona:${p.id}`,
      kind: "personas",
      title: p.name,
      subtitle: p.handle,
      tags: [],
      avatar: p.avatar_url,
    });
  }
  for (const p of projects) {
    hits.push({
      id: `project:${p.id}`,
      kind: "projects",
      title: p.title,
      subtitle: p.creator_name,
      tags: projectKeys.get(p.id) ?? [],
      avatar: p.cover_url || p.creator_avatar_url,
    });
  }
  const topics = new Map<string, number>();
  for (const c of content) {
    hits.push({
      id: `video:${c.id}`,
      kind: "videos",
      title: c.title,
      subtitle: c.projects?.creator_name ?? "",
      tags: [...c.tags, ...(videoKeys.get(c.id) ?? [])],
      avatar:
        c.thumbnail_url ||
        (c.youtube_id ? `https://i.ytimg.com/vi/${c.youtube_id}/hqdefault.jpg` : null),
      youtubeId: c.youtube_id,
      projectId: c.project_id,
      views: c.view_count,
      url:
        c.source_url ||
        (c.youtube_id
          ? `https://www.youtube.com/watch?v=${c.youtube_id}`
          : `https://evermind.pages.dev/search?q=${encodeURIComponent(c.title)}`),
    });
    for (const tag of new Set([...c.tags, ...(videoKeys.get(c.id) ?? [])])) {
      if (tag.trim()) topics.set(tag, (topics.get(tag) ?? 0) + 1);
    }
  }
  for (const [tag, count] of topics) {
    hits.push({ id: `topic:${tag}`, kind: "topics", title: tag, subtitle: `${count}`, tags: [] });
  }
  return { hits, more: projects.length === 24 || content.length === 24 || personas.length === 24 };
}
