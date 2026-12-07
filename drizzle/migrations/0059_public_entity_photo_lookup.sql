CREATE OR REPLACE FUNCTION public.get_entity_photo_urls(_kind text, _id uuid)
RETURNS text[]
LANGUAGE plpgsql STABLE SECURITY DEFINER
SET search_path = public
AS $function$
DECLARE
  owner_id uuid;
  custom_photo text;
  owner_photo text;
  latest_photo text;
  result text[];
BEGIN
  IF _id IS NULL OR _kind IS NULL OR _kind NOT IN ('user','project','persona') THEN RETURN ARRAY[]::text[]; END IF;
  IF _kind = 'user' THEN
    owner_id := _id;
    SELECT p.avatar_url INTO custom_photo FROM public.profiles p WHERE p.id = _id;
  ELSIF _kind = 'project' THEN
    SELECT p.user_id, p.cover_url INTO owner_id, custom_photo
    FROM public.projects p WHERE p.id = _id AND (p.published OR p.user_id = auth.uid());
    IF NOT FOUND THEN RETURN ARRAY[]::text[]; END IF;
  ELSE
    SELECT p.user_id, p.avatar_url INTO owner_id, custom_photo
    FROM public.creator_personas p
    WHERE p.id = _id AND (p.user_id = auth.uid() OR EXISTS (
      SELECT 1 FROM public.projects pr WHERE pr.persona_id = p.id AND pr.user_id = p.user_id AND pr.published
    ));
    IF NOT FOUND THEN RETURN ARRAY[]::text[]; END IF;
  END IF;
  SELECT p.avatar_url INTO owner_photo FROM public.profiles p WHERE p.id = owner_id;
  SELECT COALESCE(NULLIF(btrim(c.thumbnail_url), ''), CASE WHEN c.youtube_id ~ '^[A-Za-z0-9_-]{11}$' THEN 'https://i.ytimg.com/vi/' || c.youtube_id || '/hqdefault.jpg' END)
  INTO latest_photo
  FROM public.project_content c JOIN public.projects p ON p.id = c.project_id
  WHERE c.user_id = owner_id AND p.user_id = owner_id AND c.kind = 'VISUAL_CONTENT'
    AND (p.published OR p.user_id = auth.uid())
    AND ((_kind = 'user' AND p.published) OR (_kind = 'project' AND p.id = _id) OR (_kind = 'persona' AND p.persona_id = _id))
  ORDER BY c.created_at DESC, c.id DESC LIMIT 1;
  SELECT COALESCE(array_agg(candidate.url ORDER BY candidate.position), ARRAY[]::text[]) INTO result
  FROM (
    SELECT url, min(position) AS position FROM unnest(CASE WHEN _kind = 'user' THEN ARRAY[custom_photo,latest_photo] ELSE ARRAY[custom_photo,latest_photo,owner_photo] END) WITH ORDINALITY AS photos(url,position)
    WHERE NULLIF(btrim(url),'') IS NOT NULL GROUP BY url
  ) candidate;
  RETURN result;
END;
$function$;
REVOKE ALL ON FUNCTION public.get_entity_photo_urls(text, uuid) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.get_entity_photo_urls(text, uuid) TO anon, authenticated, service_role;
COMMENT ON FUNCTION public.get_entity_photo_urls(text, uuid) IS 'Read-only public cosmetic photo URLs. Never returns profile identity fields, private project data, or private video thumbnails to non-owners.';