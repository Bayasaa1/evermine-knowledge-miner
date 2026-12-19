## 2026-12-19 · Lovable publish output mismatch — fixed

The default `cloudflare-pages` Nitro preset produced a Pages Worker, which Lovable rejected as having no SSR entry or root index.html. Restored default `cloudflare-module` with explicit `dist/server` and `dist/client` output, retaining independent hosting presets. The first retry revealed Lovable also requires the root `dist/` directory; fixed and verified. Verified default server entry, Pages Worker entry, Vercel output, and 663 passing tests. Lovable accepted the publish retry; completion remains unconfirmed.

# Bug Log & Known Constraints

## 2026-12-19 · Publish found no `dist/` (preset name spelling)

Never key the Lovable output directory on one exact preset string: `cloudflare_module` and `cloudflare-module` are the same Nitro preset, and the mismatch silently wrote `.output/`. Only Pages and Vercel opt out of `dist/server` + `dist/client`. Keep independent-host public values in `hosting/independent.env`, never in a root `.env.production`, because Vite loads that file into Lovable builds too.

## 2026-12-18 · Public feed schema and authentication diagnostics

Applying only `supabase/migrations` leaves category, sequence_index, thumbnail_url and plan_tiers absent from the Home projection. Local PostgreSQL reproduced SQLSTATE 42703. Use the smaller published-only projection only for missing optional columns. Never bypass RLS to make the feed work. Drizzle 0062 supplies the optional handles RPC. Drizzle 0081 leaves that grant and the anon table policies intact. Revoking direct execution of handle_new_user does not disable its existing SECURITY DEFINER trigger. Verify both migration histories and data separately during a Supabase project move.

Supabase JS 2.119.2 can supply an opaque key as a bearer outside Edge Functions. The shared transport keeps API keys in apikey and user JWTs in Authorization. Nitro Pages puts bindings on the original request's runtime.cloudflare.env before the app clones it. Use the request-scoped accessor for server clients. The client must read Auth.initialize() for redirect failures. The SDK reports synthetic status 500 for redirect errors, so show the provider code and description there.

## 2026-12-18 · Home could wait indefinitely for a public feed

At `06d9f41e` a stalled PostgREST read or account handle lookup kept the initial query pending. Network failures also triggered retries in both Supabase and React Query. Successful reads without playable rows left a blank canvas. The browser reads published `project_content` directly. The initial feed is independent of the auth loading flag and Pages API bindings.

Bound both orders in parallel to six seconds, allow partial results and limit optional handles to 1.2 seconds. The deadline also settles SDK calls that have yet to start fetching. Keep an empty result distinct from a failed read and keep search available from SSR. Test with stalled requests, an empty array, a missing RPC and a failed read followed by a successful retry. Production connectivity, schema and RLS still require live evidence.

## 2026-12-18 · Missing Supabase URL in Pages browser build

Pages runtime secrets alone left Vite without public client settings. Use the two public values in the tracked root `.env.production`. Static property access prevents Vite from bundling unrelated local project metadata. Confirm the intended URL and publishable key in `dist/assets` on rotation. Keep service credentials in runtime secrets only.

## 2026-12-18 · Pages Worker size and HTTP 500

The prior Pages output exceeded the 3 MiB Free limit with editor grammars and document readers in SSR. Keep those imports browser-only. With Nitro 3.0.260603-beta minifying the Worker renamed `createRequire` before the Cloudflare compatibility plugin could guard `import.meta.url`. Wrangler then returned 500 on every dynamic route. Leave Nitro minification off and keep the CI runtime check. Current Worker modules total about 1.76 MiB individually gzipped. Production CPU and subrequest budgets still need staging measurements.

## 2026-12-18 · Cloud shell setup

The published Cloud checkout had Bun 1.4.5 outside the default `PATH` and lacked `node_modules/xlsx`. Use the [Cloud Lead startup steps](../roles/lead.md) in a fresh shell. The frozen install restored SheetJS 0.20.3 from the pinned CDN without changing the lockfile. An XLSX write/read check passed.

## 2026-12-17 · Public page failure distinction

