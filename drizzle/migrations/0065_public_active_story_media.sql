CREATE POLICY "Public active and featured story media"
ON storage.objects FOR SELECT TO anon
USING (
  bucket_id = 'user-media'
  AND EXISTS (
    SELECT 1 FROM public.user_stories s
    WHERE s.media_path = objects.name
      AND s.user_id::text = (storage.foldername(objects.name))[1]
      AND (s.expires_at > now() OR s.is_featured)
  )
);