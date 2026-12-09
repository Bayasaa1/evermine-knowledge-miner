CREATE TABLE public.social_bookmarks (
 user_id uuid NOT NULL, kind text NOT NULL CHECK (kind IN ('persona','project','video')), entity_id uuid NOT NULL, title text NOT NULL, image_url text, project_id uuid, created_at timestamptz NOT NULL DEFAULT now(), PRIMARY KEY (user_id,kind,entity_id)
);
GRANT SELECT, INSERT, DELETE ON public.social_bookmarks TO authenticated;
GRANT ALL ON public.social_bookmarks TO service_role;
ALTER TABLE public.social_bookmarks ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Owners read bookmarks" ON public.social_bookmarks FOR SELECT TO authenticated USING (auth.uid() = user_id);
CREATE POLICY "Owners add bookmarks" ON public.social_bookmarks FOR INSERT TO authenticated WITH CHECK (auth.uid() = user_id);
CREATE POLICY "Owners remove bookmarks" ON public.social_bookmarks FOR DELETE TO authenticated USING (auth.uid() = user_id);
CREATE INDEX social_bookmarks_owner_recent ON public.social_bookmarks(user_id, created_at DESC);