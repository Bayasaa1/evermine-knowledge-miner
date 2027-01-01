# Bug Log & Known Constraints

## 2027-01-01 · Phase 0 — `MiningAutoResume` bypasses `mining_control` & stale 230-job queue
1. **Browser auto-resume ignores `public.mining_control.mining_paused` and retries failing jobs on every page open (`src/components/mining-auto-resume.tsx`, `src/lib/mining-jobs.functions.ts`)**
   - *Evidence:* On 2027-01-01 (`created_last_24h = 0`), opening `https://evermind.pages.dev/` triggered `MiningAutoResume` → `runNextChunk()` on 6 stale `2026-11-21` `running` jobs (`updated_at = 2027-01-01 07:43:11 UTC`), leaving `6 running + 224 queued = 230` (`316/2569 parts`). Code grep confirmed `miningGateReason` / `mining_control` is checked ONLY in `resume-mining.ts` cron and `mining-master-controls.tsx`, **never** in `runNextChunk()` or `MiningAutoResume`.
   - *Mitigation & Fix (2027-01-01):* Set `public.mining_control.mining_paused = true` on `mkkrcfiyckjgxqfuexqu` and closed the 230 stale `2026-11-21` jobs as `stopped` (zero jobs deleted; `done: 500`, `11,000` `mind_vaults`, `15` `gemini` keys preserved). Enforced `readMiningControlGate()` (via `supabaseAdmin`, fail-closed) inside `runNextChunk()` and `getMiningControlGate` before any claim, stopped all auto-resume lanes on `res.paused`, and added exponential backoff (1m→30m cap, 30m immediate on `model_unavailable`).
2. **All 6 `running` jobs display `"Google changed its free Gemini models and no free model answered for this key right now."`**
   - *Evidence:* `ai_usage_events` (`role = 'mine'`, `2026-12-10`..`2026-12-22`) shows `gemini-3.5-flash-lite` (`ok: 4635`, `503: 1585`, `429: 875`, last `ok` `2026-12-30`) vs fallback `gemini-2.5-flash` (`ok: 298`, **`404: 1547`**, `503: 429`, `429: 871`). `raiseForGemini()` (`src/lib/user-ai.server.ts:1325`) turned any `404` into that generic message.
   - *Fix (2027-01-01):* Added `SKIPPED_VIDEO_FALLBACK_MODELS` (`gemini-2.5-flash`), immediate 1-hour `MODEL_404_BREAKER_OPEN_MS`, `classifyVideoMiningError`, fail-closed `available()` check in `geminiGenerate`, preserved primary `503`/`429` errors over fallback `404`, and updated `raiseForGemini(res, model)` to report the exact failing model name and HTTP code.

## 2026-12-31 · Desktop route widths and localized usage

- Adding the rail left Search in a 48rem column and Chats at 36rem. Inspect nested components as well. Studio and project pages use a guided form and a carousel. Verify 1024, 1440 and 2048 px separately and compare phone captures before and after.
- API Manager rendered local midnight and a countdown on the server. Reproduced React error 418 on /keys and removed the initial time-dependent text. Start with a stable placeholder until mount. Test rejected usage reads without exposing private records.

## 2026-12-31 · Desktop navigation and feed

- The shell reserved 240 px on the left while the dock still rendered at the bottom. The mobile overlay crowded desktop video and the narrow action column clipped text. Share one rail width across navigation and shell, and keep desktop metadata separate from playback. Verify compact and expanded widths, long translated labels, focus mode and mobile paths.
- Fullscreen excludes overlays portalled to the body. Mount player popovers inside the fullscreen element when present and check the captions switch in both modes.

## 2026-12-30 · Guest actions, upload disclosure, search and Council routing

- Guests could select a file before authentication and see cancel on an empty queue. Gate the controls and restored Studio steps on authentication. Check cancellable statuses before offering cancel and preserve the return path after sign-in.
- The device-only promise conflicted with native storage and direct Gemini uploads. Share localized disclosures that distinguish the two paths and show them before file selection. Keep onboarding aligned with available sign-in options.
- Chronological substring results put Trust ahead of Rust. Test whole-word title priority and stable ties across loaded results. Server pagination still limits which candidates can be ranked.
- Default selection, empty selection fallback and synthesis could involve Claude without an explicit request. Keep empty selections empty and synthesize only with selected successful responders. Cover these paths with unit tests and check displayed recipients without sending paid traffic.

## 2026-12-30 · NVIDIA requests failed before network I/O in Workers

- Both Council paths showed an immediate connection failure. Local workerd reproduced an illegal invocation with zero upstream requests. Calling opts.fetchImpl(...) passed the options object as the receiver of Workers fetch in src/lib/nvidia-council.server.ts.
- Destructure fetchImpl and invoke it directly. The same workerd harness then observed two successful requests to a simulated upstream. Both live paths also succeeded.
- Keep a receiver-sensitive test for both paths. Arrow-function mocks alone miss this failure.

