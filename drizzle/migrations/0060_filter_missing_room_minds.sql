CREATE OR REPLACE FUNCTION public.get_valid_room_mind_ids(_room_ids uuid[])
RETURNS TABLE(room_id uuid, mind_id text)
LANGUAGE sql STABLE SECURITY DEFINER
SET search_path = public, pg_temp
AS $function$
  SELECT rm.room_id, rm.mind_id
  FROM public.chat_room_minds rm
  WHERE rm.room_id = ANY(COALESCE(_room_ids, ARRAY[]::uuid[]))
    AND EXISTS (
      SELECT 1 FROM public.chat_room_members member
      WHERE member.room_id = rm.room_id AND member.user_id = auth.uid()
    )
    AND (
      (
        substring(rm.mind_id from 9) ~ '^[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}$'
        AND (
          (rm.mind_id LIKE 'project:%' AND EXISTS (
            SELECT 1 FROM public.projects project
            WHERE project.id = substring(rm.mind_id from 9)::uuid
          ))
          OR
          (rm.mind_id LIKE 'persona:%' AND EXISTS (
            SELECT 1 FROM public.creator_personas persona
            WHERE persona.id = substring(rm.mind_id from 9)::uuid
          ))
        )
      )
    )
$function$;

REVOKE ALL ON FUNCTION public.get_valid_room_mind_ids(uuid[]) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.get_valid_room_mind_ids(uuid[]) TO authenticated, service_role;
COMMENT ON FUNCTION public.get_valid_room_mind_ids(uuid[]) IS 'Member-only read-only validation of room Mind references. Returns only IDs already visible in the caller''s rooms; never exposes private Mind metadata.';