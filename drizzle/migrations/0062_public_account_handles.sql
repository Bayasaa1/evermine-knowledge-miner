CREATE OR REPLACE FUNCTION public.get_public_account_handles(_ids uuid[])
RETURNS jsonb
LANGUAGE sql STABLE SECURITY DEFINER
SET search_path = public
AS $function$
  SELECT coalesce(jsonb_agg(jsonb_build_object('id', p.id, 'username', p.username) ORDER BY p.username), '[]'::jsonb)
  FROM public.profiles p
  WHERE p.id = ANY(coalesce(_ids, ARRAY[]::uuid[])) AND NULLIF(btrim(p.username), '') IS NOT NULL;
$function$;

REVOKE ALL ON FUNCTION public.get_public_account_handles(uuid[]) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.get_public_account_handles(uuid[]) TO anon, authenticated, service_role;
COMMENT ON FUNCTION public.get_public_account_handles(uuid[]) IS 'Returns only IDs and public usernames for known account IDs. Used for canonical /u/:handle navigation; exposes no other profile fields.';