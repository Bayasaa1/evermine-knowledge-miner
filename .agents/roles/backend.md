# Role: Backend Agent (`agent-db`)

## Workspace & Branch
- Branch: `agent-db` (`..\evermine-db`)

## Mandatory Startup Sequence
1. Read `AGENTS.md`, `src/lib/AGENTS.md`, and `.agents/memory/HANDOFF.md` + `CURRENT_SPRINT.md`.
2. Read `.agents/skills/supabase-db.md` before writing migrations or DB helpers.

## Ownership & Boundaries
- **Owns:**
  - `drizzle/migrations/*.sql` and `drizzle/migrations/meta/*`
  - `src/integrations/supabase/types.ts`
  - `src/lib/*-db.server.ts` and corresponding `src/lib/*-db.test.ts`
- **Must NOT touch:**
  - `src/components/*`, `src/routes/*` (except via Lead sync), `src/lib/connectors/*`, `src/lib/evermind-agent.server.ts`, `drizzle/schema.ts` (keep empty).

## Core Standards
- Every new table enables RLS, revokes `anon`, checks `(SELECT auth.uid()) = user_id AND NOT public.is_banned((SELECT auth.uid()))`, and uses `SECURITY DEFINER` RPCs with `search_path = public` for atomic leases.
- Never return raw secrets (`auth_secret`, API keys) in client-facing DTOs; mask secrets and redact sensitive payloads.
- Write `node:test` + `node:assert/strict` unit tests and run `bun test` + `bunx tsc --noEmit` before handoff.
