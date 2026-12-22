-- Founder-only Command Center: Council execution tasks & strict RLS lockdown
-- Strictly preserves all existing mined video/checkpoint data and regular chat rooms.

CREATE OR REPLACE FUNCTION public.is_council_founder()
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public, auth
AS $$
  SELECT
    lower(coalesce(auth.jwt() ->> 'email', '')) = 'bayasaa61@gmail.com'
    AND EXISTS (
      SELECT 1
      FROM auth.users u
      WHERE u.id = (SELECT auth.uid())
        AND lower(u.email) = 'bayasaa61@gmail.com'
        AND u.email_confirmed_at IS NOT NULL
    )
    AND NOT public.is_banned((SELECT auth.uid()));
$$;

REVOKE ALL ON FUNCTION public.is_council_founder() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.is_council_founder() TO authenticated, service_role;

CREATE TABLE IF NOT EXISTS public.council_tasks (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  title text NOT NULL,
  task_prompt text NOT NULL,
  debate_summary text NOT NULL DEFAULT '',
  target_branch text NOT NULL DEFAULT 'cloudflare-live' CHECK (target_branch = 'cloudflare-live'),
  status text NOT NULL DEFAULT 'pending_approval' CHECK (
    status IN ('pending_approval', 'queued', 'running', 'succeeded', 'failed')
  ),
  logs text NOT NULL DEFAULT '',
  commit_sha text,
  release_tag text,
  result_summary text,
  approved_at timestamptz,
  started_at timestamptz,
  finished_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS council_tasks_status_created_idx
  ON public.council_tasks (status, created_at ASC);

CREATE INDEX IF NOT EXISTS council_tasks_user_created_idx
  ON public.council_tasks (user_id, created_at DESC);

REVOKE ALL ON public.council_tasks FROM PUBLIC, anon;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.council_tasks TO authenticated;
GRANT ALL ON public.council_tasks TO service_role;

ALTER TABLE public.council_tasks ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS council_tasks_founder_select ON public.council_tasks;
CREATE POLICY council_tasks_founder_select ON public.council_tasks
  FOR SELECT TO authenticated
  USING (user_id = (SELECT auth.uid()) AND public.is_council_founder());

DROP POLICY IF EXISTS council_tasks_founder_insert ON public.council_tasks;
CREATE POLICY council_tasks_founder_insert ON public.council_tasks
  FOR INSERT TO authenticated
  WITH CHECK (
    user_id = (SELECT auth.uid())
    AND target_branch = 'cloudflare-live'
    AND public.is_council_founder()
  );

DROP POLICY IF EXISTS council_tasks_founder_update ON public.council_tasks;
CREATE POLICY council_tasks_founder_update ON public.council_tasks
  FOR UPDATE TO authenticated
  USING (user_id = (SELECT auth.uid()) AND public.is_council_founder())
  WITH CHECK (
    user_id = (SELECT auth.uid())
    AND target_branch = 'cloudflare-live'
    AND public.is_council_founder()
  );

DROP POLICY IF EXISTS council_tasks_founder_delete ON public.council_tasks;
CREATE POLICY council_tasks_founder_delete ON public.council_tasks
  FOR DELETE TO authenticated
  USING (user_id = (SELECT auth.uid()) AND public.is_council_founder());

-- Restrict Council Room messages inside public.chat_messages strictly to the verified founder.
-- Regular rooms and Assistant Hub messages remain unaffected.
DROP POLICY IF EXISTS chat_messages_council_founder_restrictive ON public.chat_messages;
CREATE POLICY chat_messages_council_founder_restrictive ON public.chat_messages
  AS RESTRICTIVE
  FOR ALL TO authenticated
  USING (mind_id <> 'council:hub' OR public.is_council_founder())
  WITH CHECK (mind_id <> 'council:hub' OR public.is_council_founder());
