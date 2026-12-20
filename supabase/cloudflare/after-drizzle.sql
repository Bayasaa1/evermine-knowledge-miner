-- Run in the independent project only, after both migration histories.
BEGIN;
ALTER TABLE public.projects ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.project_content ENABLE ROW LEVEL SECURITY;
-- No new permission to read vaults, training rows, unpublished projects or private profiles.
GRANT USAGE ON SCHEMA public TO anon, authenticated;
GRANT SELECT (id,user_id,title,creator_name,creator_avatar_url,price,currency,published,persona_id,plan_tiers)
  ON public.projects TO anon, authenticated;
GRANT SELECT (id,project_id,user_id,kind,youtube_id,source_url,title,description,tags,mind_id,
  view_count,created_at,updated_at,category,sequence_index,thumbnail_url,timeline,emotion_timeline,transcript)
  ON public.project_content TO anon, authenticated;

DROP POLICY IF EXISTS "Published projects are public" ON public.projects;
CREATE POLICY "Published projects are public" ON public.projects
  FOR SELECT TO anon, authenticated USING (published IS TRUE);
DROP POLICY IF EXISTS "Visual content of published projects is public" ON public.project_content;
CREATE POLICY "Visual content of published projects is public" ON public.project_content
  FOR SELECT TO anon, authenticated USING (
    kind = 'VISUAL_CONTENT' AND EXISTS (
      SELECT 1 FROM public.projects p WHERE p.id=project_content.project_id AND p.published IS TRUE
    )
  );

-- PostgREST embeds projects!inner and uses this FK. Don't announce a healthy schema without it.
DO $$
BEGIN
  IF NOT EXISTS (SELECT FROM pg_constraint WHERE contype='f' AND
    conrelid='public.project_content'::regclass AND confrelid='public.projects'::regclass)
  THEN RAISE EXCEPTION 'Missing project_content -> projects FK. Apply baseline migrations first.';
  END IF;
END $$;
DROP POLICY IF EXISTS "Legacy video owners read" ON storage.objects;
CREATE POLICY "Legacy video owners read" ON storage.objects FOR SELECT TO authenticated
  USING (bucket_id='user_media' AND (storage.foldername(name))[1]=auth.uid()::text);
NOTIFY pgrst, 'reload schema';
COMMIT;