Missing entities now return route-level 404s. A deliberately failed public page backend request (/u/servererror against a local stub) returned HTTP 500 with React recovery errors at both sizes. Network-blocked SSR can reproduce the failure. Preserve the distinction between lookup failure and confirmed absence. Keys reset clock now waits for mount to avoid a hydration mismatch at minute rollover.

## Resolved in Domain E Audit (2026-12-17)

1. **Stale in-flight translation responses leaked across account switches & prototype keys collided in `dynamic-translate.ts` (`i18n.ts` storage crash)**
   - _Cause:_ `flush()` awaited `translateTexts()` without a generation counter, allowing Account A's late response to repopulate cache/localStorage after `clearTranslationCache()`; `Cache` used `{}` (returning inherited `constructor`/`toString`/`__proto__`); `i18n.ts` lacked `try/catch` around `localStorage.getItem` and skipped `<html lang/dir>` updates when `setItem` threw.
   - _Fix:_ Added `generation` checks in `flushTranslations`, `Object.create(null)` + `Object.hasOwn` lookup in `dynamic-translate.ts`, and storage-safe `hydrate()`/`setGlobalLang()` in `i18n.ts`.
2. **Community & Chat silent mutation failures, search discovery over-fetching, and EN-only core chrome (`community.tsx`, `chats.index.tsx`, `search-discovery.ts`, `__root.tsx`, `bottom-nav.tsx`, `vaults.tsx`, `auth.tsx`, `chat-heads.tsx`)**
   - _Cause:_ `community.tsx` swallowed `deletePost`/`listPosts` errors; `chats.index.tsx` ignored `.delete()` errors and leaked Blob URLs; `search.tsx` didn't sync `?q=`, ignored `AbortSignal`/errors, and scanned 500 unrelated `project_outlines`; `<BottomNav />` wasn't reading `useLang()`; `__root.tsx` fallbacks, `vaults.tsx`, and `auth.tsx` lacked EN/MN/KO copy; `chat-heads.tsx` used unscoped `localStorage`.
   - _Fix:_ Added row-checked `deletePost`, separate loading/error/empty states, per-item `removeSelected` error tracking + `URL.revokeObjectURL`, `loadDiscoveryIndex` (page-scoped outlines + `AbortSignal` + error propagation), `?q=` sync, `useLang()` in `BottomNav` + EN/MN/KO dicts, and `userId`-scoped `chatHeadsKey`.

## Resolved in Domain D Audit (2026-12-17)

1. **Persona Minds (`persona:<uuid>`) failed `/api/mind-voice` and skipped cloned voices/faces**
   - _Cause:_ `/api/mind-voice` only checked `findMind` + `getPublicProjectMind` (which rejects non-`project:` IDs), and `getLiveClone` / `/api/mind-face` also rejected `persona:<uuid>`.
   - _Fix:_ Added `isPersonaMindId` (`mind-id.ts`), extended `resolveLiveClone` (`persona-clone.server.ts`) and `/api/mind-face` to support published owned personas, and wired `getPersonaMind` into `/api/mind-voice`.
2. **Viewer Brain concurrent init `23505` races, lost updates, and invalid UUID queries (`viewer-brain.functions.ts`)**
   - _Cause:_ `loadViewerBrain`/`mergeSession`/`saveFeedInterests` used check-then-insert without `23505` conflict recovery, updates overwrote concurrent sessions/edits without CAS, `projects` lookup ran on `persona:`/catalog IDs, and `eraseSince` lacked timestamp validation.
   - _Fix:_ Added `resolveMindAssociation`, `getOrCreateViewerBrain`, `updateBrainWithRetry` (optimistic CAS on `updated_at`, up to 3 attempts), and `Date.parse` validation in `eraseSince`.
3. **Project content/merge relocation collisions, stale derived rows, and community orphan uploads (`projects.ts`, `community.ts`, `mind-chat.ts`, `p2p-crypto.server.ts`)**
   - _Cause:_ `moveIntoProject`/`mergeProjects`/`fileProjectInto` preserved colliding `sequence_index` values and skipped target checks/vault-job sync/`topics:` cleanup; `mind-chat.ts` returned SSE before `saveRoomMindReply`; `baseEvidence` called unguarded `BigInt`; `community.ts` skipped MIME/size validation and storage rollback on insert errors.
   - _Fix:_ Added `moveProjectRows`, moved `saveRoomMindReply` before `body.stream` return, added `parseHexBigInt` in `baseEvidence`, and added `validateUserMediaFile` + `insertWithMedia` cleanup in `community.ts`.

