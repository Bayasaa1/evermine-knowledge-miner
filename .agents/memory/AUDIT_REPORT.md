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

---

## Domain B: Knowledge Mining Pipeline, Queues, Leases, Retries & Cron Jobs
**Date:** 2026-12-17 (UTC)
**Base Commit:** `cdd8f1e` (on `main`)
**Auditors:** Hydrogen (Antigravity + Supabase MCP) & Astra (`gpt-6.3-astra`)

### 1. Findings & Consensus Classification
| ID | Finding | Severity | Status | Evidence |
| --- | --- | --- | --- | --- |
| B-01 | `resume-mining.ts` overwrote newly committed maintenance `cursors` (`doneJob`, `skipDone`, `partialSaved`) with the pre-maintenance `state.cursors` snapshot when falling through to mining, and used `.is("token", null)` which silently failed on expired stale tokens | **P1** | Fixed & Tested | `src/lib/mining-worker-maintenance.server.ts` (`workerTurn`), `src/routes/api/public/cron/resume-mining.ts`, `src/lib/mining-domain-b.test.ts` |
| B-02 | Missing `mining_worker_state` row could permanently prevent maintenance from claiming/seeding (`0041` `ON CONFLICT DO NOTHING` was skipped when `maintenanceTurn` returned `false`) | **P1** | Fixed & Tested | `workerTurn` always claims via `claim_mining_worker` RPC (`src/lib/mining-worker-maintenance.server.ts`) |
| B-03 | Upload finalization (`source_kind === "upload"`) lacked `mind_id` selection on `project_content` and skipped vault reuse (`if (videoId)`), causing duplicate `mind_vaults` rows if native + maintenance finalized concurrently | **P1** | Fixed & Tested | `src/lib/finalize-job.server.ts` (`uploadVaultId`, upload reuse branch), `src/lib/mining-domain-b.test.ts` |
| B-04 | `finalizeMiningJob` mutated `mind_vaults`/`mind_versions`/`project_content` before checking `.eq("status", "done")` and lacked `vault_id IS NULL` / `updated_at` CAS; `native-mine.ts` also performed unguarded job-ID-only updates | **P1** | Fixed & Tested | `src/lib/finalize-job.server.ts` (`eligible`/`stamp` CAS + caller updates in `auto-repair.server.ts`, `retime.functions.ts`), `src/routes/api/native-mine.ts` |
| B-05 | Stale partial finalization could overwrite a completed (`"mined"`) vault or job already transitioned to `"done"` | **P1** | Fixed & Tested | `src/lib/finalize-job.server.ts` (`payload->>status != 'mined'` guard + `current()` job eligibility check) |
| B-06 | `allKeysResting` / global `backoff_until` aborted `resume-mining` before flushing already-completed (`status = 'done'`, `vault_id IS NULL`) Minds | **P1** | Fixed & Tested | `src/routes/api/public/cron/resume-mining.ts` + `workerTurn(..., blocked)` separates AI backoff from deterministic Mind saving |
| B-07 | Infinite retry budget reset: `runNextChunk` did not increment `attempts`, `listMiningJobs` reset `error` -> `queued, attempts: 0` on read polling, and `resume-mining.ts` recovered `abandoned` jobs indefinitely via error-regex match | **P1** | Fixed & Tested | `src/lib/mining-jobs.ts` (`miningFailure`), `src/lib/mining-jobs.functions.ts`, `src/routes/api/public/cron/resume-mining.ts` |
| B-08 | Unresolvable partial job (`finalize` returning `null`) never called `rememberPartial` and returned `handled: true`, monopolizing maintenance indefinitely | **P1** | Fixed & Tested | `src/lib/mining-worker-maintenance.server.ts` (`savePendingMiningMind` always calls `rememberPartial` on partial turn) |
| B-09 / B-10 | `runNextChunk` accepted dead `respectLease` param, lacked terminal/abandoned status gate, and mutated legacy `chunks` before lease claim | **P2** | Fixed & Tested | `src/lib/mining-jobs.ts` (`claimBlock`), `src/lib/mining-jobs.functions.ts` |
| B-11 | `/api/native-mine` did not enforce terminal statuses (`abandoned`, `done`, `stopped`, `paused_user`) or `retry_after` before claiming | **P2** | Fixed & Tested | `src/lib/mining-jobs.ts` (`claimBlock`), `src/routes/api/native-mine.ts` |
| B-12 | `runOutlineBackfill` ignored DB read error on `project_outlines` and preserved stale `outlineError` after subsequent video succeeded | **P2** | Fixed & Tested | `src/lib/mining-worker-maintenance.server.ts` |
| B-13 | Browser (`shouldSaveMind` at part 1, 6, 12...) vs maintenance (`PARTIAL_SAVE_EVERY = 6`) schedule divergence | **REJECTED** | Deferred | Intentional tested milestone contract (`mining-save-milestones.test.ts` + `mining-worker-maintenance.test.ts`) |