## 2026-12-23 · Council approval boundaries

Omitted actions could queue arbitrary prompts. The old runner used privileged credentials, staged unrelated paths and echoed process output. Require an existing pending ID, immutable task content, owner-scoped atomic claims, an isolated patch and offline checks. Raw agent output stays out of logs. Monitor for stale running jobs after session expiry.

## 2026-12-22 · Stale mining queue and unavailable Gemini fallback

An unlinked queue row can coexist with a completed Mind in the same scope. The first 500 rows also hid older completions. Resolve the exact indexed Mind before work and page through history. The configured fallback accounted for the observed video 404s. Preserve congestion when it is unavailable. Live signed-in display and a real fallback call still need verification.

## 2026-12-20 · Cloudflare production isolation and account restore

A Git branch cannot change the Pages project's production selection on its own. Verify cutover and health SHA as described in README.md. The previous generated Wrangler redirect can point to a missing Workers config in reused worktrees. The two SQL histories must precede supabase/cloudflare/after-drizzle.sql. The v1 account backup has no Auth identities or external owner rows. Missing parents halt restore by default. Import before creating a different owner UUID and before signed links expire.

## 2026-12-19 · Lovable Home stopped before the first public video read

3e00fc41 removed the original public .env. Commit 06d9f41e introduced another project's .env.production and config identity. f08785bf moved those defaults out of the Lovable build, and 5aa7d961 restored config.toml alone. The project identifier in config.toml does not populate Vite variables. A clean build of 5aa7d961 without host overrides reproduced the missing Supabase URL and publishable key error, zero video requests and the persistent loading state. No live deployment logs were available.

No Supabase or Drizzle migration changed after 5d1f7833. The original anonymous projection on the Lovable project reported 733 published visual content rows, and the public handles RPC worked. Confirm the generated client contains the intended public project URL and that both feed queries actually run before publishing.

## Resolved in Domain E Audit (2026-12-17)
1. **Stale in-flight translation responses leaked across account switches & prototype keys collided in `dynamic-translate.ts` (`i18n.ts` storage crash)**
   - *Cause:* `flush()` awaited `translateTexts()` without a generation counter, allowing Account A's late response to repopulate cache/localStorage after `clearTranslationCache()`; `Cache` used `{}` (returning inherited `constructor`/`toString`/`__proto__`); `i18n.ts` lacked `try/catch` around `localStorage.getItem` and skipped `<html lang/dir>` updates when `setItem` threw.
   - *Fix:* Added `generation` checks in `flushTranslations`, `Object.create(null)` + `Object.hasOwn` lookup in `dynamic-translate.ts`, and storage-safe `hydrate()`/`setGlobalLang()` in `i18n.ts`.
2. **Community & Chat silent mutation failures, search discovery over-fetching, and EN-only core chrome (`community.tsx`, `chats.index.tsx`, `search-discovery.ts`, `__root.tsx`, `bottom-nav.tsx`, `vaults.tsx`, `auth.tsx`, `chat-heads.tsx`)**
   - *Cause:* `community.tsx` swallowed `deletePost`/`listPosts` errors; `chats.index.tsx` ignored `.delete()` errors and leaked Blob URLs; `search.tsx` didn't sync `?q=`, ignored `AbortSignal`/errors, and scanned 500 unrelated `project_outlines`; `<BottomNav />` wasn't reading `useLang()`; `__root.tsx` fallbacks, `vaults.tsx`, and `auth.tsx` lacked EN/MN/KO copy; `chat-heads.tsx` used unscoped `localStorage`.
   - *Fix:* Added row-checked `deletePost`, separate loading/error/empty states, per-item `removeSelected` error tracking + `URL.revokeObjectURL`, `loadDiscoveryIndex` (page-scoped outlines + `AbortSignal` + error propagation), `?q=` sync, `useLang()` in `BottomNav` + EN/MN/KO dicts, and `userId`-scoped `chatHeadsKey`.

## Resolved in Domain D Audit (2026-12-17)
1. **Persona Minds (`persona:<uuid>`) failed `/api/mind-voice` and skipped cloned voices/faces**
   - *Cause:* `/api/mind-voice` only checked `findMind` + `getPublicProjectMind` (which rejects non-`project:` IDs), and `getLiveClone` / `/api/mind-face` also rejected `persona:<uuid>`.
   - *Fix:* Added `isPersonaMindId` (`mind-id.ts`), extended `resolveLiveClone` (`persona-clone.server.ts`) and `/api/mind-face` to support published owned personas, and wired `getPersonaMind` into `/api/mind-voice`.
