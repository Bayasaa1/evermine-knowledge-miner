-- Founder-only Local Bridge Heartbeat for Council Control Center HUD.
-- Zero impact on existing user_ai_keys, mined data, or chat rooms.

CREATE TABLE IF NOT EXISTS public.council_bridge_status (
  user_id uuid PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  last_seen_at timestamptz NOT NULL DEFAULT now(),
  agent text NOT NULL DEFAULT 'claude',
  branch text NOT NULL DEFAULT 'cloudflare-live' CHECK (branch = 'cloudflare-live'),
  commit_sha text,
  updated_at timestamptz NOT NULL DEFAULT now()
);

REVOKE ALL ON public.council_bridge_status FROM PUBLIC, anon;
GRANT SELECT, INSERT, UPDATE ON public.council_bridge_status TO authenticated;
GRANT ALL ON public.council_bridge_status TO service_role;

ALTER TABLE public.council_bridge_status ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS council_bridge_status_founder_select ON public.council_bridge_status;
CREATE POLICY council_bridge_status_founder_select ON public.council_bridge_status
  FOR SELECT TO authenticated
  USING (user_id = (SELECT auth.uid()) AND (SELECT public.is_council_founder()));

DROP POLICY IF EXISTS council_bridge_status_founder_insert ON public.council_bridge_status;
CREATE POLICY council_bridge_status_founder_insert ON public.council_bridge_status
  FOR INSERT TO authenticated
  WITH CHECK (
    user_id = (SELECT auth.uid())
    AND (SELECT public.is_council_founder())
    AND branch = 'cloudflare-live'
  );

DROP POLICY IF EXISTS council_bridge_status_founder_update ON public.council_bridge_status;
CREATE POLICY council_bridge_status_founder_update ON public.council_bridge_status
  FOR UPDATE TO authenticated
  USING (user_id = (SELECT auth.uid()) AND (SELECT public.is_council_founder()))
  WITH CHECK (
    user_id = (SELECT auth.uid())
    AND (SELECT public.is_council_founder())
    AND branch = 'cloudflare-live'
  );