### 2. Hydrogen vs Astra Debate Notes
- **Root Cause of Live `10719da7-...` Starvation (B-01):** Hydrogen initially suspected `doneJob = "b4205303..."` (with `project_id: null, persona_id: null`) trapped the finished-job cursor by itself. Astra proved `savePendingMiningMind` already skips null-project/persona rows (`doneJob`), and traced the actual starvation to `resume-mining.ts` falling through to mining and writing the pre-maintenance `state.cursors` snapshot — restoring `doneJob: "b4205303..."` over `skipDone: "1"` every cycle so UUIDs sorting before `"b42..."` (like `"10719da7..."`) were never visited.
- **Preserved Tested Contracts:** Hydrogen & Astra rejected `B-13` and preserved `outline backfill keeps its place when free keys are exhausted` (`mining-worker-maintenance.test.ts`) and `miningGateReason` (`mining-control.test.ts`). Also updated repair callers (`auto-repair.server.ts`, `retime.functions.ts`) to pass `{ rebuild: true }` and `updated_at` CAS instead of stripping `vault_id: null`.

### 3. Experiments Run
- **Live DB (`mkkrcfiyckjgxqfuexqu`) pre-audit SQL:** Inspected `mining_worker_state`, `mining_control`, `mining_jobs` counts (`done: 500, queued: 224, abandoned: 14, error: 5, stopped: 2, running: 1`), and found `done_no_vault = 3` including `10719da7-2dc3-456c-845b-16b2dea91908` (`< "b42..."` while `cursors.doneJob` was stuck at `"b4205303..."`), plus `outlineError` persisted in `mining_worker_state.cursors`.

### 4. Fixes Applied & Proof Tests
- Created deterministic helpers `workerTurn` (`src/lib/mining-worker-maintenance.server.ts`), `claimBlock` + `miningFailure` (`src/lib/mining-jobs.ts`), and `uploadVaultId` (`src/lib/finalize-job.server.ts`).
- Updated `src/routes/api/public/cron/resume-mining.ts`, `src/routes/api/native-mine.ts`, `src/lib/mining-jobs.functions.ts`, `src/lib/finalize-job.server.ts`, `src/lib/mining-worker-maintenance.server.ts`, `src/lib/auto-repair.server.ts`, and `src/lib/retime.functions.ts`.
- Added 10 unit proof tests in `src/lib/mining-domain-b.test.ts` covering B-01..B-12.

### 5. Verification Results (Post-Final-Edit)
- `bunx tsc --noEmit`: **Passed** (`exit code 0`)
- `bun test src/`: **501 pass, 6 skip, 0 fail** (Ran 507 tests across 107 files)
- `bun run build`: **Passed** (`exit code 0`, `✓ built in 1.49s`)

### 6. Deferred Items
- Multi-statement finalization (`mind_vaults` + `mind_versions` + `project_content` + `mining_jobs`) now uses `updated_at` / `status` / `vault_id` CAS guards; wrapping all four writes in one DB transaction/RPC can be added in a future schema optimization if concurrent write contention grows.

---

## Domain C: Autonomous Agent Runtime, Connectors, Approvals, SSRF & External APIs
**Date:** 2026-12-17 (UTC)
**Base Commit:** `2567f14` (on `main`)
**Auditors:** Hydrogen (Antigravity + Supabase MCP) & Astra (`gpt-6.3-astra`)

