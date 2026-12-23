-- Council only. Require a current verified founder session, including on
-- direct PostgREST calls. No editable user_metadata claims are trusted.
CREATE OR REPLACE FUNCTION public.is_council_founder()
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path = ''
AS $$
  SELECT coalesce((auth.jwt() ->> 'email') = 'bayasaa61@gmail.com', false)
    AND EXISTS (
      SELECT 1 FROM auth.users u
      JOIN auth.sessions s ON s.user_id = u.id
      WHERE u.id = auth.uid() AND u.email = 'bayasaa61@gmail.com'
        AND u.email_confirmed_at IS NOT NULL AND u.deleted_at IS NULL
        AND s.id::text = (auth.jwt() ->> 'session_id')
        AND (s.not_after IS NULL OR s.not_after > now())
    ) AND NOT public.is_banned(auth.uid());
$$;
REVOKE ALL ON FUNCTION public.is_council_founder() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.is_council_founder() TO authenticated;

-- Restrict hub reads/writes even if a generic permissive chat policy is added.
DROP POLICY IF EXISTS chat_messages_council_founder_restrictive ON public.chat_messages;
CREATE POLICY chat_messages_council_founder_restrictive ON public.chat_messages
  AS RESTRICTIVE FOR ALL TO authenticated
  USING (mind_id IS DISTINCT FROM 'council:hub' OR
    (user_id = (SELECT auth.uid()) AND (SELECT public.is_council_founder())))
  WITH CHECK (mind_id IS DISTINCT FROM 'council:hub' OR
    (user_id = (SELECT auth.uid()) AND (SELECT public.is_council_founder())));
CREATE POLICY council_deny_anonymous ON public.chat_messages AS RESTRICTIVE FOR ALL TO anon
  USING (mind_id IS DISTINCT FROM 'council:hub') WITH CHECK (mind_id IS DISTINCT FROM 'council:hub');

REVOKE ALL ON public.council_tasks FROM PUBLIC, anon, authenticated;
GRANT SELECT, INSERT ON public.council_tasks TO authenticated;
GRANT UPDATE (status, approved_at, started_at, finished_at, updated_at, logs,
  commit_sha, release_tag, result_summary) ON public.council_tasks TO authenticated;
DROP POLICY IF EXISTS council_tasks_founder_delete ON public.council_tasks;
ALTER POLICY council_tasks_founder_insert ON public.council_tasks WITH CHECK (
  user_id = (SELECT auth.uid()) AND (SELECT public.is_council_founder())
  AND target_branch = 'cloudflare-live' AND status = 'pending_approval'
  AND approved_at IS NULL AND started_at IS NULL AND finished_at IS NULL
  AND commit_sha IS NULL AND release_tag IS NULL AND result_summary IS NULL AND logs = ''
  AND length(btrim(title)) BETWEEN 1 AND 140 AND length(btrim(task_prompt)) BETWEEN 1 AND 4000
  AND length(debate_summary) <= 2000
);

CREATE OR REPLACE FUNCTION public.guard_council_transition()
RETURNS trigger LANGUAGE plpgsql SECURITY INVOKER SET search_path = ''
AS $$
BEGIN
  IF public.is_council_founder() IS NOT TRUE OR NEW.user_id IS DISTINCT FROM auth.uid()
    OR NEW.target_branch <> 'cloudflare-live' THEN
    RAISE EXCEPTION 'Forbidden' USING ERRCODE = '42501';
  END IF;
  IF TG_OP = 'INSERT' THEN
    IF NEW.status <> 'pending_approval' OR NEW.approved_at IS NOT NULL THEN
      RAISE EXCEPTION 'Approval required' USING ERRCODE = '42501';
    END IF;
    RETURN NEW;
  END IF;
  IF (NEW.id, NEW.user_id, NEW.task_prompt, NEW.title, NEW.debate_summary, NEW.target_branch)
    IS DISTINCT FROM (OLD.id, OLD.user_id, OLD.task_prompt, OLD.title, OLD.debate_summary, OLD.target_branch) THEN
    RAISE EXCEPTION 'Immutable Council task' USING ERRCODE = '42501';
  END IF;
  NEW.updated_at := now();
  NEW.started_at := OLD.started_at;
  NEW.finished_at := OLD.finished_at;
  IF OLD.status = 'pending_approval' AND NEW.status = 'queued' AND NEW.approved_at IS NOT NULL THEN
    NEW.approved_at := now();
  ELSIF OLD.status = 'queued' AND NEW.status = 'running' AND OLD.approved_at IS NOT NULL THEN
    NEW.approved_at := OLD.approved_at;
    NEW.started_at := now();
  ELSIF (OLD.status IN ('queued','pending_approval','running') AND NEW.status = 'failed')
     OR (OLD.status = 'running' AND NEW.status = 'succeeded' AND OLD.approved_at IS NOT NULL
         AND NEW.commit_sha ~ '^[0-9a-f]{40}$' AND NEW.release_tag ~ '^v-[0-9]{8}-[0-9]{4}-council-[0-9a-f]{8}$') THEN
    NEW.approved_at := OLD.approved_at;
    NEW.finished_at := now();
  ELSE
    RAISE EXCEPTION 'Invalid Council task transition' USING ERRCODE = '42501';
  END IF;
  RETURN NEW;
END;
$$;
REVOKE ALL ON FUNCTION public.guard_council_transition() FROM PUBLIC, anon, authenticated;
CREATE TRIGGER council_transition BEFORE INSERT OR UPDATE ON public.council_tasks
FOR EACH ROW EXECUTE FUNCTION public.guard_council_transition();

-- Atomic, owner-scoped claim. An older database without this migration
-- cannot hand a task to the new bridge. Never execute a second claim for a job.
CREATE OR REPLACE FUNCTION public.claim_council_task()
RETURNS uuid LANGUAGE plpgsql SECURITY INVOKER SET search_path = ''
AS $$
DECLARE claimed uuid;
BEGIN
  IF public.is_council_founder() IS NOT TRUE THEN
    RAISE EXCEPTION 'Forbidden' USING ERRCODE = '42501';
  END IF;
  UPDATE public.council_tasks SET status = 'running'
  WHERE id = (
    SELECT id FROM public.council_tasks
    WHERE user_id = auth.uid() AND target_branch = 'cloudflare-live'
      AND status = 'queued' AND approved_at IS NOT NULL AND started_at IS NULL
    ORDER BY approved_at, id LIMIT 1 FOR UPDATE SKIP LOCKED
  ) RETURNING id INTO claimed;
  RETURN claimed;
END;
$$;
REVOKE ALL ON FUNCTION public.claim_council_task() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.claim_council_task() TO authenticated;
