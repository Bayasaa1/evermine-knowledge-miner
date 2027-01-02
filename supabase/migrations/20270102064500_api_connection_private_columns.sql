-- Apply only AFTER deploying server-side key handlers. No data is removed or rewritten.
-- Clients may see owner-scoped metadata (RLS) but never query api_key directly.
revoke select, insert, update, delete on public.user_ai_keys from public, anon, authenticated;
revoke select(api_key), insert(api_key), update(api_key) on public.user_ai_keys from public, anon, authenticated;
grant select (id,user_id,provider,label,rank,enabled,model,endpoint,cost_kind,monthly_limit_usd,spend_usd,status,cooldown_until,created_at,updated_at) on public.user_ai_keys to authenticated;
-- Service-role-only handlers still require authenticated caller and exact owner/id filters.
grant select, insert, update, delete on public.user_ai_keys to service_role;
