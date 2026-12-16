CREATE TABLE public.user_connectors (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  kind text NOT NULL CHECK (kind IN ('mcp_server', 'webhook', 'web_allowlist')),
  name text NOT NULL,
  endpoint_url text NOT NULL,
  auth_type text NOT NULL DEFAULT 'none' CHECK (auth_type IN ('none', 'bearer', 'header')),
  auth_header_name text,
  auth_secret text,
  allowed_tools jsonb NOT NULL DEFAULT '[]'::jsonb,
  enabled boolean NOT NULL DEFAULT true,
  last_tested_at timestamptz,
  last_status text NOT NULL DEFAULT 'untested' CHECK (last_status IN ('ok', 'error', 'untested')),
  last_error text,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX user_connectors_user_updated_idx
  ON public.user_connectors (user_id, updated_at DESC);

REVOKE ALL ON public.user_connectors FROM PUBLIC, anon;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.user_connectors TO authenticated;
GRANT ALL ON public.user_connectors TO service_role;

ALTER TABLE public.user_connectors ENABLE ROW LEVEL SECURITY;

CREATE POLICY user_connectors_select ON public.user_connectors
  FOR SELECT TO authenticated
  USING (user_id = (SELECT auth.uid()) AND NOT public.is_banned((SELECT auth.uid())));

CREATE POLICY user_connectors_insert ON public.user_connectors
  FOR INSERT TO authenticated
  WITH CHECK (user_id = (SELECT auth.uid()) AND NOT public.is_banned((SELECT auth.uid())));

CREATE POLICY user_connectors_update ON public.user_connectors
  FOR UPDATE TO authenticated
  USING (user_id = (SELECT auth.uid()) AND NOT public.is_banned((SELECT auth.uid())))
  WITH CHECK (user_id = (SELECT auth.uid()) AND NOT public.is_banned((SELECT auth.uid())));

CREATE POLICY user_connectors_delete ON public.user_connectors
  FOR DELETE TO authenticated
  USING (user_id = (SELECT auth.uid()));

CREATE TABLE public.agent_runs (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  operator_mind_id text NOT NULL DEFAULT 'builtin:architect',
  goal text NOT NULL,
  connector_ids uuid[] NOT NULL DEFAULT '{}'::uuid[],
  status text NOT NULL DEFAULT 'queued' CHECK (status IN ('queued', 'running', 'waiting_approval', 'completed', 'failed', 'cancelled')),
  current_step integer NOT NULL DEFAULT 0,
  max_steps integer NOT NULL DEFAULT 6 CHECK (max_steps >= 1 AND max_steps <= 12),
  lease_token text,
  leased_until timestamptz,
  pending_approval jsonb,
  final_answer text,
  error_message text,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX agent_runs_user_updated_idx
  ON public.agent_runs (user_id, updated_at DESC);

REVOKE ALL ON public.agent_runs FROM PUBLIC, anon;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.agent_runs TO authenticated;
GRANT ALL ON public.agent_runs TO service_role;

ALTER TABLE public.agent_runs ENABLE ROW LEVEL SECURITY;

CREATE POLICY agent_runs_select ON public.agent_runs
  FOR SELECT TO authenticated
  USING (user_id = (SELECT auth.uid()) AND NOT public.is_banned((SELECT auth.uid())));

CREATE POLICY agent_runs_insert ON public.agent_runs
  FOR INSERT TO authenticated
  WITH CHECK (user_id = (SELECT auth.uid()) AND NOT public.is_banned((SELECT auth.uid())));

CREATE POLICY agent_runs_update ON public.agent_runs
  FOR UPDATE TO authenticated
  USING (user_id = (SELECT auth.uid()) AND NOT public.is_banned((SELECT auth.uid())))
  WITH CHECK (user_id = (SELECT auth.uid()) AND NOT public.is_banned((SELECT auth.uid())));

CREATE POLICY agent_runs_delete ON public.agent_runs
  FOR DELETE TO authenticated
  USING (user_id = (SELECT auth.uid()));

CREATE TABLE public.agent_run_steps (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  run_id uuid NOT NULL REFERENCES public.agent_runs(id) ON DELETE CASCADE,
  user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  step_index integer NOT NULL,
  kind text NOT NULL CHECK (kind IN ('plan', 'tool_call', 'tool_result', 'approval_request', 'approval_decision', 'final', 'error')),
  connector_id uuid,
  tool_name text,
  input_json jsonb,
  output_json jsonb,
  status text NOT NULL DEFAULT 'ok' CHECK (status IN ('ok', 'pending', 'approved', 'rejected', 'error')),
  duration_ms integer,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX agent_run_steps_run_step_idx
  ON public.agent_run_steps (run_id, step_index ASC, created_at ASC);

REVOKE ALL ON public.agent_run_steps FROM PUBLIC, anon;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.agent_run_steps TO authenticated;
GRANT ALL ON public.agent_run_steps TO service_role;

ALTER TABLE public.agent_run_steps ENABLE ROW LEVEL SECURITY;

CREATE POLICY agent_run_steps_select ON public.agent_run_steps
  FOR SELECT TO authenticated
  USING (user_id = (SELECT auth.uid()) AND NOT public.is_banned((SELECT auth.uid())));

CREATE POLICY agent_run_steps_insert ON public.agent_run_steps
  FOR INSERT TO authenticated
  WITH CHECK (
    user_id = (SELECT auth.uid())
    AND NOT public.is_banned((SELECT auth.uid()))
    AND EXISTS (
      SELECT 1 FROM public.agent_runs r
      WHERE r.id = run_id AND r.user_id = (SELECT auth.uid())
    )
  );

CREATE POLICY agent_run_steps_delete ON public.agent_run_steps
  FOR DELETE TO authenticated
  USING (user_id = (SELECT auth.uid()));

CREATE FUNCTION public.claim_agent_run_lease(
  _run_id uuid,
  _user_id uuid,
  _lease_token text,
  _lease_seconds integer DEFAULT 60
)
RETURNS SETOF public.agent_runs
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF _lease_token IS NULL OR length(trim(_lease_token)) < 8 THEN
    RAISE EXCEPTION 'invalid_lease_token';
  END IF;
  IF public.is_banned(_user_id) THEN
    RETURN;
  END IF;
  RETURN QUERY
  UPDATE public.agent_runs
  SET
    status = 'running',
    lease_token = _lease_token,
    leased_until = now() + make_interval(secs => greatest(10, least(coalesce(_lease_seconds, 60), 300))),
    updated_at = now()
  WHERE id = _run_id
    AND user_id = _user_id
    AND status IN ('queued', 'running')
    AND (leased_until IS NULL OR leased_until < now())
  RETURNING *;
END;
$$;

REVOKE ALL ON FUNCTION public.claim_agent_run_lease(uuid, uuid, text, integer) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.claim_agent_run_lease(uuid, uuid, text, integer) TO service_role;
