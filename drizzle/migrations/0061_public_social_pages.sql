CREATE OR REPLACE FUNCTION public.get_social_page(_kind text, _key text)
RETURNS jsonb
LANGUAGE plpgsql STABLE SECURITY DEFINER
SET search_path = public
AS $function$
DECLARE
  viewer uuid := auth.uid();
  clean_key text := left(btrim(coalesce(_key, '')), 160);
  entity_id uuid;
  owner_id uuid;
  result jsonb;
BEGIN
  IF _kind NOT IN ('account', 'persona', 'project') OR clean_key = '' THEN RETURN NULL; END IF;

  IF _kind = 'account' THEN
    SELECT p.id INTO owner_id FROM public.profiles p
    WHERE lower(p.username) = lower(regexp_replace(clean_key, '^@', '')) LIMIT 1;
  ELSE
    IF clean_key !~ '^[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}$' THEN RETURN NULL; END IF;
    entity_id := clean_key::uuid;
    IF _kind = 'persona' THEN
      SELECT cp.user_id INTO owner_id FROM public.creator_personas cp
      WHERE cp.id = entity_id AND (cp.user_id = viewer OR EXISTS (
        SELECT 1 FROM public.projects pr WHERE pr.persona_id = cp.id AND pr.user_id = cp.user_id AND pr.published
      ));
    ELSE
      SELECT pr.user_id INTO owner_id FROM public.projects pr
      WHERE pr.id = entity_id AND (pr.user_id = viewer OR pr.published);
    END IF;
  END IF;
  IF owner_id IS NULL THEN RETURN NULL; END IF;

  WITH visible_projects AS (
    SELECT pr.* FROM public.projects pr
    WHERE pr.user_id = owner_id AND (pr.published OR pr.user_id = viewer)
      AND (_kind = 'account' OR (_kind = 'persona' AND pr.persona_id = entity_id) OR (_kind = 'project' AND pr.id = entity_id))
  ), project_rows AS (
    SELECT jsonb_build_object(
      'id', vp.id, 'title', vp.title, 'description', vp.description,
      'coverUrl', vp.cover_url, 'creatorName', vp.creator_name,
      'creatorAvatarUrl', vp.creator_avatar_url, 'price', vp.price,
      'currency', vp.currency, 'published', vp.published, 'personaId', vp.persona_id,
      'ownerId', vp.user_id, 'updatedAt', vp.updated_at
    ) AS value, vp.created_at
    FROM visible_projects vp ORDER BY vp.created_at DESC, vp.id DESC
  ), video_rows AS (
    SELECT jsonb_build_object(
      'id', pc.id, 'projectId', pc.project_id, 'title', pc.title,
      'description', pc.description, 'youtubeId', NULLIF(pc.youtube_id, ''),
      'thumbnailUrl', NULLIF(pc.thumbnail_url, ''), 'tags', coalesce(pc.tags, ARRAY[]::text[]),
      'viewCount', pc.view_count, 'sequenceIndex', pc.sequence_index,
      'createdAt', pc.created_at
    ) AS value, pc.project_id, pc.sequence_index, pc.created_at
    FROM public.project_content pc JOIN visible_projects vp ON vp.id = pc.project_id
    WHERE pc.kind = 'VISUAL_CONTENT' AND pc.user_id = owner_id
    ORDER BY pc.sequence_index ASC NULLS LAST, pc.created_at ASC, pc.id ASC
  ), account_data AS (
    SELECT jsonb_build_object(
      'id', p.id, 'username', p.username, 'name', coalesce(NULLIF(btrim(p.display_name), ''), p.username, 'Evermind creator'),
      'avatarUrl', p.avatar_url, 'bio', '',
      'isOwner', p.id = viewer,
      'isFollowing', viewer IS NOT NULL AND EXISTS (SELECT 1 FROM public.user_subscriptions us WHERE us.subscriber_id = viewer AND us.target_user_id = p.id),
      'isMutual', viewer IS NOT NULL AND public.is_mutual(viewer, p.id),
      'projects', (SELECT count(*) FROM public.projects pr WHERE pr.user_id = p.id AND (pr.published OR pr.user_id = viewer)),
      'followers', (SELECT count(*) FROM public.user_subscriptions us WHERE us.target_user_id = p.id),
      'following', (SELECT count(*) FROM public.user_subscriptions us WHERE us.subscriber_id = p.id)
    ) AS value FROM public.profiles p WHERE p.id = owner_id
  ), persona_rows AS (
    SELECT jsonb_build_object(
      'id', cp.id, 'name', cp.name, 'handle', cp.handle, 'bio', cp.bio,
      'avatarUrl', cp.avatar_url, 'tags', coalesce(cp.tags, ARRAY[]::text[]),
      'ownerId', cp.user_id
    ) AS value, cp.created_at
    FROM public.creator_personas cp
    WHERE cp.user_id = owner_id
      AND (_kind = 'account' OR (_kind = 'persona' AND cp.id = entity_id))
      AND (cp.user_id = viewer OR EXISTS (SELECT 1 FROM public.projects pr WHERE pr.persona_id = cp.id AND pr.user_id = cp.user_id AND pr.published))
    ORDER BY cp.created_at ASC, cp.id ASC
  )
  SELECT jsonb_build_object(
    'kind', _kind,
    'account', (SELECT value FROM account_data),
    'persona', CASE WHEN _kind = 'persona' THEN (SELECT value FROM persona_rows LIMIT 1) ELSE NULL END,
    'project', CASE WHEN _kind = 'project' THEN (SELECT value FROM project_rows LIMIT 1) ELSE NULL END,
    'personas', coalesce((SELECT jsonb_agg(value ORDER BY created_at) FROM persona_rows), '[]'::jsonb),
    'projects', coalesce((SELECT jsonb_agg(value ORDER BY created_at DESC) FROM project_rows), '[]'::jsonb),
    'videos', coalesce((SELECT jsonb_agg(value ORDER BY sequence_index ASC NULLS LAST, created_at ASC) FROM video_rows), '[]'::jsonb)
  ) INTO result;
  RETURN result;
END;
$function$;

REVOKE ALL ON FUNCTION public.get_social_page(text, text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.get_social_page(text, text) TO anon, authenticated, service_role;
COMMENT ON FUNCTION public.get_social_page(text, text) IS 'Read-only social pages. Exposes only safe account fields, visible Personas, published Projects/Videos, and owner-visible drafts. No emails, private relationships, transcripts, or mined payloads.';