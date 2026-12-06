CREATE INDEX IF NOT EXISTS mind_vaults_project_kind_updated_idx ON public.mind_vaults (project_id, kind, updated_at DESC);
CREATE INDEX IF NOT EXISTS mining_jobs_active_queue_idx ON public.mining_jobs (status, retry_after, created_at ASC, queue_position ASC) WHERE status IN ('queued', 'paused_quota', 'running', 'error');
CREATE INDEX IF NOT EXISTS project_content_public_visual_idx ON public.project_content (kind, created_at DESC) WHERE kind = 'VISUAL_CONTENT';
CREATE OR REPLACE FUNCTION public.claim_mining_jobs_batch(p_limit int DEFAULT 5, p_stale_minutes int DEFAULT 6)
RETURNS TABLE(id uuid, updated_at timestamptz)
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE
 candidate record;
 selected_id uuid;
 claimed_count int := 0;
 stale_before timestamptz := now() - make_interval(mins => greatest(6, coalesce(p_stale_minutes, 6)));
BEGIN
 FOR candidate IN
  SELECT j.user_id, min(j.created_at) AS oldest
  FROM public.mining_jobs j
  WHERE j.status IN ('queued','paused_quota','running','error')
    AND j.source_kind <> 'upload'
    AND (j.retry_after IS NULL OR j.retry_after <= now())
    AND (j.status <> 'running' OR j.updated_at < stale_before)
  GROUP BY j.user_id ORDER BY min(j.created_at), j.user_id
 LOOP
  EXIT WHEN claimed_count >= greatest(0, least(coalesce(p_limit,5),100));
  IF NOT pg_try_advisory_xact_lock(hashtextextended('mining-user:' || candidate.user_id::text, 0)) THEN CONTINUE; END IF;
  IF EXISTS (SELECT 1 FROM public.mining_jobs active WHERE active.user_id = candidate.user_id AND active.status = 'running' AND active.updated_at >= stale_before) THEN CONTINUE; END IF;
  SELECT j.id INTO selected_id FROM public.mining_jobs j
   WHERE j.user_id = candidate.user_id AND j.status IN ('queued','paused_quota','running','error')
     AND j.source_kind <> 'upload' AND (j.retry_after IS NULL OR j.retry_after <= now())
     AND (j.status <> 'running' OR j.updated_at < stale_before)
   ORDER BY j.created_at, j.queue_position, j.id
   LIMIT 1 FOR UPDATE SKIP LOCKED;
  IF selected_id IS NULL THEN CONTINUE; END IF;
  RETURN QUERY UPDATE public.mining_jobs j SET status = 'running', updated_at = now()
   WHERE j.id = selected_id RETURNING j.id, j.updated_at;
  claimed_count := claimed_count + 1;
 END LOOP;
END $$;
REVOKE EXECUTE ON FUNCTION public.claim_mining_jobs_batch(int,int) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.claim_mining_jobs_batch(int,int) TO service_role;