### 1. Findings & Consensus Classification
| ID | Finding | Severity | Status | Evidence |
| --- | --- | --- | --- | --- |
| C-01 | `listConnectorsForExecution(userId, [])` ignored empty array and attached all enabled user connectors (`agent-runner.tsx` sends `connectorIds: selectedIds`); changing `endpointUrl` also kept stale `last_status` | **P1** | Fixed & Tested | `src/lib/connectors-db.server.ts`, `src/lib/domain-c.test.ts` |
| C-02 | Non-executing planner turns (`!decision.action`, `!matched`) incremented `stepIndex` in memory without persisting `currentStep` via `updateRunWithLease`, and `claimApprovalTransition` omitted `current_step` in the atomic SQL predicate | **P2** | Fixed & Tested | `src/lib/evermind-agent.server.ts`, `src/lib/agent-runs-db.server.ts`, `src/lib/evermind-agent.test.ts`, `src/lib/domain-c.test.ts` |
| C-03 | Initialization (`listConnectorsForExecution`, `hydrateMcpToolsIfEmpty`, `resolveOp`, `appendAgentStep("approval_decision")`) ran outside `try/catch` in `runClaimedLoop` & `approveAgentAction`, leaving failed runs stuck in `"running"` with active leases | **P1** | Fixed & Tested | `src/lib/evermind-agent.server.ts`, `src/lib/evermind-agent.test.ts` |
| C-04 | `POST /api/agent-run` piped all non-AI errors through `aiErrorResponse`, misclassifying 404/409/400 application errors as HTTP 500 `provider` | **P2** | Fixed & Tested | `src/lib/agent-run-error.ts`, `src/routes/api/agent-run.ts`, `src/lib/domain-c.test.ts` |
| C-05 | Ordinary `LOOP_TIME_BUDGET_MS` timeout loses progress | **REJECTED** | Verified Benign | `src/lib/evermind-agent.server.ts:266-272` already saves `currentStep` and releases lease |
| C-06 | `web_allowlist` (`web.read_page`) checked `baseHost` only on initial URL so 3xx redirects escaped to arbitrary hosts; `webhook.post` and MCP JSON-RPC `POST` followed 3xx redirects | **P1** | Fixed & Tested | `src/lib/connectors/registry.ts` (`allowRedirect`, `isAllowedRedirectUrl`), `webhook.ts`, `mcp-client.ts`, `src/lib/domain-c.test.ts` |
| C-07 | `isSafeEndpoint` did not strip trailing dots (`localhost.`, `api.openai.com.`) or decode expanded/compatible IPv6 forms (`0:0:0:0:0:0:0:1`, `::127.0.0.1`, `64:ff9b::`); `callMcpConnectorTool` did not verify non-empty `allowedTools` | **P1** | Fixed & Tested | `src/lib/safe-endpoint.ts`, `src/lib/connectors/mcp-client.ts`, `src/lib/domain-c.test.ts` |

### 2. Hydrogen vs Astra Debate Notes
- **Scope Coordination:** Astra verified runtime state persistence, connector selection semantics (`C-01`), initialization error recovery (`C-03`), API status code mapping (`C-04`), and rejected the unconditional timeout loss claim (`C-05`). Hydrogen verified redirect pinning, IPv6/dot URL normalization, `allowedTools` enforcement, and live Supabase RLS/RPC state on `mkkrcfiyckjgxqfuexqu`, and Astra implemented all agreed fixes + 12 proof tests cleanly.
- **Schema Check:** Astra caught that migration `0079_connectors_and_agent_runs.sql` enforces `last_status NOT NULL`, so `updateUserConnector` resets changed endpoints to `last_status: "untested"` with null `last_error`/`last_tested_at`.

### 3. Experiments Run
- **Live DB (`mkkrcfiyckjgxqfuexqu`):** Verified `claim_agent_run_lease` RPC definition and RLS policies (`user_connectors`, `agent_runs`, `agent_run_steps` all restrict to `auth.uid() = user_id AND NOT is_banned(auth.uid())`).

### 4. Fixes Applied & Proof Tests
- Created `src/lib/agent-run-error.ts` and `src/lib/domain-c.test.ts`.
- Updated `src/lib/connectors-db.server.ts`, `src/lib/agent-runs-db.server.ts`, `src/lib/evermind-agent.server.ts`, `src/routes/api/agent-run.ts`, `src/lib/safe-endpoint.ts`, `src/lib/connectors/registry.ts`, `src/lib/connectors/webhook.ts`, `src/lib/connectors/mcp-client.ts`, and `src/lib/evermind-agent.test.ts`.

