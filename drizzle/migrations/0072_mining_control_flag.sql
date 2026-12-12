CREATE TABLE public.mining_control (
  id boolean PRIMARY KEY DEFAULT true CHECK (id),
  mining_paused boolean NOT NULL DEFAULT true,
  backoff_until timestamptz,
  updated_at timestamptz NOT NULL DEFAULT now(),
  updated_by uuid
);
INSERT INTO public.mining_control (id, mining_paused) VALUES (true, true);
ALTER TABLE public.mining_control ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Signed-in users read mining control" ON public.mining_control FOR SELECT TO authenticated USING (true);

CREATE OR REPLACE FUNCTION public.set_mining_paused(_paused boolean) RETURNS boolean
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  IF NOT public.has_role(auth.uid(), 'admin') OR public.is_banned(auth.uid()) THEN RAISE EXCEPTION 'Forbidden'; END IF;
  UPDATE public.mining_control SET mining_paused = _paused, backoff_until = CASE WHEN _paused THEN backoff_until ELSE NULL END,
    updated_at = now(), updated_by = auth.uid() WHERE id;
  RETURN _paused;
END $$;
REVOKE ALL ON FUNCTION public.set_mining_paused(boolean) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.set_mining_paused(boolean) TO authenticated;

CREATE OR REPLACE FUNCTION public.cancel_my_queued_mining() RETURNS integer
LANGUAGE plpgsql SECURITY INVOKER SET search_path = public AS $$
DECLARE n integer;
BEGIN
  UPDATE public.mining_jobs SET status = 'stopped', updated_at = now()
   WHERE user_id = auth.uid() AND status IN ('queued','waiting','paused_user','paused_quota','error');
  GET DIAGNOSTICS n = ROW_COUNT;
  RETURN n;
END $$;
REVOKE ALL ON FUNCTION public.cancel_my_queued_mining() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.cancel_my_queued_mining() TO authenticated;