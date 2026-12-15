CREATE OR REPLACE FUNCTION public.get_social_connections(_account_id uuid, _direction text, _search text DEFAULT '')
RETURNS jsonb
LANGUAGE plpgsql STABLE SECURITY DEFINER
SET search_path = public
AS $function$
DECLARE
  viewer uuid := auth.uid();
  clean_search text := left(btrim(coalesce(_search, '')), 80);
BEGIN
  IF viewer IS NULL OR (viewer <> _account_id AND NOT public.is_mutual(viewer, _account_id)) THEN RETURN '[]'::jsonb; END IF;
  IF _direction NOT IN ('followers', 'following') THEN RETURN '[]'::jsonb; END IF;
  IF NOT EXISTS (SELECT 1 FROM public.profiles p WHERE p.id = _account_id AND NULLIF(btrim(p.username), '') IS NOT NULL) THEN RETURN '[]'::jsonb; END IF;

  RETURN (
    SELECT coalesce(jsonb_agg(jsonb_build_object(
      'id', p.id,
      'name', coalesce(NULLIF(btrim(p.display_name), ''), p.username, 'Evermind creator'),
      'username', p.username,
      'avatarUrl', p.avatar_url,
      'isFollowing', EXISTS (
        SELECT 1 FROM public.user_subscriptions mine
        WHERE mine.subscriber_id = viewer AND mine.target_user_id = p.id
      )
    ) ORDER BY lower(coalesce(NULLIF(btrim(p.display_name), ''), p.username)), p.id), '[]'::jsonb)
    FROM (
      SELECT us.subscriber_id AS person_id FROM public.user_subscriptions us
      WHERE _direction = 'followers' AND us.target_user_id = _account_id
      UNION ALL
      SELECT us.target_user_id AS person_id FROM public.user_subscriptions us
      WHERE _direction = 'following' AND us.subscriber_id = _account_id
    ) connection
    JOIN public.profiles p ON p.id = connection.person_id
    WHERE NULLIF(btrim(p.username), '') IS NOT NULL
      AND (clean_search = '' OR strpos(lower(coalesce(p.display_name, '')), lower(clean_search)) > 0 OR strpos(lower(p.username), lower(regexp_replace(clean_search, '^@', ''))) > 0)
    LIMIT 200
  );
END;
$function$;
REVOKE ALL ON FUNCTION public.get_social_connections(uuid, text, text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.get_social_connections(uuid, text, text) TO authenticated, service_role;

DROP POLICY IF EXISTS "Signed-in users read mining control" ON public.mining_control;
CREATE POLICY "Admins read mining control" ON public.mining_control FOR SELECT TO authenticated
  USING (public.has_role(auth.uid(), 'admin'::public.app_role));

CREATE OR REPLACE FUNCTION public.get_mining_status()
RETURNS TABLE(mining_paused boolean, backoff_until timestamptz)
LANGUAGE sql STABLE SECURITY DEFINER
SET search_path = public
AS $$
  SELECT c.mining_paused, c.backoff_until FROM public.mining_control c
  WHERE c.id = true AND auth.uid() IS NOT NULL
$$;
REVOKE ALL ON FUNCTION public.get_mining_status() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.get_mining_status() TO authenticated, service_role;