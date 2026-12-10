CREATE OR REPLACE FUNCTION public.search_visible_entities(_query text, _kind text DEFAULT 'all', _offset integer DEFAULT 0)
RETURNS TABLE(id text, kind text, title text, subtitle text, tags text[], avatar text, youtube_id text, project_id uuid, views integer, url text)
LANGUAGE sql STABLE SECURITY INVOKER SET search_path = public AS $$
WITH videos AS (
 SELECT c.id, c.title, p.creator_name, c.tags || ARRAY(SELECT jsonb_array_elements_text(CASE WHEN jsonb_typeof(o.video_keywords -> c.id::text) = 'array' THEN o.video_keywords -> c.id::text ELSE '[]'::jsonb END)) AS tags,
 c.thumbnail_url, c.youtube_id, c.project_id, c.view_count, c.source_url, c.created_at
 FROM public.project_content c JOIN public.projects p ON p.id=c.project_id AND p.published
 LEFT JOIN public.project_outlines o ON o.project_id=p.id WHERE c.kind='VISUAL_CONTENT'
), entities AS (
 SELECT 'persona:' || p.id AS id, 'personas'::text AS kind, p.name AS title, p.handle AS subtitle, ARRAY[]::text[] AS tags, p.avatar_url AS avatar, NULL::text AS youtube_id, NULL::uuid AS project_id, NULL::integer AS views, NULL::text AS url, p.created_at
 FROM public.creator_personas p
 UNION ALL
 SELECT 'project:' || p.id, 'projects', p.title, p.creator_name, coalesce(o.keywords, ARRAY[]::text[]), coalesce(nullif(p.cover_url,''),p.creator_avatar_url), NULL::text, NULL::uuid, NULL::integer, NULL::text, p.created_at
 FROM public.projects p LEFT JOIN public.project_outlines o ON o.project_id=p.id WHERE p.published
 UNION ALL
 SELECT 'video:' || v.id, 'videos', v.title, v.creator_name, v.tags, coalesce(nullif(v.thumbnail_url,''), CASE WHEN v.youtube_id IS NOT NULL THEN 'https://i.ytimg.com/vi/' || v.youtube_id || '/hqdefault.jpg' END), v.youtube_id, v.project_id, v.view_count, v.source_url, v.created_at FROM videos v
 UNION ALL
 SELECT 'topic:' || tag, 'topics', tag, count(DISTINCT v.id)::text, ARRAY[]::text[], NULL::text, NULL::text, NULL::uuid, NULL::integer, NULL::text, max(v.created_at)
 FROM videos v CROSS JOIN LATERAL unnest(v.tags) tag WHERE btrim(tag)<>'' GROUP BY tag
)
SELECT e.id,e.kind,e.title,coalesce(e.subtitle,''),e.tags,e.avatar,e.youtube_id,e.project_id,e.views,e.url
FROM entities e
WHERE (_kind='all' OR e.kind=_kind)
 AND (strpos(lower(e.title),lower(btrim(_query)))>0 OR strpos(lower(coalesce(e.subtitle,'')),lower(btrim(_query)))>0 OR EXISTS (SELECT 1 FROM unnest(e.tags) tag WHERE strpos(lower(tag),lower(btrim(_query)))>0))
ORDER BY e.created_at DESC, e.id
LIMIT 25 OFFSET greatest(0,coalesce(_offset,0));
$$;
REVOKE EXECUTE ON FUNCTION public.search_visible_entities(text,text,integer) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.search_visible_entities(text,text,integer) TO anon,authenticated,service_role;