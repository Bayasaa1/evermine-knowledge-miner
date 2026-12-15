DROP POLICY IF EXISTS "Featured minds are readable" ON public.featured_minds;
REVOKE SELECT ON public.featured_minds FROM anon;
CREATE POLICY "Active admins read featured minds" ON public.featured_minds
  FOR SELECT TO authenticated
  USING (public.has_role(auth.uid(), 'admin'::public.app_role) AND NOT public.is_banned(auth.uid()));