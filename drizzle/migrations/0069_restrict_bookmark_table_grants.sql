REVOKE ALL ON TABLE public.social_bookmarks FROM PUBLIC, anon;
REVOKE UPDATE ON TABLE public.social_bookmarks FROM authenticated;
GRANT SELECT, INSERT, DELETE ON TABLE public.social_bookmarks TO authenticated;
GRANT ALL ON TABLE public.social_bookmarks TO service_role;