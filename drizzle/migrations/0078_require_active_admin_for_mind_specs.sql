CREATE OR REPLACE FUNCTION public.validate_mind_spec_owner()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public' AS $$
BEGIN
  IF NEW.user_id IS DISTINCT FROM auth.uid() THEN
    RAISE EXCEPTION 'You can only manage specs as yourself';
  END IF;
  IF NEW.mind_id IS NULL OR btrim(NEW.mind_id) = '' THEN
    RAISE EXCEPTION 'A mind id is required';
  END IF;
  IF public.has_role(auth.uid(), 'admin'::app_role) AND NOT public.is_banned(auth.uid()) THEN RETURN NEW; END IF;
  -- Ownership comes only from the canonical project, persona or vault row,
  -- never from caller-written content, package or version rows.
  IF public.mind_owner_id(NEW.mind_id) IS DISTINCT FROM NEW.user_id THEN
    RAISE EXCEPTION 'You can only publish specs for a mind you own';
  END IF;
  RETURN NEW;
END $$;