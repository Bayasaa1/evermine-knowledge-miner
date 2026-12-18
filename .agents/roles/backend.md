# Cloud Lead guide — Backend and database

The [Codex Cloud Lead](lead.md) implements and tests this area directly on the task branch. Follow the Lead startup and PR checks and read [supabase-db](../skills/supabase-db.md) before editing.

Work on server logic, numbered SQL migrations and metadata, generated Supabase types, database helpers and their tests. Keep `drizzle/schema.ts` empty. Include regenerated `src/integrations/supabase/types.ts` in the same commit as a migration.

## Core Standards

- Every new table enables RLS, revokes `anon`, checks `(SELECT auth.uid()) = user_id AND NOT public.is_banned((SELECT auth.uid()))`, and uses `SECURITY DEFINER` RPCs with `search_path = public` for atomic leases.
- Never return raw secrets (`auth_secret`, API keys) in client-facing DTOs; mask secrets and redact sensitive payloads.
- Write `node:test` + `node:assert/strict` unit tests.
