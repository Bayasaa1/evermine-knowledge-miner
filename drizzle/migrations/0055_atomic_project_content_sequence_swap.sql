CREATE OR REPLACE FUNCTION public.swap_project_content_sequence(_content_id uuid, _direction text)
RETURNS void
LANGUAGE plpgsql
SECURITY INVOKER
SET search_path = public
AS $$
DECLARE
  owner_id uuid := auth.uid();
  project_id_value uuid;
  current_row public.project_content%ROWTYPE;
  adjacent_row public.project_content%ROWTYPE;
BEGIN
  IF owner_id IS NULL THEN RAISE EXCEPTION 'Not signed in' USING ERRCODE = '42501'; END IF;
  IF _direction IS NULL OR _direction NOT IN ('earlier', 'later') THEN RAISE EXCEPTION 'Invalid direction' USING ERRCODE = '22023'; END IF;
  SELECT c.project_id INTO project_id_value FROM public.project_content c WHERE c.id = _content_id AND c.user_id = owner_id;
  IF NOT FOUND THEN RAISE EXCEPTION 'Video not found' USING ERRCODE = '42501'; END IF;
  PERFORM 1 FROM public.projects p WHERE p.id = project_id_value AND p.user_id = owner_id FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'Project not found' USING ERRCODE = '42501'; END IF;
  SELECT c.* INTO current_row FROM public.project_content c WHERE c.id = _content_id AND c.user_id = owner_id AND c.project_id = project_id_value FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'Video changed project' USING ERRCODE = '40001'; END IF;
  IF _direction = 'earlier' THEN
    SELECT c.* INTO adjacent_row FROM public.project_content c WHERE c.project_id = project_id_value AND c.user_id = owner_id AND c.sequence_index < current_row.sequence_index ORDER BY c.sequence_index DESC, c.created_at DESC, c.id DESC LIMIT 1 FOR UPDATE;
  ELSE
    SELECT c.* INTO adjacent_row FROM public.project_content c WHERE c.project_id = project_id_value AND c.user_id = owner_id AND c.sequence_index > current_row.sequence_index ORDER BY c.sequence_index ASC, c.created_at ASC, c.id ASC LIMIT 1 FOR UPDATE;
  END IF;
  IF NOT FOUND THEN RETURN; END IF;
  UPDATE public.project_content c SET sequence_index = CASE WHEN c.id = current_row.id THEN adjacent_row.sequence_index ELSE current_row.sequence_index END WHERE c.id IN (current_row.id, adjacent_row.id) AND c.user_id = owner_id AND c.project_id = project_id_value;
END;
$$;
REVOKE ALL ON FUNCTION public.swap_project_content_sequence(uuid, text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.swap_project_content_sequence(uuid, text) TO authenticated;
COMMENT ON FUNCTION public.swap_project_content_sequence(uuid, text) IS 'Owner-only atomic adjacent video reorder; a project row lock serializes simultaneous swaps.';