### 5. Verification Results (Post-Final-Edit)
- `bunx tsc --noEmit`: **Passed** (`exit code 0`)
- `bun test src/`: **513 pass, 6 skip, 0 fail** (Ran 519 tests across 108 files)
- `bun run build`: **Passed** (`exit code 0`, `✓ built in 1.53s`)

### 6. Deferred Items
- Pre-connect DNS resolution pinning against DNS rebinding for user-supplied public hostnames (runtime DNS checks require careful mock/edge-runtime abstraction compatible with Cloudflare Workers / Nitro).

---

## Domain D: Core Product Logic (Vault, Minds/Personas, Chat, Talk-to-Mind, Feed/Stories, Billing/Wallets)
**Date:** 2026-12-17 (UTC)
**Base Commit:** `3317b56a` (on `main`)
**Auditors:** Hydrogen (Antigravity) & Astra (`gpt-6.3-astra`)

### 1. Findings & Consensus Classification
| ID | Finding | Severity | Status | Evidence |
| --- | --- | --- | --- | --- |
| D-01 | `persona:<uuid>` Minds failed with HTTP `400 Unknown mind` on `/api/mind-voice` and skipped cloned voices/faces in `getLiveClone` / `/api/mind-face` | **P1** | Fixed & Tested | `src/lib/mind-id.ts` (`isPersonaMindId`), `src/lib/persona-clone.server.ts` (`resolveLiveClone`), `src/routes/api/mind-voice.ts`, `src/routes/api/mind-face.ts`, `src/lib/domain-d.test.ts` |
| D-02 | `viewer-brain.functions.ts` had check-then-insert `23505` races (`loadViewerBrain`, `mergeSession`, `saveFeedInterests`), unguarded read-modify-write lost updates, invalid-UUID project lookups for `persona:`/catalog IDs, and unvalidated `eraseSince` timestamps | **P1/P2** | Fixed & Tested | `src/lib/viewer-brain.functions.ts` (`resolveMindAssociation`, `getOrCreateViewerBrain`, `updateBrainWithRetry`, `eraseSince`), `src/lib/domain-d.test.ts` |
| D-03 | `projects.ts` (`moveIntoProject`, `mergeProjects`, `fileProjectInto`) duplicated `sequence_index`, omitted target validation in `fileProjectInto`, omitted matching `mind_vaults` (`payload.video.videoId` / `source.url`) / `mining_jobs` relocation on partial moves, and left stale `topics:<source>` / `core_brain:<source>` vaults | **P1/P2** | Fixed & Tested | `src/lib/projects.ts` (`moveProjectRows`), `src/lib/domain-d.test.ts` |
| D-04 | `POST /api/mind-chat` returned early for `body.stream === true` before calling `saveRoomMindReply`, dropping room persistence when streaming + `roomId` were combined | **P2** | Fixed & Tested | `src/routes/api/mind-chat.ts`, `src/lib/domain-d.test.ts` |
| D-05 | `baseEvidence` in `p2p-crypto.server.ts` called unguarded `BigInt(log.data)` / `BigInt(log.blockNumber)` / `BigInt(block.timestamp)`, allowing a single malformed log to crash receipt scanning | **P2** | Fixed & Tested | `src/lib/p2p-crypto.server.ts` (`parseHexBigInt`, `baseEvidence`), `src/lib/domain-d.test.ts` |
| D-06 | `community.ts` (`uploadUserMedia`, `createPost`, `createStory`) lacked MIME/SVG/50 MB validation and left orphaned storage objects when DB inserts failed | **P2** | Fixed & Tested | `src/lib/community.ts` (`validateUserMediaFile`, `insertWithMedia`), `src/lib/domain-d.test.ts` |
| D-07 | Legacy `publishPlanToProjects` in `subscription.ts` suspected of bypassing `chat_access = 'subscribers'` | **REJECTED** | Verified Benign / Dead Code | `publishPlanToProjects` / `savePlan` have zero external callers; `SubscriptionPanel` uses `CreatorCryptoPricing` (`saveCryptoPrice`) which sets `chat_access` |