## Resolved in Domain C Audit (2026-12-17)

1. **`listConnectorsForExecution(userId, [])` leaked all enabled connectors when user selected none**
   - _Cause:_ Empty `connectorIds` array fell through the `connectorIds.length > 0` branch and omitted the `.in("id", ...)` filter.
   - _Fix:_ Empty `connectorIds` (`Array.isArray(connectorIds) && connectorIds.length === 0`) now returns `[]` immediately; URL edits also reset `last_status` to `"untested"`.
2. **Initialization rejections & non-executing turns corrupted `agent_runs` state**
   - _Cause:_ `listConnectorsForExecution` / `hydrateMcpToolsIfEmpty` / `appendAgentStep("approval_decision")` ran outside `try/catch`, `!decision.action`/`!matched` only updated in-memory `stepIndex`, and `/api/agent-run` sent app errors through `aiErrorResponse`.
   - _Fix:_ Moved init inside `try`, persisted `currentStep` consistently, added `current_step` predicate to `claimApprovalTransition`, and added `AgentRunError` (`400`/`404`/`409`).
3. **SSRF/Redirect gaps in `safe-endpoint.ts`, `webhook.ts`, and `mcp-client.ts`**
   - _Cause:_ Expanded/IPv4-compatible IPv6 & trailing dots bypassed `isSafeEndpoint`, `web_allowlist` allowed cross-host redirects, `POST` calls followed 3xx redirects, and MCP didn't enforce `allowedTools`.
   - _Fix:_ Added 8-hextet IPv6 normalization + trailing-dot stripping, `allowRedirect: false` on mutating POSTs, `isAllowedRedirectUrl` host pinning for `web.read_page`, and `allowedTools` membership guard in `callMcpConnectorTool`.

## Resolved in Domain B Audit (2026-12-17)

1. **Maintenance cursor rollback & stuck `doneJob` starvation (`resume-mining.ts`)**
   - _Cause:_ Falling through from maintenance to mining overwrote newly committed `cursors` with the pre-maintenance `state.cursors` snapshot, and updated via `.is("token", null)` instead of claiming through `claim_mining_worker`.
   - _Fix:_ Extracted `workerTurn` in `src/lib/mining-worker-maintenance.server.ts` so every worker invocation acquires/releases the DB lease atomically via `claim_mining_worker` and preserves cursor updates.
2. **Duplicate upload vaults & unsafe finalization / partial-clobber races (`finalize-job.server.ts`, `native-mine.ts`)**
   - _Cause:_ `finalizeMiningJob` skipped vault reuse when `videoId` was empty (`source_kind === "upload"`), wrote vaults/versions before verifying `status = "done"` & `vault_id IS NULL`, and allowed late partial writes to overwrite `"mined"` vaults.
   - _Fix:_ Added deterministic `uploadVaultId`, upload `mind_id` lookup, `updated_at`/`status`/`vault_id` CAS guards across finalization and repair callers (`auto-repair.server.ts`, `retime.functions.ts`), and `payload->>status != 'mined'` protection for partial saves.
3. **Retry-budget infinite loops & global backoff blocking completed Mind saves**
   - _Cause:_ `listMiningJobs` reset `error` rows to `attempts: 0` on polling, `runNextChunk` never incremented `attempts`, `resume-mining.ts` endlessly revived `abandoned` jobs by error regex, and `allKeysResting` skipped `savePendingMiningMind`.
   - _Fix:_ Centralized `claimBlock`/`miningFailure` in `src/lib/mining-jobs.ts`, removed polling error resets, removed unbounded abandoned revival, and let `workerTurn` flush done Minds during AI backoff.

## Resolved in Domain A Audit (2026-12-16 / 2026-12-17)

1. **Restored Supabase project `mkkrcfiyckjgxqfuexqu` retained `anon`/`authenticated` `EXECUTE` grants on service-only RPCs**
   - _Cause:_ Database restore/export reset function default privileges, leaving `claim_mining_jobs_batch`, `claim_mining_worker`, and `get_published_mind_package` callable by `anon`/`authenticated` even though `0041`/`0057` had revoked them.
   - _Fix:_ Added idempotent `drizzle/migrations/0081_lock_down_service_only_and_anon_rpc_execute.sql` and applied it via `supabase_mcp` to `mkkrcfiyckjgxqfuexqu`.
