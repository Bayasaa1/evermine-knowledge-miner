# Bug Log & Known Constraints

## Resolved in Domain A Audit (2026-12-16 / 2026-12-17)
1. **Restored Supabase project `mkkrcfiyckjgxqfuexqu` retained `anon`/`authenticated` `EXECUTE` grants on service-only RPCs**
   - *Cause:* Database restore/export reset function default privileges, leaving `claim_mining_jobs_batch`, `claim_mining_worker`, and `get_published_mind_package` callable by `anon`/`authenticated` even though `0041`/`0057` had revoked them.
   - *Fix:* Added idempotent `drizzle/migrations/0081_lock_down_service_only_and_anon_rpc_execute.sql` and applied it via `supabase_mcp` to `mkkrcfiyckjgxqfuexqu`.
2. **`crypto-payouts.ts` bypassed `cron-auth.ts` `scope === "mining"` isolation**
   - *Cause:* Legacy `isAuthorizedCaller(..., MINING_CRON_SECRET)` fallback remained after `W2.4`.
   - *Fix:* Removed the fallback in `src/routes/api/public/cron/crypto-payouts.ts` and added proof test in `cron-auth.test.ts`.
3. **`auth.tsx` redirect sanitization and direct OAuth onboarding skip**
   - *Cause:* `sanitizeNext()` allowed `/\evil.com` / control chars, and `VITE_DIRECT_SUPABASE_AUTH=true` redirected straight to `next`, skipping `AuthPage` `InterestOnboardingModal`.
   - *Fix:* Extracted `sanitizeNext` and `buildOAuthRedirectUrl` to `src/auth-mode.ts` with proof tests in `src/auth-mode.test.ts`.

## Windows MCP build — resolved 2026-12-16

MCP 3.6.0 rejected src/routes because Vite supplies a slash-separated root and Windows resolves native backslashes. Normalize a copy of the root for the Windows configResolved hook only. Vercel file tracing also needs parent directory readlink access. Sandbox ECONNREFUSED in search-visible.database.test.ts cleared with network access.

## Resolved in Sprint 1 (2026-12-16)
1. **`isSafeEndpoint("")` returns `true` for optional AI endpoints**
   - *Cause:* `src/lib/safe-endpoint.ts` allows empty custom AI endpoint strings (`if (!raw) return true;`).
   - *Fix:* `validateEndpointUrl()` in `src/lib/connectors-db.server.ts` and `registry.ts` explicitly require non-empty URLs before calling `isSafeEndpoint()`.
2. **`project_outlines` column mismatch in `evermind-internal.ts`**
   - *Cause:* Initial draft queried `scope` and `chapters` as top-level columns on `project_outlines`.
   - *Fix:* Updated `src/lib/connectors/evermind-internal.ts` to select `project_id, keywords, outline, updated_at` and read `outline.videos` safely.
3. **Gemini key regex length in `redactKeys` test**
   - *Cause:* `KEY_SHAPES` in `src/lib/chat-commands.ts` matches `AIza[0-9A-Za-z_-]{35}` (39 chars total); a 40-char test fixture bypassed word-boundary matching.
   - *Fix:* Corrected fixture in `src/lib/agent-runs-db.test.ts` to a 39-char Gemini key shape.
4. **`bun:test` type resolution under `tsc --noEmit`**
   - *Cause:* Project `tsconfig.json` includes `@types/node` and `vite/client`, not `@types/bun`.
   - *Fix:* Standardized Sprint 1 test files on `node:test` + `node:assert/strict`, matching existing repo tests.

## Open Environment / Platform Notes
- **Windows `vite build` path separator check in `@lovable.dev/mcp-js`:** Running `vite build` on Windows fails in `assertContains` (`routesDir "src/routes" must resolve under C:/..., got C:\...`). Linux/Lovable CI builds cleanly; on Windows, keep `src/routeTree.gen.ts` synchronized whenever adding routes under `src/routes/`.
- **Live DB integration tests:** 6 `*.database.test.ts` tests skip automatically when no live Supabase DB connection is configured in the test environment.
- **Pre-existing roadmap open items (see `roadmap.md`):**
  - Confirm `0079_connectors_and_agent_runs.sql` applies cleanly in Supabase / Lovable deployment and test `/api/connectors` + `/api/agent-run` end-to-end on `ever-mind.dev`.
  - Storage `public_buckets_blocked` for public avatars bucket and live funded 5-network crypto transfer verification remain open in `roadmap.md`.
