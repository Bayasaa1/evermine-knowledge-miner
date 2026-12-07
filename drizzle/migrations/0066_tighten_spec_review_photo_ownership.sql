CREATE OR REPLACE FUNCTION public.mind_owner_id(_mind_id text)
RETURNS uuid LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path TO 'public' AS $$
DECLARE raw text := btrim(coalesce(_mind_id, '')); owner uuid;
BEGIN
  IF raw ~* '^project:[0-9a-f-]{36}$' THEN
    SELECT user_id INTO owner FROM public.projects WHERE id = substr(raw, 9)::uuid;
  ELSIF raw ~* '^persona:[0-9a-f-]{36}$' THEN
    SELECT user_id INTO owner FROM public.creator_personas WHERE id = substr(raw, 9)::uuid;
  ELSIF raw ~* '^[0-9a-f-]{36}$' THEN
    SELECT user_id INTO owner FROM public.mind_vaults WHERE id = raw::uuid;
  END IF;
  RETURN owner;
END $$;
REVOKE EXECUTE ON FUNCTION public.mind_owner_id(text) FROM public, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.mind_owner_id(text) TO service_role;

CREATE OR REPLACE FUNCTION public.validate_mind_spec_owner()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public' AS $$
BEGIN
  IF NEW.user_id IS DISTINCT FROM auth.uid() THEN
    RAISE EXCEPTION 'You can only manage specs as yourself';
  END IF;
  IF NEW.mind_id IS NULL OR btrim(NEW.mind_id) = '' THEN
    RAISE EXCEPTION 'A mind id is required';
  END IF;
  IF public.has_role(auth.uid(), 'admin'::app_role) THEN RETURN NEW; END IF;
  -- Ownership comes only from the canonical project, persona or vault row,
  -- never from caller-written content, package or version rows.
  IF public.mind_owner_id(NEW.mind_id) IS DISTINCT FROM NEW.user_id THEN
    RAISE EXCEPTION 'You can only publish specs for a mind you own';
  END IF;
  RETURN NEW;
END $$;

CREATE OR REPLACE FUNCTION public.validate_mind_review()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public' AS $$
BEGIN
  IF NEW.rating < 1 OR NEW.rating > 5 THEN
    RAISE EXCEPTION 'rating must be between 1 and 5';
  END IF;
  IF NEW.video_proof_url IS NOT NULL THEN
    NEW.video_proof_url = btrim(NEW.video_proof_url);
    IF NEW.video_proof_url = '' THEN
      NEW.video_proof_url = NULL;
    ELSIF NEW.video_proof_url !~* '^https?://[^\s<>"''`]+$' THEN
      RAISE EXCEPTION 'proof link must be a valid http(s) URL';
    END IF;
  END IF;
  NEW.updated_at = now();
  -- Only a real paid purchase of someone else's Mind earns the badge.
  NEW.paid_owner = EXISTS (
    SELECT 1 FROM public.mind_purchases mp
    WHERE mp.user_id = NEW.user_id AND mp.mind_id = NEW.mind_id AND mp.price > 0
  ) AND public.mind_owner_id(NEW.mind_id) IS DISTINCT FROM NEW.user_id;
  NEW.verified_deployment = false;
  RETURN NEW;
END $$;

CREATE OR REPLACE FUNCTION public.get_entity_photo_urls(_kind text, _id uuid)
 RETURNS text[] LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path TO 'public'
AS $function$
DECLARE
  owner_id uuid; custom_photo text; owner_photo text; latest_photo text; result text[];
BEGIN
  IF _id IS NULL OR _kind IS NULL OR _kind NOT IN ('user','project','persona') THEN RETURN ARRAY[]::text[]; END IF;
  IF _kind = 'user' THEN
    -- Only the account itself or accounts with published work are public.
    IF _id IS DISTINCT FROM auth.uid() AND NOT EXISTS (
      SELECT 1 FROM public.projects pr WHERE pr.user_id = _id AND pr.published
    ) THEN RETURN ARRAY[]::text[]; END IF;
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

UPDATE public.mind_reviews SET updated_at = updated_at WHERE paid_owner;