2. **Viewer Brain concurrent init `23505` races, lost updates, and invalid UUID queries (`viewer-brain.functions.ts`)**
   - *Cause:* `loadViewerBrain`/`mergeSession`/`saveFeedInterests` used check-then-insert without `23505` conflict recovery, updates overwrote concurrent sessions/edits without CAS, `projects` lookup ran on `persona:`/catalog IDs, and `eraseSince` lacked timestamp validation.
   - *Fix:* Added `resolveMindAssociation`, `getOrCreateViewerBrain`, `updateBrainWithRetry` (optimistic CAS on `updated_at`, up to 3 attempts), and `Date.parse` validation in `eraseSince`.
3. **Project content/merge relocation collisions, stale derived rows, and community orphan uploads (`projects.ts`, `community.ts`, `mind-chat.ts`, `p2p-crypto.server.ts`)**
   - *Cause:* `moveIntoProject`/`mergeProjects`/`fileProjectInto` preserved colliding `sequence_index` values and skipped target checks/vault-job sync/`topics:` cleanup; `mind-chat.ts` returned SSE before `saveRoomMindReply`; `baseEvidence` called unguarded `BigInt`; `community.ts` skipped MIME/size validation and storage rollback on insert errors.
   - *Fix:* Added `moveProjectRows`, moved `saveRoomMindReply` before `body.stream` return, added `parseHexBigInt` in `baseEvidence`, and added `validateUserMediaFile` + `insertWithMedia` cleanup in `community.ts`.

## Resolved in Domain C Audit (2026-12-17)
1. **`listConnectorsForExecution(userId, [])` leaked all enabled connectors when user selected none**
   - *Cause:* Empty `connectorIds` array fell through the `connectorIds.length > 0` branch and omitted the `.in("id", ...)` filter.
   - *Fix:* Empty `connectorIds` (`Array.isArray(connectorIds) && connectorIds.length === 0`) now returns `[]` immediately; URL edits also reset `last_status` to `"untested"`.
2. **Initialization rejections & non-executing turns corrupted `agent_runs` state**
   - *Cause:* `listConnectorsForExecution` / `hydrateMcpToolsIfEmpty` / `appendAgentStep("approval_decision")` ran outside `try/catch`, `!decision.action`/`!matched` only updated in-memory `stepIndex`, and `/api/agent-run` sent app errors through `aiErrorResponse`.
   - *Fix:* Moved init inside `try`, persisted `currentStep` consistently, added `current_step` predicate to `claimApprovalTransition`, and added `AgentRunError` (`400`/`404`/`409`).
3. **SSRF/Redirect gaps in `safe-endpoint.ts`, `webhook.ts`, and `mcp-client.ts`**
   - *Cause:* Expanded/IPv4-compatible IPv6 & trailing dots bypassed `isSafeEndpoint`, `web_allowlist` allowed cross-host redirects, `POST` calls followed 3xx redirects, and MCP didn't enforce `allowedTools`.
   - *Fix:* Added 8-hextet IPv6 normalization + trailing-dot stripping, `allowRedirect: false` on mutating POSTs, `isAllowedRedirectUrl` host pinning for `web.read_page`, and `allowedTools` membership guard in `callMcpConnectorTool`.

## Resolved in Domain B Audit (2026-12-17)
1. **Maintenance cursor rollback & stuck `doneJob` starvation (`resume-mining.ts`)**
   - *Cause:* Falling through from maintenance to mining overwrote newly committed `cursors` with the pre-maintenance `state.cursors` snapshot, and updated via `.is("token", null)` instead of claiming through `claim_mining_worker`.
   - *Fix:* Extracted `workerTurn` in `src/lib/mining-worker-maintenance.server.ts` so every worker invocation acquires/releases the DB lease atomically via `claim_mining_worker` and preserves cursor updates.
2. **Duplicate upload vaults & unsafe finalization / partial-clobber races (`finalize-job.server.ts`, `native-mine.ts`)**
   - *Cause:* `finalizeMiningJob` skipped vault reuse when `videoId` was empty (`source_kind === "upload"`), wrote vaults/versions before verifying `status = "done"` & `vault_id IS NULL`, and allowed late partial writes to overwrite `"mined"` vaults.
   - *Fix:* Added deterministic `uploadVaultId`, upload `mind_id` lookup, `updated_at`/`status`/`vault_id` CAS guards across finalization and repair callers (`auto-repair.server.ts`, `retime.functions.ts`), and `payload->>status != 'mined'` protection for partial saves.
3. **Retry-budget infinite loops & global backoff blocking completed Mind saves**
   - *Cause:* `listMiningJobs` reset `error` rows to `attempts: 0` on polling, `runNextChunk` never incremented `attempts`, `resume-mining.ts` endlessly revived `abandoned` jobs by error regex, and `allKeysResting` skipped `savePendingMiningMind`.
   - *Fix:* Centralized `claimBlock`/`miningFailure` in `src/lib/mining-jobs.ts`, removed polling error resets, removed unbounded abandoned revival, and let `workerTurn` flush done Minds during AI backoff.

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
