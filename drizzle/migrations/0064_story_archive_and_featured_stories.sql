ALTER TABLE public.user_stories
  ADD COLUMN is_featured boolean NOT NULL DEFAULT false;

CREATE INDEX user_stories_owner_created_idx
  ON public.user_stories (user_id, created_at DESC);

GRANT UPDATE (is_featured) ON public.user_stories TO authenticated;

DROP POLICY IF EXISTS "Stories are public to read" ON public.user_stories;
CREATE POLICY "Active and featured stories are public"
  ON public.user_stories FOR SELECT
  TO anon, authenticated
  USING (expires_at > now() OR is_featured);

CREATE POLICY "Owners can read their story archive"
  ON public.user_stories FOR SELECT
  TO authenticated
  USING (auth.uid() = user_id);

CREATE POLICY "Owners can feature their stories"
  ON public.user_stories FOR UPDATE
  TO authenticated
  USING (auth.uid() = user_id)
  WITH CHECK (auth.uid() = user_id);

DROP POLICY IF EXISTS "user media read" ON storage.objects;
CREATE POLICY "user media read" ON storage.objects FOR SELECT TO authenticated
USING (
  bucket_id = 'user-media' AND (
    owner_id = (SELECT auth.uid())::text
    OR (storage.foldername(name))[1] = (SELECT auth.uid())::text
    OR EXISTS (SELECT 1 FROM public.user_posts p
      WHERE p.media_path = objects.name
        AND p.user_id::text = (storage.foldername(objects.name))[1]
        AND NOT private.author_is_banned(p.user_id))
    OR EXISTS (SELECT 1 FROM public.user_stories s
      WHERE s.media_path = objects.name
        AND s.user_id::text = (storage.foldername(objects.name))[1]
        AND (s.expires_at > now() OR s.is_featured))
  )
);