### 2. Hydrogen vs Astra Debate Notes
- **Viewer Brain & Project Relocation:** Hydrogen identified the `23505` init race, invalid UUID project queries, and partial relocation drift; Astra independently identified lost-update concurrency across `mergeSession`/`editFact`/`editMoment`/`editThread` (`A-01`), `sequence_index` collisions (`A-03`), and community storage orphan leaks (`A-04`).
- **Diff Review Catch (`projects.ts`):** During post-edit verification, Hydrogen caught that `mind_vaults` stores video identifiers at `payload->video->>videoId` / `payload->video->>url` / `payload->source->>url` (not top-level `payload->>youtube_id`) and historical `topics:<source>` rows may have `project_id IS NULL`; fixed in `moveProjectRows` and verified in `domain-d.test.ts`.
- **Rejected Claim:** Hydrogen + Astra verified `publishPlanToProjects` is unused legacy code and `matchesPayment` intentional exact-window boundaries (`p2p-crypto.test.ts`) were preserved.

### 3. Experiments Run
- Simulated concurrent `viewer_brains` initialization races & CAS retries (`updateBrainWithRetry`), full/partial `moveProjectRows` sequencing and cleanup, malformed Base ERC-20 receipt logs (`parseHexBigInt` + `baseEvidence`), and community upload rollback (`insertWithMedia`) in `src/lib/domain-d.test.ts`.

### 4. Fixes Applied & Proof Tests
- Updated `src/lib/mind-id.ts`, `src/lib/persona-clone.server.ts`, `src/routes/api/mind-voice.ts`, `src/routes/api/mind-face.ts`, `src/lib/viewer-brain.functions.ts`, `src/lib/projects.ts`, `src/routes/api/mind-chat.ts`, `src/lib/p2p-crypto.server.ts`, and `src/lib/community.ts`.
- Added 9 proof tests in `src/lib/domain-d.test.ts`.

### 5. Verification Results (Post-Final-Edit)
- `bun x --bun tsc --noEmit`: **Passed** (`exit code 0`)
- `bun test src/`: **522 pass, 6 skip, 0 fail** (Ran 528 tests across 109 files; 6 `.database.test.ts` skipped without live DB credentials)
- `bun run build`: **Passed** (`exit code 0`, `✓ built in 2.01s`)

### 6. Deferred Items
- Wrapping whole-project `mergeProjects` / `fileProjectInto` in a single multi-table SQL transaction RPC (requires a dedicated schema migration + type regen + Supabase apply).
- Clarifying whether `eraseSince` should retain or delete moments at/after the cutoff (currently validates timestamp and preserves existing `m.date >= since` retention).

---

## Domain E: Frontend UX, Routing, Error/Empty States, EN/MN/KO i18n, Performance & Live Dev-Server Smoke Experiments
**Date:** 2026-12-17 (UTC)
**Base Commit:** `6cbb8084` (on `main`)
**Auditors:** Hydrogen (Antigravity) & Astra (`gpt-6.3-astra`)

### 1. Findings & Consensus Classification
| ID | Finding | Severity | Status | Evidence |
| --- | --- | --- | --- | --- |
| E-01 | `dynamic-translate.ts` lacked an account-switch generation guard (late in-flight responses from account A repopulated cache/storage after `clearTranslationCache()`) and used plain `{}` caches (exposing `"constructor"`, `"toString"`, `"__proto__"`); `i18n.ts` crashed on restricted `localStorage` (`SecurityError`) during `hydrate()` / `setGlobalLang()` | **P1/P2** | Fixed & Tested | `src/lib/dynamic-translate.ts` (`generation`, `Object.create(null)`, `Object.hasOwn`), `src/lib/i18n.ts`, `src/lib/domain-e.test.ts` |
| E-02 | `community.tsx` & `community.ts` (`deletePost`) swallowed delete failures before toasting `"Post deleted"`, failed to check deleted row count, used wrong delete button `aria-label`, and hid `listPosts()` failures behind empty state | **P1** | Fixed & Tested | `src/lib/community.ts` (`deletePost` `.select("id")`), `src/routes/community.tsx` (loading/error/retry/empty states), `src/lib/domain-e.test.ts` |
| E-03 | `chats.index.tsx` ignored Supabase `.delete()` errors in `removeSelected` (clearing selection on failure) and leaked `URL.createObjectURL` in `exportThread` | **P1/P2** | Fixed & Tested | `src/routes/chats.index.tsx`, `src/lib/domain-e.test.ts` |
| E-04 | `search.tsx` & `search-discovery.ts` failed to sync `q` when `?q=` changed after mount, ignored `AbortSignal` & DB errors in empty-query discovery, and scanned up to 500 unrelated `project_outlines` on every discovery page | **P1/P2** | Fixed & Tested | `src/lib/search-discovery.ts` (`loadDiscoveryIndex`), `src/routes/search.tsx`, `src/lib/domain-e.test.ts` |
| E-05 | `BottomNav` (via `__root.tsx`) defaulted to `"en"` without calling `useLang()`, keeping nav labels, `MiningStatusPill`, and `NotificationCenter` in English when MN/KO was active; `__root.tsx` (`NotFoundComponent`, `ErrorComponent`), `vaults.tsx`, and `auth.tsx` lacked EN/MN/KO dictionaries | **P2** | Fixed & Tested | `src/components/bottom-nav.tsx`, `src/routes/__root.tsx`, `src/routes/vaults.tsx`, `src/routes/auth.tsx`, `src/lib/domain-e.test.ts` |
| E-06 | `chat-heads.tsx` read ownerless `localStorage` (`evermind.chatHeads`) without account scoping or clearing on sign-out | **P2** | Fixed & Tested | `src/components/chat-heads.tsx` (`chatHeadsKey`, `readChatHeads`, `parseChatHeads`), `src/lib/domain-e.test.ts` |

