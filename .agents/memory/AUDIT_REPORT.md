# Evermind Deep Audit Report

## Domain A: Security, Auth (Lovable + Direct Supabase), DB Schema, Migrations & RLS
**Date:** 2026-12-16 (verified 2026-12-17 UTC)
**Base Commit:** `44455e1` (on `main`)
**Auditors:** Hydrogen (Antigravity + Supabase MCP) & Astra (`gpt-6.3-astra`)

### 1. Findings & Consensus Classification
| ID | Finding | Severity | Status | Evidence |
| --- | --- | --- | --- | --- |
| A-01 | Service-only & trigger `SECURITY DEFINER` RPCs (`claim_mining_jobs_batch`, `claim_mining_worker`, `get_published_mind_package`, etc.) had `EXECUTE` granted to `anon`/`authenticated` on restored DB `mkkrcfiyckjgxqfuexqu`; auth-only RPCs (`get_mining_status`, `open_dm`, etc.) allowed `anon` execute | **P0** | Fixed & Verified | `drizzle/migrations/0081_lock_down_service_only_and_anon_rpc_execute.sql` + live DB `execute_sql` |
| A-02 | `src/routes/api/public/cron/crypto-payouts.ts` still accepted `MINING_CRON_SECRET` via legacy `isAuthorizedCaller` fallback, bypassing `cron-auth.ts` `"mining"` scope isolation | **P1** | Fixed & Tested | `src/routes/api/public/cron/crypto-payouts.ts`, `src/integrations/supabase/cron-auth.test.ts` |
| A-03 | `sanitizeNext()` in `src/routes/auth.tsx` did not block `/\evil.com` or control chars, and direct Supabase OAuth (`VITE_DIRECT_SUPABASE_AUTH=true`) bypassed `AuthPage` `InterestOnboardingModal` by redirecting straight to `next` | **P1/P2** | Fixed & Tested | `src/auth-mode.ts`, `src/auth-mode.test.ts`, `src/routes/auth.tsx` |
| A-04 | Public `GET` endpoints `/api/mind-face` and `/api/mind-level` queried `supabaseAdmin` without `ipRateLimit` or `project:<uuid>` validation | **P2** | Fixed & Tested | `src/lib/mind-id.ts`, `src/lib/project-mind-id.test.ts`, `src/routes/api/mind-{face,level}.ts` |
| A-05 | `0080_apply_pending_connectors_and_agent_runs.sql` suspected duplicate of `0079` | **REJECTED** | Verified Benign | `0080` contains only `SELECT 1;` |
| A-06 | `admin.functions.ts` `logActivity` does not call `assertNotBanned` | **REJECTED** | Deferred / Intentional | Records client-side security telemetry (`sign-in`, `suspicious retry`) scoped to `context.userId` |

### 2. Hydrogen vs Astra Debate Notes
- **Astra's Critique & Contribution:** Astra confirmed `0080` is non-duplicative (`REJECTED`) and independently identified that direct Supabase OAuth returning straight to `returnUrl` (`next`) would skip `AuthPage`'s `InterestOnboardingModal` onboarding step (`P2`). Hydrogen and Astra converged on routing direct OAuth back through `/auth?next=<cleanNext>` via `buildOAuthRedirectUrl()`.
- **DB Root Cause:** Even though historical migrations `0041` and `0057` included `REVOKE EXECUTE`, restoring/cloning `mkkrcfiyckjgxqfuexqu` left `anon` and `authenticated` `EXECUTE` privileges on 26 functions. Hydrogen + Astra converged on an idempotent `0081` migration using `to_regprocedure(...)`.

### 3. Experiments Run
- **Pre-fix Supabase SQL (`mkkrcfiyckjgxqfuexqu`):** `has_function_privilege('anon', p.oid, 'EXECUTE')` returned `true` for `claim_mining_jobs_batch`, `claim_mining_worker`, `get_published_mind_package`, `get_mining_status`, `open_dm`, and 8 trigger functions.
- **Post-fix Supabase SQL (`mkkrcfiyckjgxqfuexqu` after `apply_migration` `0081`):** `anon_exec = false, auth_exec = false` verified on all service-only & trigger functions; `anon_exec = false, auth_exec = true` verified on `get_mining_status`, `set_mining_paused`, and `open_dm`.

### 4. Fixes Applied & Proof Tests
- Created `drizzle/migrations/0081_lock_down_service_only_and_anon_rpc_execute.sql` (+ `meta/0081_snapshot.json`, `_journal.json`) + `src/rpc-grants.test.ts`, and applied `0081` to `mkkrcfiyckjgxqfuexqu`.
- Updated `src/routes/api/public/cron/crypto-payouts.ts` and expanded `src/integrations/supabase/cron-auth.test.ts`.
- Added `sanitizeNext` and `buildOAuthRedirectUrl` in `src/auth-mode.ts` + `src/auth-mode.test.ts`, wired into `src/routes/auth.tsx`.
- Added `isProjectMindId` in `src/lib/mind-id.ts` + `src/lib/project-mind-id.test.ts`, and wired `ipRateLimit` + `isProjectMindId` into `src/routes/api/mind-face.ts` and `src/routes/api/mind-level.ts`.

### 5. Verification Results (Post-Final-Edit)
- `bunx tsc --noEmit`: **Passed** (`exit code 0`)
- `bun test src/`: **491 pass, 6 skip, 0 fail** (6 `.database.test.ts` skipped without live DB credentials)
- `bun run build`: **Passed** (`exit code 0`, `✓ built in 1.41s`)

### 6. Deferred Items
- Enable Supabase **Leaked Password Protection** (`auth_leaked_password_protection` advisor warning) in the Supabase Auth dashboard when configuring production/staging auth.
- Live Google/Apple direct OAuth round-trip on `dev.ever-mind.dev` (`W2.5` `[human]` dependency).