2. **`crypto-payouts.ts` bypassed `cron-auth.ts` `scope === "mining"` isolation**
   - _Cause:_ Legacy `isAuthorizedCaller(..., MINING_CRON_SECRET)` fallback remained after `W2.4`.
   - _Fix:_ Removed the fallback in `src/routes/api/public/cron/crypto-payouts.ts` and added proof test in `cron-auth.test.ts`.
3. **`auth.tsx` redirect sanitization and direct OAuth onboarding skip**
   - _Cause:_ `sanitizeNext()` allowed `/\evil.com` / control chars, and `VITE_DIRECT_SUPABASE_AUTH=true` redirected straight to `next`, skipping `AuthPage` `InterestOnboardingModal`.
   - _Fix:_ Extracted `sanitizeNext` and `buildOAuthRedirectUrl` to `src/auth-mode.ts` with proof tests in `src/auth-mode.test.ts`.

## Windows MCP build — resolved 2026-12-16

MCP 3.6.0 rejected src/routes because Vite supplies a slash-separated root and Windows resolves native backslashes. Normalize a copy of the root for the Windows configResolved hook only. Vercel file tracing also needs parent directory readlink access. Sandbox ECONNREFUSED in search-visible.database.test.ts cleared with network access.

## Resolved in Sprint 1 (2026-12-16)

1. **`isSafeEndpoint("")` returns `true` for optional AI endpoints**
   - _Cause:_ `src/lib/safe-endpoint.ts` allows empty custom AI endpoint strings (`if (!raw) return true;`).
   - _Fix:_ `validateEndpointUrl()` in `src/lib/connectors-db.server.ts` and `registry.ts` explicitly require non-empty URLs before calling `isSafeEndpoint()`.
2. **`project_outlines` column mismatch in `evermind-internal.ts`**
   - _Cause:_ Initial draft queried `scope` and `chapters` as top-level columns on `project_outlines`.
   - _Fix:_ Updated `src/lib/connectors/evermind-internal.ts` to select `project_id, keywords, outline, updated_at` and read `outline.videos` safely.
3. **Gemini key regex length in `redactKeys` test**
   - _Cause:_ `KEY_SHAPES` in `src/lib/chat-commands.ts` matches `AIza[0-9A-Za-z_-]{35}` (39 chars total); a 40-char test fixture bypassed word-boundary matching.
   - _Fix:_ Corrected fixture in `src/lib/agent-runs-db.test.ts` to a 39-char Gemini key shape.
4. **`bun:test` type resolution under `tsc --noEmit`**
   - _Cause:_ Project `tsconfig.json` includes `@types/node` and `vite/client`, not `@types/bun`.
   - _Fix:_ Standardized Sprint 1 test files on `node:test` + `node:assert/strict`, matching existing repo tests.

## Open Environment / Platform Notes

- **Windows `vite build` path separator check in `@lovable.dev/mcp-js`:** Running `vite build` on Windows fails in `assertContains` (`routesDir "src/routes" must resolve under C:/..., got C:\...`). Linux/Lovable CI builds cleanly; on Windows, keep `src/routeTree.gen.ts` synchronized whenever adding routes under `src/routes/`.
- **Live DB integration tests:** 6 `*.database.test.ts` tests skip automatically when no live Supabase DB connection is configured in the test environment.
- **Pre-existing roadmap open items (see `roadmap.md`):**
  - Confirm `0079_connectors_and_agent_runs.sql` applies cleanly in Supabase / Lovable deployment and test `/api/connectors` + `/api/agent-run` end-to-end on `ever-mind.dev`.
  - Storage `public_buckets_blocked` for public avatars bucket and live funded 5-network crypto transfer verification remain open in `roadmap.md`.

## 2026-12-17 Resolved Gemini mining 404 loop

Stale defaults and video discovery bypass exhausted models. Added TTL discovery, key cooldown and owner guards, plus grouped monitor reasons. Regression coverage in video-mining-models.test.ts and mining-monitor.test.ts.