### 2. Hydrogen vs Astra Debate Notes
- **Account-Isolation Refinement:** Hydrogen flagged legacy unscoped `evermind.chatHeads` (`H-04`); Astra verified `rememberChatHead` had no active callers while independently proving a real active cross-account async leak in `dynamic-translate.ts` (`A-E01`) plus prototype-key collisions (`A-E02`), restricted-storage hydration failures (`A-E03`), and over-broad `project_outlines` discovery fetches (`A-E04`).
- **Delegation Split:** Hydrogen implemented all pure UI/routing/EN-MN-KO localization fixes (`__root.tsx`, `bottom-nav.tsx`, `vaults.tsx`, `chat-heads.tsx`, `community.tsx`, `chats.index.tsx`, `auth.tsx`, `search.tsx` query sync); Astra implemented `dynamic-translate.ts`, `i18n.ts`, `community.ts` `deletePost`, `search-discovery.ts`, and the 8 proof tests in `src/lib/domain-e.test.ts`.

### 3. Experiments Run
- **Pre-fix & Post-fix Live Vite Dev-Server Smoke Tests (`bun run dev` on `127.0.0.1`):**
  - Probed routes over HTTP: `/api/public/ping` (`204`), `/vaults` (`200`), `/community` (`200`), `/chats` (`200`), `/creator` (`200`), `/mining` (`200`), `/settings` (`200`), `/keys` (`200`), `/auth` (`200`), `/sitemap.xml` (`200`), `/explore` (`307 -> /`), `/search` (`307 -> /search?q= -> 200`), `/profile` (`307 -> /profile?tab=personas -> 200`), `/u/...` & `/persona/...` (`307 -> 404` on nonexistent IDs), `/nonexistent-route-404` (`404`), with zero SSR crashes.
- **Prototype-Key & Generation Tests:** Verified `"constructor"`, `"toString"`, `"__proto__"` miss before caching and round-trip cleanly afterward; verified stale deferred translation promises cannot pollute cache after `clearTranslationCache()`.

### 4. Fixes Applied & Proof Tests
- Created `src/lib/search-discovery.ts` and `src/lib/domain-e.test.ts` (8 proof tests).
- Updated `src/lib/dynamic-translate.ts`, `src/lib/i18n.ts`, `src/lib/community.ts`, `src/components/bottom-nav.tsx`, `src/components/chat-heads.tsx`, `src/routes/__root.tsx`, `src/routes/vaults.tsx`, `src/routes/community.tsx`, `src/routes/chats.index.tsx`, `src/routes/search.tsx`, and `src/routes/auth.tsx`.

### 5. Verification Results (Post-Final-Edit)
- `bun x --bun tsc --noEmit`: **Passed** (`exit code 0`)
- `bun test src/`: **530 pass, 6 skip, 0 fail** (Ran 536 tests across 110 files; 6 `.database.test.ts` skipped without live DB credentials)
- `bun run build`: **Passed** (`exit code 0`, `✓ built in 2.40s`)

### 6. Deferred Items
- Broad cosmetic EN/MN/KO sweeps across secondary modals/tooltips not in core navigation/auth/vaults flows.
- Interactive headless-browser mobile viewport click-through on `ever-mind.dev` after deployment.
