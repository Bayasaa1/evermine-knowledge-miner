DROP POLICY IF EXISTS "Admins read the activity log" ON public.activity_logs;
CREATE POLICY "Admins read the activity log" ON public.activity_logs FOR SELECT TO authenticated
  USING (public.has_role(auth.uid(), 'admin'::public.app_role) AND NOT public.is_banned(auth.uid()));

DROP POLICY IF EXISTS "Admins read mining control" ON public.mining_control;
CREATE POLICY "Admins read mining control" ON public.mining_control FOR SELECT TO authenticated
  USING (public.has_role(auth.uid(), 'admin'::public.app_role) AND NOT public.is_banned(auth.uid()));

CREATE OR REPLACE FUNCTION public.get_mining_status()
RETURNS TABLE(mining_paused boolean, backoff_until timestamptz)
LANGUAGE sql STABLE SECURITY DEFINER
SET search_path = public
AS $$
  SELECT c.mining_paused, c.backoff_until FROM public.mining_control c
  WHERE c.id = true
    AND public.has_role(auth.uid(), 'admin'::public.app_role)
    AND NOT public.is_banned(auth.uid())
$$;
REVOKE ALL ON FUNCTION public.get_mining_status() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.get_mining_status() TO authenticated, service_role;