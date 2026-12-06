ALTER TABLE public.mind_specs ADD COLUMN IF NOT EXISTS verified_accuracy_score numeric DEFAULT NULL CHECK (verified_accuracy_score BETWEEN 0 AND 100);
COMMENT ON COLUMN public.mind_specs.accuracy_score IS 'DEPRECATED: legacy self-reported score; public accuracy uses verified_accuracy_score only';
CREATE OR REPLACE FUNCTION public.guard_mind_accuracy() RETURNS trigger LANGUAGE plpgsql SECURITY INVOKER SET search_path = public AS $$
BEGIN
 IF auth.role() IS DISTINCT FROM 'service_role' THEN
  IF TG_OP = 'INSERT' THEN
   IF NEW.verified_accuracy_score IS NOT NULL OR NEW.accuracy_score <> 0 THEN RAISE EXCEPTION 'Accuracy must be independently verified' USING ERRCODE = '42501'; END IF;
  ELSIF NEW.verified_accuracy_score IS DISTINCT FROM OLD.verified_accuracy_score OR NEW.accuracy_score IS DISTINCT FROM OLD.accuracy_score THEN
   RAISE EXCEPTION 'Accuracy must be independently verified' USING ERRCODE = '42501';
  END IF;
 END IF;
 RETURN NEW;
END $$;
CREATE TRIGGER guard_mind_accuracy BEFORE INSERT OR UPDATE ON public.mind_specs FOR EACH ROW EXECUTE FUNCTION public.guard_mind_accuracy();
CREATE OR REPLACE FUNCTION public.guard_content_views() RETURNS trigger LANGUAGE plpgsql SECURITY INVOKER SET search_path = public AS $$
BEGIN
 IF auth.role() IS DISTINCT FROM 'service_role' THEN
  IF TG_OP = 'INSERT' THEN
   IF NEW.view_count <> 0 THEN RAISE EXCEPTION 'Views are recorded by the server' USING ERRCODE = '42501'; END IF;
  ELSIF NEW.view_count IS DISTINCT FROM OLD.view_count THEN
   RAISE EXCEPTION 'Views are recorded by the server' USING ERRCODE = '42501';
  END IF;
 END IF;
 RETURN NEW;
END $$;
CREATE TRIGGER guard_content_views BEFORE INSERT OR UPDATE ON public.project_content FOR EACH ROW EXECUTE FUNCTION public.guard_content_views();
CREATE OR REPLACE FUNCTION public.guard_mining_references() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
 IF TG_OP = 'UPDATE' THEN
  IF NEW.user_id IS NOT DISTINCT FROM OLD.user_id AND NEW.project_id IS NOT DISTINCT FROM OLD.project_id AND NEW.persona_id IS NOT DISTINCT FROM OLD.persona_id THEN RETURN NEW; END IF;
 END IF;
 IF NEW.project_id IS NOT NULL AND NOT EXISTS (SELECT 1 FROM public.projects p WHERE p.id = NEW.project_id AND p.user_id = NEW.user_id) THEN
  RAISE EXCEPTION 'Project must belong to the job owner' USING ERRCODE = '42501';
 END IF;
 IF NEW.persona_id IS NOT NULL AND NOT EXISTS (SELECT 1 FROM public.creator_personas p WHERE p.id = NEW.persona_id AND p.user_id = NEW.user_id) THEN
  RAISE EXCEPTION 'Persona must belong to the job owner' USING ERRCODE = '42501';
 END IF;
 RETURN NEW;
END $$;
CREATE TRIGGER guard_mining_references BEFORE INSERT OR UPDATE ON public.mining_jobs FOR EACH ROW EXECUTE FUNCTION public.guard_mining_references();