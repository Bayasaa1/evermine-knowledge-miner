# Skill: Supabase & Drizzle Migrations (`supabase-db`)

1. **Numbering & Files:**
   - Check latest migration index in `drizzle/migrations/meta/_journal.json` (currently `0079`).
   - Create `drizzle/migrations/XXXX_descriptive_name.sql`, `drizzle/migrations/meta/XXXX_snapshot.json`, and append entry to `drizzle/migrations/meta/_journal.json`.
   - **Never** populate `drizzle/schema.ts` — keep it empty!
2. **RLS & Grants Checklist:**
   - `REVOKE ALL ON public.<table> FROM PUBLIC, anon;`
   - `GRANT SELECT, INSERT, UPDATE, DELETE ON public.<table> TO authenticated;` (only what client needs; use `service_role` only for admin/RPC paths).
   - `ALTER TABLE public.<table> ENABLE ROW LEVEL SECURITY;`
   - Policies must check `(SELECT auth.uid()) = user_id` and `NOT public.is_banned((SELECT auth.uid()))`.
3. **Atomic RPCs:**
   - Use `LANGUAGE plpgsql SECURITY DEFINER SET search_path = public` for lease claims or multi-table state transitions (`claim_agent_run_lease`).
   - `REVOKE ALL` from `PUBLIC, anon, authenticated` and `GRANT EXECUTE` only to `service_role` when the RPC bypasses RLS.
4. **Type Sync:**
   - Update `src/integrations/supabase/types.ts` in the same commit (`Tables` in alphabetical order with `ComputedFields: never`, `Functions` in alphabetical order).
