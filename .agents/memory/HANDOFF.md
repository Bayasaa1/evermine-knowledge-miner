# Session Handoff (Zero-Context-Loss Status)

## 2026-12-19 · Restore Lovable Cloud project setting

Git history showed `supabase/config.toml` originally used Lovable Cloud project `koprmchwjjhgtyrqslaj` before `06d9f41e` replaced it with the independent-hosting project. Restored that single setting. `hosting/independent.env`, `vite.config.ts`, Wrangler, Vercel and workflow configuration remain untouched. Updated only the hosting test's stale assumption that the independent environment must share `supabase/config.toml`'s project ID; it now checks the independent project explicitly. Verified `bun test src/` (663 pass, 0 fail), `bun run build`, `dist/server/index.mjs`, Prettier, ESLint and `git diff --check`. Direct pull/push operations remain with Lovable's managed Git sync.

## 2026-12-19 · Lovable publish wrote `.output/` instead of `dist/`

Root cause reproduced locally: `vite.config.ts` set the `dist/` output only when the preset string was exactly `cloudflare-module`. Any other spelling supplied by the build environment (for example `NITRO_PRESET=cloudflare_module`) fell back to Nitro's default `.output/`, which fails Lovable's dist-check. The output is now `dist/server` + `dist/client` for every preset except Pages and Vercel, which keep their own layouts.

The tracked root `.env.production` held the independent Supabase project's public values and outranked `.env` in production builds, so it could point a Lovable build's browser client at another backend. Moved it to `hosting/independent.env`; `vite.config.ts` loads it only for the Pages and Vercel presets and never overrides values already in the environment.

Verified builds: default, `cloudflare_module`, default without `VITE_*` in the environment (all `dist/server/index.mjs`, Lovable backend ref in the client), `cloudflare-pages` (`dist/_worker.js/index.js`, independent ref) and `vercel` (`.vercel/output/config.json`, independent ref). `bun test src/` 663 pass. Not verified: the hosted publish itself. Note: `supabase/config.toml` names the independent project, not the Lovable Cloud one; left untouched.

## 2026-12-19 · Restore Lovable publish output

Publishing failed with DEPLOY_UNSERVABLE_BUNDLE: the default Nitro Pages preset emitted `_worker.js` instead of the server module Lovable expects. Changed only the default to `cloudflare-module`; explicit `NITRO_PRESET=cloudflare-pages` and `vercel` remain supported. Updated the hosting regression test. All 663 tests passed, automatic compilation passed, and all three production builds passed. Lovable also requires `dist/`, so the module preset explicitly emits `dist/server/index.mjs` and `dist/client/assets`; Pages emits `dist/_worker.js/index.js`; Vercel emits `.vercel/output/config.json`. No UI, application logic, database, credentials or provider settings changed. Lovable accepted the publish request for https://ever-mind.dev; deployment completion is not yet confirmed. No GitHub branch operations are available in this managed checkout.

## 2026-12-19 · Admin-only external connectors (security finding)

Deep-scan finding: any signed-in user could save an HTTPS endpoint and make the server call it via `POST /api/connectors action=test`. `user_connectors` held 0 rows, so the owner-selected rule was applied without affecting anyone: `canUseExternalConnectors` (active admin, not banned, fails closed) now gates create, update, the diagnostic read and agent execution reads, so rows inserted straight through RLS are never executed. Non-admins get 403 on create/update. Proof: `src/lib/connectors-admin-only.test.ts`. `bun test src/` 663 pass, 0 fail; preview build OK. No migration, no UI change.

## 2026-12-18 · Pages public reads and Sign in

Direct push requested on main after fetching `d5673405`. Fixed reads against the Supabase-only schema, restored the MCP issuer, centralized Supabase key handling, captured Nitro bindings before forwarding, and surfaced HTTP status, error code and sanitized messages on Home and Sign in. Signed-in visitors no longer wait indefinitely for optional interests. No migration, credential or policy changes.

Local QA used PGlite PostgreSQL with local Auth and Storage schema prerequisites, skipping the extension-only pg_cron/pg_net file. Inserted users as supabase_auth_admin and read published clips as anon before and after Drizzle. Chromium on Wrangler used a local HTTP adapter over those SQL queries. Verified cards in both cases, simulated 401/403 and password, signup, OTP and callback failures, and intercepted Google and Apple redirects from the Pages origin. The local health probe sent only the test service apikey. Home and Auth passed mobile and desktop geometry checks with external services stubbed.

TypeScript passed, Bun reported 655 pass and 6 database skips. Default, explicit Pages and Vercel builds passed. All new files passed lint and formatting. Legacy formatting and a regex escape remain in older files. The published network policy blocked the new Supabase project and Pages domain. Production schema, key validity, provider login and actual deployment remain unverified.

## 2026-12-18 · Signed-out Home on Pages

Owner requested a direct push to `main` from `06d9f41e`. Reproduced the spinner locally with stalled Supabase reads and a blank Home with no videos. Added abortable deadlines, disabled layered feed retries and kept playable rows when one order or the optional account handle lookup fails. Added EN/MN/KO loading, empty and failure views with search and retry. No changes to credentials, RLS or Pages bindings.

Verified TypeScript, Bun tests (653 passed, 6 live database skips), default build and explicit Pages build. Local Wrangler and Chromium used controlled PostgREST responses for video cards, stalls, missing handles, empty results, denied reads, offline requests and recovery. Mobile MN and KO search navigation passed. The 28 Android and desktop visual checks passed with external services stubbed. Without stubs the audit recorded 60 external network console errors and no layout violations or page exceptions. New files passed lint and formatting. Existing Prettier issues in three older files remain (410 diagnostics across the changed code, down from 419).

Wrangler was unauthenticated. Cloud network policy blocked the live Pages host, the new Supabase project and external fonts. GitHub CI for the base passed, but its Pages deployment, actual anonymous responses and live database policies could not be confirmed.

## 2026-12-18 · Production Supabase build

Direct push to `main` requested by the owner, based on `47b8dfc0`. Added the two public Vite values in `.env.production`, updated the Supabase ref and MCP issuer, documented Pages bindings and added a hosting regression test. Other local env files remain ignored. No Wrangler changes.

Verified the default build without a local .env, explicit Pages build with a stale local .env and Vercel build. Both Pages bundles contain the exact URL and publishable key with no stale ID in 507 client JS files or the Worker. Chromium against local Wrangler exercised Google and Apple redirects to the new project and MCP discovery. No live provider sign-in. TypeScript, ESLint and Prettier on modified code passed. Bun tests passed 647 with 6 live DB skips. Verify the deployment after the GitHub push.

## 2026-12-18 · Cloudflare Pages migration PR

`codex/cloudflare-pages-release` from `origin/main` at `5fbf7cd3`. See [cutover guide](CLOUDFLARE_MIGRATION.md). Replaced the build wrapper, auth bridge, preview storage and editor reporting. Kept generated MCP routes and the standalone npm SDK. Pages is the default, with browser-only rich chat rendering and attachment parsing. The public health route reports the validated build SHA. Added GitHub Releases on main pushes, mining cron and Worker smoke CI. Local Supabase values are now ignored.

Verified frozen install, `bunx tsc --noEmit`, `bun test src/` (646 passed, 6 database skips, 0 failed), default, explicit Pages and Vercel builds. Clean checkout without .env passed install, build, tests (644 passed, 8 skips) and the CI smoke script. Wrangler 4.176.0 compiled the Worker and served SSR, health (200 with a local DB stub, 503 without credentials), discovery and protected endpoints (401). Headless Chromium intercepted eight Supabase authorization requests across four simulated HTTPS origins. No provider login, live mining, deployment or DNS change. Workflow YAML, shell syntax and source ZIP checked locally. ESLint flagged 139 existing issues across seven older files (143 on base), including Prettier differences and one regex escape. New files passed formatting.

Next, review CI and merge through GitHub. Configure Pages, Supabase and trusted redirects, verify real sign-ins and CPU usage, then switch DNS and schedulers. Verify the first tagged release and ZIP against health.

## 2026-12-18 · ChatGPT Codex Cloud takes the lead

On `codex/cloud-lead-workflow` from `origin/main` at `347b0958`, updated `AGENTS.md`, role guides, playbooks, queue instructions, sprint context, `GEMINI.md` and README. ChatGPT Codex Cloud (`gpt-6.3-astra`) owns planning, backend, frontend UI, tests, this handoff and GitHub PRs to `main`. No local PC is required. Antigravity / Hydrogen is optional standby, manually invoked for a local PNG critique or fallback. Earlier worktree and direct-push instructions are historical.

The [Cloud setup note](BUG_LOG.md) covers Bun and SheetJS recovery. Baseline verification passed with `bunx tsc --noEmit`, `bun test src/` (647 passed, 6 live database tests skipped, 0 failed) and `bun run build`. EN/MN/KO parity tests passed. Both independent builds (`cloudflare-pages` and `vercel`) succeeded without deployment. ESLint ignored all 17 Markdown files. Prettier flagged existing formatting in six files with no new issues. Review the PR and GitHub CI before merging to the Lovable-connected branch.

## 2026-12-17 · Vault-to-Profile consolidation

Consolidated standalone Vault into `/profile` (`Minds`, `Personas`, `Saved` tabs with EN/MN/KO labels, `?tab=minds|personas|saved`, `?create=persona`, `Advanced` toggle on persona management). Removed Vault entries from `src/lib/app-nav.ts`, `account-menu.tsx`, `bottom-nav.tsx`, and `settings.tsx` (`Saved` now links to `/profile?tab=saved`), and converted `/vaults` into a `/profile` redirect preserving `?tab=saved` and `?create=persona`. Updated `notification-links.ts`, `APP_FLOW_MAP.md`, `scripts/visual-audit.mjs`, and regression tests. Verified `bunx tsc --noEmit` (0), `bun test src/` (647 pass, 6 skip, 0 fail across 122 files), `bun run build` (0), and `bun scripts/visual-audit.mjs` (0 violations across 28 route/viewport checks on Android `360x800` and Desktop `1440x900`). Kept generated CRLF files restored.

## 2026-12-17 · FULL_UX_REPORT batches 1–3

Implemented all three batches. The guest audit covered 11 routes at 360×800 and 1440×900 with zero violations. Chrome checks covered guest sign-in, mocked room copy denial, connector focus, idle mining, settings to Saved, persona layout, payout, Keys, Assistant and Creator. Missing public UUIDs and /u/test returned 404 on the connected dev server. A simulated backend outage still triggers recovery errors. See BUG_LOG. Real writes, OAuth, paid flows, AI and realtime sessions remain unverified. Run the two public search database tests with network access. Keep the generated routes out of commits. Formatting checks on legacy files remain noisy. No migration or server key routing change.

## 2026-12-17 · Language placement and UX review

Removed language controls from persistent navigation only. Settings menu tested through the last scrollable option, English to Mongolian verified. Chat-local controls unchanged. See FULL_UX_REPORT.md for three proposed batches, evidence and coverage limits. Guest visual audit 22/22 clean. Authenticated Chrome clicks used mock data, not live writes. Clipboard denial reproduced false success. Local OAuth 404 and mock response errors need staging verification. tsc and build passed, 635 tests passed, 6 skipped. No audit redesign implemented.

## Phase 3 responsive workspace (2026-12-17)

Desktop sidebar at lg, mobile dock clearance, media background controls, responsive studio and signed-out cards. Local signed-out visual audit passed 22/22 at 360x800 and 1440x900 after separating episode dots from scrubber and reserving mobile scroll space. TypeScript and build passed, 635 tests passed, 6 skipped. Existing unrelated mining changes remain local.

## App Coherence, Wiring, Notification, Desktop i18n & Deduplication Overhaul (Phases 1–4) complete on main (2026-12-17)

- **Active Codex Model Verified:** `codex-cli 0.178.0` executed all implementation phases (`Phase 2` `16b89a9e`, `Phase 3` `562e6c40`) with explicit `-m gpt-6.3-astra` (`~/.codex/config.toml` has no default top-level `model`, so `-m gpt-6.3-astra` is passed explicitly).
- **Phase 1 (`.agents/memory/APP_FLOW_MAP.md`):** Audited all routes, Desktop/Mobile navigation shells, language switchers, and notification sources; verified with Playwright baseline probe that Settings `overflow-hidden` clipped `LanguageSelector` options out of view (`clippedOut: true`), no global switcher existed on 10 other routes, `/creator` reverted `mn` -> `en` via IDB `prefs.lang`, and `NotificationCenter` routed `creator_updates` to raw `/?mind=...` while ignoring `subscriptions`.
- **Phase 2 (`16b89a9e`, `gpt-6.3-astra`):** Fixed `i18n.ts` hydration race + custom event (`evermind:lang-changed`), migrated `LanguageSelector` to Radix Portal (`DropdownMenu`) with localized `aria-label` & added global compact dock trigger inside `BottomNav`, removed Settings `overflow-hidden` clip and `/creator` `prefs.lang` overwrite, localized remaining English chrome strings, created `src/lib/notification-links.ts` (`resolveNotificationHref`), updated `creator-updates.functions.ts` (`subscriptions` + `mind_purchases` + deleted target checks), wired structured TanStack routing in `NotificationCenter`, and fixed `public/evermind-sw.js` (`/explore` -> `/`, navigate focused clients). Added unit tests in `src/lib/notification-links.test.ts` & `src/lib/i18n-reactivity.test.ts`.
- **Phase 3 (`562e6c40`, `gpt-6.3-astra`):** Unified Desktop/Mobile nav in `src/lib/app-nav.ts` (`APP_NAV`, `ACCOUNT_NAV`, `ACCOUNT_COPY`), added Desktop labels in `BottomNav` & full account shortcuts in `AccountMenu`, consolidated `settings.tsx` (`Vault & Personas` -> `/vaults`, `API keys` -> `/keys`, single `Subscriptions & Payout Wallets` -> `?panel=earnings`) with legacy `?panel=vault`/`?panel=api` redirects, added `?create=persona` support in `vaults.tsx`, aligned `profile.tsx` `+` -> `/creator`, and standardized `chats.assistant.tsx` + `agent-runner.tsx` API key links to `/keys`. Added `src/lib/app-coherence.test.ts`.
- **Phase 4 (Playwright Chrome E2E + Final QA Gate):** Verified Desktop (`1440x900`) and Mobile (`390x844`) against live `vite dev`: 0 page errors, 0 error boundaries, 0 404s across all 12 core routes & 3 legacy redirects, unclipped `EN -> MN -> KO -> EN` live switching, `/creator` MN persistence, dock SPA routing, consolidated Settings, and Alerts sheet. Final QA passed cleanly on `main`.

## Mind-Guided Autonomous Execution & Trusted Connector Auto-Run complete on main (2026-12-17)

- Backend (`[astra]`): Added per-connector `autoApprove` trust policy (default `false`, persisted inside `user_connectors.allowed_tools` JSONB with optimistic concurrency so MCP health discovery never overwrites it — zero DB migrations) via `src/lib/connectors-db.server.ts`, `src/lib/agent-types.ts`, and `POST /api/connectors` (`action: "toggleAutoApprove"` / `create` / `update`); expanded `src/lib/connectors/presets.ts` with 4 real-work presets (`sheets_mcp`, `figma_mcp`, `github_linear_mcp`, `automation_mcp`); added `selectedMindIds` (0–4 owned/accessible Minds) persistence + bounded Vault methodology context injection (`loadSelectedMindsContext`, decisive end-to-end execution prompt) and mid-run `cancel` kill-switch + external-only `autoApprove` gating (preserving mandatory `waiting_approval` for `evermind.send_room_message` / `evermind.create_chat_room`) across `src/lib/evermind-agent.server.ts`, `src/lib/agent-runs-db.server.ts`, `src/lib/assistant-chat.server.ts`, and `src/routes/api/agent-run.ts`. Added 8 proof tests in `src/lib/agent-autorun.test.ts` (+ shared `src/lib/agent-test-store.ts`).
- UI (`[hydrogen]`): Upgraded `src/components/connectors-hub.tsx` & `src/components/connectors-hub.test.ts` to render all 8 presets plus form/card **Ask before write (Safe) / Trusted Auto-Run** controls (EN/MN/KO); kept top-bar Mind Picker visible across Chat & Task modes in `src/routes/chats.assistant.tsx` and upgraded `src/components/agent-runner.tsx` & `src/components/agent-runner.test.ts` with **"Guided by N Mind(s)"**, **"Auto-Run Connectors"** indicator, instant **Stop / Cancel** kill-switch, and `execute_with_minds` Playbook (EN/MN/KO).
- Verified `bun x --bun eslint` (0 errors on changed files), `bun x --bun tsc --noEmit` (exit 0), `bun test src/` (**586 pass, 6 skip, 0 fail** across 118 files), `bun run build` (exit 0), and live `bun run dev` smoke check (`/chats/assistant` `200`, `/settings?panel=connectors` `200`, `/chats` `200` with `ssrCrash=False`; unauthenticated `cancel` `401`).

## Universal BYOK & Assistant Model Switcher complete on main (2026-12-17)

- Backend (`[astra]`): Added `isSafeCustomAiEndpoint` in `src/lib/safe-endpoint.ts` (`isAllowedAiEndpoint` preserved for `KNOWN_AI_HOSTS`), expanded `saveUserAiKey` & `updateUserAiKey` (`src/lib/user-ai-keys.functions.ts`) with model/endpoint editing and SSRF validation (reusing `user_ai_keys`, zero DB migrations), upgraded `src/lib/user-ai.server.ts` (`sanitizeModelId`, `listUserAssistantProviders` masked metadata without `api_key`, strict `providerId` ownership check returning `403` with no cross-user fallback, OpenRouter headers/routing, Custom OpenAI-compatible routing, explicit `modelOverride` priority across Gemini/Anthropic/OpenRouter/OpenAI/Custom), and wired `{ providerId, modelOverride }` through `src/lib/assistant-chat.server.ts`, `src/lib/evermind-agent.server.ts`, and `src/routes/api/agent-run.ts`. Added 7 proof tests in `src/lib/byok-providers.test.ts` verifying OpenRouter routing, custom model overrides, SSRF blocking (`http://`, `localhost`, `169.254.169.254`, private IPs), and per-user key isolation.
- UI (`[hydrogen]`): Upgraded `src/routes/keys.tsx` & `src/components/ai-keys-card.tsx` with quick OpenRouter button, Custom OpenAI-Compatible SSRF validation, model override input + preset chips on add, and inline Edit Model controls on saved key rows (EN/MN/KO); added compact **Model Switcher** (`providerId` + `modelOverride` + `/keys` link) in `src/routes/chats.assistant.tsx` working seamlessly across **Chat (0–4 Minds)** and **Autonomous Task** (`src/components/agent-runner.tsx`), plus helpers/test in `src/lib/assistant-hub.ts` & `src/lib/assistant-hub.test.ts`.
- Verified `bun x --bun eslint` (0 errors), `bun x --bun tsc --noEmit` (exit 0), `bun test src/` (**578 pass, 6 skip, 0 fail** across 117 files), `bun run build` (exit 0), and live `bun run dev` smoke check (`/keys` `200`, `/chats/assistant` `200`, `/chats` `200` with `ssrCrash=False`).

## Evermind Assistant Hub Chat complete on main (2026-12-17)

- Backend (`[astra]`): Added 5 strictly `userId`/member-scoped chat-management tools (`evermind.list_my_chats`, `evermind.read_chat_summary`, `evermind.search_my_chats` read-only; `evermind.create_chat_room`, `evermind.send_room_message` requiring `waiting_approval` with verified `targetRoomTitle` + `draftMessage` preview on `PendingApproval`) in `src/lib/connectors/evermind-internal.ts`, `src/lib/evermind-agent.server.ts`, and `src/lib/agent-types.ts` (all 11 built-in tools serialize to `3,508 / 4,000` bytes). Added persistent `"assistant:hub"` thread & 0–4 multi-Mind chat API (`src/lib/assistant-chat.server.ts`, `GET/POST/DELETE /api/assistant-chat` in `src/routes/api/assistant-chat.ts`) using existing `chat_messages` (zero DB migrations). Added unit proof tests in `src/lib/evermind-internal.test.ts` and `src/lib/assistant-chat.test.ts`.
- UI (`[hydrogen]`): Pinned non-deletable **"Evermind Assistant" / "Evermind Туслах" / "Evermind 어시스턴트"** hub at the very top of `src/routes/chats.index.tsx`; built dedicated `/chats/assistant` (`src/routes/chats.assistant.tsx` + `src/lib/assistant-hub.ts`) with 0–4 Mind Picker, Chat / Autonomous Task switch, Quick Playbooks (including _"Summarize my recent chats"_), Execution Timeline, Recent Runs drawer, and enriched `targetRoomTitle` + `draftMessage` Approve/Reject cards in `src/components/agent-runner.tsx`; cleaned up `src/routes/chats.$roomId.tsx` (replaced embedded `ChatModes` panel with subtle `/chats/assistant` shortcut while keeping `talk-to-mind-modal.tsx` intact). Added `src/lib/assistant-hub.test.ts` and updated `src/components/agent-runner.test.ts`.
- Verified `bun x --bun eslint` (0 errors), `bun x --bun tsc --noEmit` (exit 0), `bun test src/` (**570 pass, 6 skip, 0 fail** across 116 files), `bun run build` (exit 0, `src/routeTree.gen.ts` updated for `/chats/assistant` and `/api/assistant-chat`), and live `bun run dev` smoke check (`/chats` `200`, `/chats/assistant` `200` `ssrCrash=False`, `/api/assistant-chat` `401`).

## Evermind v2.0 Phase 4 complete on main (2026-12-17) — All v2.0 Phases (1–4) Complete

- Backend (`[astra]`): Created `src/lib/mining-retry.server.ts` (`retryFailedMiningJobsForUser` enforcing `userId` scoping, 6/min rate limit, and Domain B `MINING_LEASE_STALE_MS` lease/CAS invariants without overwriting `next_index`/`results`), `POST /api/mining/retry-failed` (`src/routes/api/mining/retry-failed.ts`), `retryFailedMiningJobs` server function (`src/lib/mining-jobs.functions.ts`), and `src/lib/public-health.server.ts` + `GET`/`HEAD /api/public/health` (`src/routes/api/public/health.ts` returning `{ status, timestamp, authMode, dbReachable }` with 2.5s DB probe timeout and zero secret/stack leakage). Added 6 proof tests in `src/lib/phase4-health-retry.test.ts`.
- UI (`[hydrogen]`): Upgraded `src/components/mining-monitor.tsx` with `failedMiningSummary` (counts + recent error reasons) and localized **"Retry Failed"** control (`EN`/`MN`/`KO`) wired to `POST /api/mining/retry-failed`, plus 2 unit tests in `src/components/mining-monitor.test.ts`.
- Verified `bun x --bun eslint` (0 errors on changed UI/backend files), `bun x --bun tsc --noEmit` (exit 0), `bun test src/` (**562 pass, 6 skip, 0 fail** across 114 files), `bun run build` (exit 0, `src/routeTree.gen.ts` updated for `/api/mining/retry-failed` & `/api/public/health`), and live `bun run dev` smoke check across `/api/public/health` (`503` degraded JSON with `dbReachable: false` without local `SUPABASE_SERVICE_ROLE_KEY`, zero stack/secret leaks), `/`, `/settings?panel=connectors`, `/chats`, `/search`, `/vaults`, `/auth` (`200`, `ssrCrash=False`), plus unauthenticated `/api/mining/retry-failed` & `/api/connectors/test` (`401`). Remaining `[human]` / post-cutover Week 3–4 items in `TASK_QUEUE.md` remain untouched.

## Evermind v2.0 Phase 3 complete on main (2026-12-17)

- Backend (`[astra]`): Added optional `stepCount` on `AgentRunView` (`src/lib/agent-types.ts`), owner-scoped `listAgentRuns` step counts + `loadAgentRunTrace` (`src/lib/agent-runs-db.server.ts`), `rerunAutonomousRun` helper (`src/lib/evermind-agent.server.ts`), and `GET ?limit` / `POST { action: "rerun" }` on `src/routes/api/agent-run.ts` with 4 regression unit tests across `src/lib/agent-runs-db.test.ts` and `src/lib/evermind-agent.test.ts`.
- UI (`[hydrogen]`): Upgraded `src/components/agent-runner.tsx`, `src/components/chat/chat-modes.tsx`, and `src/components/chat/chat-mode-copy.ts` with 4 one-click Quick Playbook chips (EN/MN/KO), collapsible Execution Timeline (with tool badges, status pills, duration `ms`, and summarized output), Copy Final Answer button, and a Recent Runs drawer with per-run step counts and one-click Re-run; added 2 UI unit tests in `src/components/agent-runner.test.ts`.
- Verified `bun x --bun eslint` (0 errors on changed UI/backend files), `bun x --bun tsc --noEmit` (exit 0), `bun test src/` (554 pass, 6 skip, 0 fail across 112 files), and `bun run build` (exit 0). Next: **Evermind v2.0 Phase 4 (Mining Self-Healing Controls, Production Healthcheck & Full Smoke Gate)**.

## Evermind v2.0 Phase 2 complete on main (2026-12-17)

- Backend (`[astra]`): Added `src/lib/connectors/presets.ts` (4 presets + HMAC header detection), `src/lib/connectors/transport.ts` (read-only exponential backoff retry, error normalization, secret redaction), `src/lib/connectors/diagnostic.server.ts`, and `POST /api/connectors/test` (`src/routes/api/connectors/test.ts`) alongside shared `action: "test"` on `POST /api/connectors`. Upgraded `webhook.ts`, `registry.ts`, `mcp-client.ts`, `connectors-db.server.ts`, and `agent-types.ts` with Web Crypto HMAC-SHA256 webhook signing (`X-Evermind-Signature` + `X-Evermind-Timestamp`), strict read-only-only retry bounds, and zero DB schema changes (`0079` compatible). Added unit tests in `src/lib/connectors-v2.test.ts`.
- UI (`[hydrogen]`): Added one-click preset cards, webhook HMAC-SHA256 auth selector/hint, and live "Test Connection" diagnostics (latency ms badge, discovered MCP tool count, localized EN/MN/KO error messages) in `src/components/connectors-hub.tsx` and expanded `src/components/connectors-hub.test.ts`.
- Verified `bun x --bun eslint` (0 errors on changed UI files), `bun x --bun tsc --noEmit` (exit 0), `bun test src/` (548 pass, 6 skip, 0 fail across 112 files), and `bun run build` (exit 0, `src/routeTree.gen.ts` updated for `/api/connectors/test`). Next: **Evermind v2.0 Phase 3 (Autonomous Agent UX v2)**.

## Evermind v2.0 Phase 1 complete on main (2026-12-17)

- Upgraded `src/lib/connectors/evermind-internal.ts` (`[astra]`) with 3 strictly user-scoped, read-only built-in tools: `evermind.search_vault_knowledge` (ranked cited snippets with `mindId` filter, `snippet` 300-char & `snippets` 6000-char payload caps), `evermind.compare_minds` (2–4 owned Minds compared by topic across `beliefs`, `decisionLogic`, `keywords`, `keyPoints`, and `citations`), and `evermind.get_mining_health` (status aggregation + up to 8 recent failures).
- Added 4 proof unit tests in `src/lib/evermind-internal.test.ts` verifying user isolation, payload caps, citation formatting, empty-result handling, and planner execution without approval pauses.
- Verified `bun x --bun tsc --noEmit` (exit 0), `bun test src/` (534 pass, 6 skip, 0 fail across 111 files), and `bun run build` (exit 0). Next: **Evermind v2.0 Phase 2 (Connectors v2)**.

## Domain E Audit complete on main (2026-12-17) — All `/audit` Domains (A–E) Complete

- Completed `/audit` Domain E (Frontend UX, Routing, Error/Empty States, EN/MN/KO i18n, Performance & Live Dev-Server Smoke Experiments) (`AUDIT_REPORT.md` + `BUG_LOG.md`).
- Fixed `E-01`..`E-06`: `dynamic-translate.ts` generation guard + null-prototype cache, `i18n.ts` storage-resilient hydration/`<html lang/dir>`, `community.ts`/`community.tsx` row-verified post deletion + error/retry states, `chats.index.tsx` error-checked deletion + `URL.revokeObjectURL`, `search-discovery.ts`/`search.tsx` page-scoped `project_outlines` + `AbortSignal` + `?q=` sync, `BottomNav`/`__root.tsx`/`vaults.tsx`/`auth.tsx` EN/MN/KO localization, and `chat-heads.tsx` `userId`-scoped storage.
- Added 8 proof tests in `src/lib/domain-e.test.ts` and ran live Vite dev-server smoke checks across routes. Verified `bun x --bun tsc --noEmit` (0), `bun test src/` (530 pass, 6 skip, 0 fail), and `bun run build` (0). All `/audit` domains A–E are now `[x]`.

## Domain D Audit complete on main (2026-12-17)

- Completed `/audit` Domain D (Core Product Logic: Vault, Minds/Personas, Chat, Talk-to-Mind, Feed/Stories, Billing/Wallets) (`AUDIT_REPORT.md` + `BUG_LOG.md`).
- Fixed `D-01`..`D-06`: `persona:<uuid>` voice/face/clone resolution (`mind-id.ts`, `persona-clone.server.ts`, `api/mind-voice.ts`, `api/mind-face.ts`), `viewer-brain.functions.ts` concurrent init `23505` recovery + optimistic `updated_at` CAS retries + association/date guards, `projects.ts` `moveProjectRows` sequential re-indexing + vault/job sync + stale `topics:`/`core_brain:` cleanup, `api/mind-chat.ts` `roomId` save before SSE return, `p2p-crypto.server.ts` `parseHexBigInt` log guard, and `community.ts` `validateUserMediaFile` + `insertWithMedia` orphan cleanup.
- Added 9 proof tests in `src/lib/domain-d.test.ts`. Verified `bun x --bun tsc --noEmit` (0), `bun test src/` (522 pass, 6 skip, 0 fail), and `bun run build` (0). Next `/audit` target: **Domain E**.

## Domain C Audit complete on main (2026-12-17)

- Completed `/audit` Domain C (Autonomous Agent Runtime, Connectors, Approvals, SSRF & External APIs) (`AUDIT_REPORT.md` + `BUG_LOG.md`).
- Fixed `C-01`..`C-04` + `C-06`/`C-07`: empty `connectorIds: []` isolation & `untested` health reset on URL change (`connectors-db.server.ts`), init error handling + step persistence (`evermind-agent.server.ts`), `current_step` CAS (`agent-runs-db.server.ts`), `AgentRunError` HTTP status mapping (`agent-run-error.ts`, `api/agent-run.ts`), full 8-hextet IPv6 + trailing-dot normalization (`safe-endpoint.ts`), `POST` no-redirect & `web_allowlist` host-pinned redirects (`registry.ts`, `webhook.ts`), and MCP `allowedTools` enforcement (`mcp-client.ts`).
- Added 12 proof tests (`domain-c.test.ts` + `evermind-agent.test.ts`). Verified `bunx tsc --noEmit` (0), `bun test src/` (513 pass, 6 skip, 0 fail), and `bun run build` (0). Next `/audit` target: **Domain D**.

## Domain B Audit complete on main (2026-12-17)

- Completed `/audit` Domain B (Knowledge Mining Pipeline, Queues, Leases, Retries & Cron Jobs) with Hydrogen + Astra debate and fixes (`AUDIT_REPORT.md` + `BUG_LOG.md`).
- Fixed `B-01`..`B-12` across `src/lib/mining-worker-maintenance.server.ts` (`workerTurn`, `rememberPartial`, outline DB error guard), `src/routes/api/public/cron/resume-mining.ts`, `src/lib/finalize-job.server.ts` (`uploadVaultId`, upload reuse, `done`/`vault_id`/`updated_at` CAS, partial non-clobber), `src/lib/mining-jobs.ts` (`claimBlock`, `miningFailure`), `src/lib/mining-jobs.functions.ts`, `src/routes/api/native-mine.ts`, `src/lib/auto-repair.server.ts`, and `src/lib/retime.functions.ts`.
- Added 10 unit proof tests in `src/lib/mining-domain-b.test.ts`. Verified `bunx tsc --noEmit` (0), `bun test src/` (501 pass, 6 skip, 0 fail), and `bun run build` (0). Next `/audit` target: **Domain C**.

## Domain A Audit complete on main (2026-12-17)

- Completed `/audit` Domain A (Security, Auth, DB Schema, Migrations & RLS) with Hydrogen + Astra debate and fixes (`AUDIT_REPORT.md` + `BUG_LOG.md`).
- Created `drizzle/migrations/0081_lock_down_service_only_and_anon_rpc_execute.sql` and applied it live to `mkkrcfiyckjgxqfuexqu` (`anon_exec=false, auth_exec=false` verified on `claim_mining_jobs_batch`, `claim_mining_worker`, `get_published_mind_package`, `allocate_crypto_intent`, `confirm_crypto_intent`, and triggers).
- Isolated `crypto-payouts.ts` from `MINING_CRON_SECRET`, hardened `sanitizeNext` + direct OAuth onboarding redirect (`src/auth-mode.ts`), and added `ipRateLimit` + `isProjectMindId` guards to `/api/mind-face` & `/api/mind-level`.
- Verified `bunx tsc --noEmit` (0), `bun test src/` (491 pass, 6 skip, 0 fail), and `bun run build` (0). Next `/audit` target: **Domain B**.

## W2.4 implemented locally on main at f7bdc5d (2026-12-16)

auth.tsx uses src/auth-mode.ts for strict direct Supabase opt-in. Updated .env.example and hosting.test.ts. resume-mining passes mining scope to cron-auth.ts. Preserve this customization if Lovable regenerates the helper. Added auth-mode and cron-auth tests. TypeScript and build passed. Network-enabled bun test src/ passed 486, skipped 6, failed 0. ESLint and Prettier flag existing route formatting including CRLF. Live OAuth untested. W2.5 remains human-owned.

## W2.3 complete on main at 9f0487f (2026-12-16)

- Applied `0078_require_active_admin_for_mind_specs` and `0079_connectors_and_agent_runs` (`0080` is a no-op trigger) to personal Supabase project `mkkrcfiyckjgxqfuexqu` via `supabase_mcp`.
- Verified `list_tables` confirms `public.user_connectors`, `public.agent_runs`, and `public.agent_run_steps` exist with `rls_enabled: true`, and `get_issues` reported zero security findings on those tables/functions.

## W2.2 complete locally on main at 7822624 (2026-12-16)

Added .env.example, wrangler.toml, vercel.json and src/hosting{,.test}.ts. vite.config.ts enables src/server.ts forwarding normalization only for cloudflare-pages and vercel. Set PUBLIC_ORIGIN to the canonical HTTPS origin or validate Host at ingress. Configure Pages output as dist externally because Nitro merges root Wrangler settings into the default module build.

TypeScript, ESLint and Prettier passed. Bun tests passed 484, skipped 6, failed 0 with network access. Default, Pages and Vercel builds passed locally (Vercel tracing needed parent access). No deployment or push. Verify MCP discovery on provider previews before cutover. W2.3 remains untouched.

## Week 2 Step 1 — independent build preparation complete (2026-12-16)

Working tree on main at d43ca2c. See LOVABLE_EXIT.md for inventory and preview setup. vite.config.ts normalizes the Windows MCP root, drizzle.config.ts prefers DATABASE_URL, .gitignore excludes Vercel output and .github/workflows/ci.yml builds on every push and PRs targeting main. Generated routes have no content diff.

Windows Bun builds passed for default, cloudflare-pages and vercel (parent path access required). Nonblocking Vite plugin, chunk size and Nitro bundling warnings remain. bun test src/ passed 480, skipped 6, failed 0 with network access. bunx tsc --noEmit and ESLint on both configs exited 0. Next verify GitHub Actions and separate provider previews including OAuth, MCP forwarded headers and cron before cutover. No push, deployment or migration performed.

**Last Updated:** 2026-12-16
**Branch:** `main`
**Latest Sprint 1 Code Commit:** `0e60744` (`Complete Sprint 1: Autonomous Evermind agent, connectors, and UI`)
**Target Deployment:** Lovable (`ever-mind.dev`) via `origin/main`

## Regular chat integration (main at c786e38, working tree)

- The floating robot is retired. ChatModes in chats.$roomId.tsx and talk-to-mind-modal.tsx hosts Autonomous Agent. Removed the diagnostic-chat.tsx tab. Added chat-mode-copy.ts and its test, localized agent-runner.tsx fallback errors.
- bun test src/ with network passed 480, skipped 6, failed 0. bunx tsc --noEmit passed. ESLint reported 1248 Prettier errors in the room and modal files and 7 warnings. Avoid sweeping formatting changes.
- Next verify signed-in mode switching, private approvals and draft preservation on mobile in EN/MN/KO.

## Settings and CI follow-up (main at e5a5c4d)

- Inspected `src/routes/settings.tsx`. The unfiltered AI & tools menu already opens `?panel=connectors` immediately below API keys. Public /settings HTML included Connectors & Agents and the deployed settings-Dui2Ucih.js contained EN/MN/KO labels. No route edits needed. If still missing, reproduce signed in with an empty Settings search and compare the loaded bundle.
- Added `.github/workflows/ci.yml` for pushes and pull requests targeting main. Verify the first GitHub Actions run after push.
- Local checks passed. `bun test src/` had 479 pass, 6 skip, 0 fail with network access (two Supabase search tests failed offline). `bunx tsc --noEmit` exited 0. Prettier passed on the workflow. ESLint ignored YAML with one warning and zero errors.

## 1. Completed in Sprint 1

- **Backend (`agent-db` scope):**
  - `drizzle/migrations/0079_connectors_and_agent_runs.sql` + `meta/0079_snapshot.json` + `meta/_journal.json` (renumbered from `0078` after merging remote `b63edfb` `0078_require_active_admin_for_mind_specs`)
  - `src/integrations/supabase/types.ts` updated with `user_connectors`, `agent_runs`, `agent_run_steps`, and `claim_agent_run_lease`
  - `src/lib/connectors-db.server.ts` & `src/lib/connectors-db.test.ts`
  - `src/lib/agent-runs-db.server.ts` & `src/lib/agent-runs-db.test.ts`
- **Connector & Agent Engine (`agent-connector` scope):**
  - `src/lib/agent-types.ts`
  - `src/lib/connectors/registry.ts`, `evermind-internal.ts`, `mcp-client.ts`, `webhook.ts`
  - `src/lib/evermind-agent.server.ts`
  - `src/routes/api/connectors.ts`, `src/routes/api/agent-run.ts`, `src/routeTree.gen.ts`
  - `src/lib/connectors/registry.test.ts`, `src/lib/connectors/mcp-client.test.ts`, `src/lib/evermind-agent.test.ts`
- **Frontend (`agent-ui` scope):**
  - `src/components/connectors-hub.tsx` & `src/components/connectors-hub.test.ts`
  - `src/components/agent-runner.tsx` & `src/components/agent-runner.test.ts`
  - Surgical lazy-loaded hooks in `src/routes/settings.tsx` (`panel=connectors`) and regular chat via ChatModes

## 2. Verification Snapshot (at commit `0e60744`)

- `bun test src/`: **476 pass, 0 fail, 6 skip** (6 `.database.test.ts` skipped without live DB)
- `bunx tsc --noEmit`: **exit code 0**
- `bunx eslint` on all new Sprint 1 files: **0 errors** (9 `react-refresh/only-export-components` warnings in `connectors-hub.tsx` & `agent-runner.tsx` from exported test helpers)

## 3. Next Recommended Steps (Sprint 2 / Live Verification)

1. Confirm Lovable pulls `origin/main` and applies `0079_connectors_and_agent_runs.sql` cleanly on Supabase (`ever-mind.dev`).
2. Signed-in E2E verification on `ever-mind.dev`:
   - Open Settings → Connectors & Agents, create/test an HTTPS MCP server or Webhook, verify `secretMask` hides raw token.
   - Open Co-Pilot → Autonomous Agent, run a read-only `evermind.*` goal and a mutating `webhook.post` goal to verify `waiting_approval` → Approve/Reject in browser.
3. Optional Sprint 2 enhancements:
   - Wire OAuth workspace connectors (Google Drive / Gmail / Calendar / Notion) into `user_connectors` and `cloud-storage-hub.tsx`.
   - Add scheduled/background autonomous agent triggers using existing cron patterns (`src/routes/api/public/cron/*`) with explicit user-configured rules.
4. Note on parallel worktrees (`evermine-ui`, `evermine-db`, `evermine-connector`): They are currently still at `e01feb3`; fast-forward or recreate them from `main` before starting Sprint 2 parallel work.

## Domain B Phase 3 local edits (2026-12-17)

main at cdd8f1e, uncommitted. B-01 through B-12 in resume-mining, mining-worker-maintenance.server, mining-jobs and its functions, native-mine, finalize-job.server and repair callers auto-repair.server and retime.functions. Added mining-domain-b.test.ts. B-13 deferred. Worker uses existing 0041 RPC to initialize and reclaim state. Abandoned jobs require manual resume.
bunx tsc --noEmit and bun run build passed. bun test src/ with network for search passed 501, skipped 6, failed 0 across 107 files. Changed-file ESLint failed with 594 errors (574 fixable). Next verify concurrent saves against staging. Timestamp checks are separate statements, not a multi-table transaction.

## Domain C Phase 3 local edits (2026-12-17)

C-01 through C-04, hostname normalization, redirect controls and MCP tool checks implemented locally. Migration 0079 requires last_status = untested on URL change, with null error and test timestamp. Discovery errors now fail the leased run. Proofs in domain-c.test.ts and evermind-agent.test.ts use simulated queries, stores and HTTP. No live approval race exercised.
bunx tsc --noEmit and bun run build passed. bun test src/ passed 513, skipped 6, failed 0 with network for search. Generated files checked for CRLF-only differences. No commit or push.

## 2026-12-17 Astra | Evermind v2 Phase 1 | main at 1e47b7bd (archived bottom note merged above)

## Phase 2 reactive language and notification routing (2026-12-17)

- main at 4bf3700c, uncommitted. Added notification-links.ts, notification-links.test.ts and i18n-reactivity.test.ts. Updated i18n, language selector, account menu, bottom nav, settings, creator, profile, mining, feed, assistant and room routes. Notification center, creator updates, mining job DTO/query, social and service worker now use canonical targets or carry the associated project ID.
- bunx tsc --noEmit and bun run build passed. bun test src/ passed 627, skipped 6, failed 0 with network for Supabase search tests. Playwright Chrome at 1440x900 and 390x844 verified Settings/Profile EN to MN to KO to EN and Creator retention of MN. ESLint on changed files reported 1686 errors and 2 warnings, none located on edited lines. Restored generated line endings after build.
- Next verification needs authenticated subscription/update fixtures for badge clearing, deleted targets and device push clicks. Keep broad formatting cleanup separate.

## Phase 3 navigation and settings (2026-12-17)

Shared responsive dock and account links in src/lib/app-nav.ts. Settings redirects legacy vault/api URLs, preserves persona creation and combines earnings. Profile + opens Studio. Assistant and Agent Runner use /keys. Proof in src/lib/app-coherence.test.ts. TSC and build passed, bun test src/ 630 pass, 6 skipped with Supabase network access. Generated CRLF changes restored. ESLint still reports Prettier formatting in agent-runner, profile and settings (1169 errors) and 7 existing Fast Refresh warnings. Avoid mass reformatting these files. No browser QA.

## 2026-12-17 Phase 1 Gemini recovery

Local changes. Text and video share 30-minute per-key Flash discovery after retirement, bounded to six additional candidates. Mining key failures pause for 20 minutes without consuming job attempts. Cron guards duplicate owners. Monitor groups localized reasons and links to /keys. bunx tsc --noEmit passed. bun test src/ 635 passed, 6 skipped, 0 failed with Supabase access. Gemini tests use mocked fetch.

## Visual audit harness & full Android/Desktop overhaul (2026-12-17)

- Added `scripts/visual-audit.mjs`, `.agents/skills/visual-qa-loop.md`, and `/visual-audit` protocol in `AGENTS.md`.
- Completed Phase 1 (Gemini 404 dynamic `/v1beta/models` discovery + 20m key cooldown + cron owner deduplication + grouped EN/MN/KO mining error reasons with `/keys` CTA) and Phase 3 (dedicated Desktop `lg:` sidebar workspace replacing floating mobile dock on desktop, fixed `youtube-stage` `Show controls` 82-overlap + high-contrast mobile action scrims, `pb-28` dock clearance across `/search`, `/creator`, `/settings`, `/keys`, `/mining`, refined `360px` Android keys/mining cards and signed-out cards).
- Verified clean after all edits: `bunx tsc --noEmit` (exit 0), `bun test src/` (635 pass, 6 skip, 0 fail across 121 files), `bun run build` (exit 0), and `bun scripts/visual-audit.mjs` across all 11 routes on Android `360x800` & Desktop `1440x900` (0 violations, exit 0, PNG screenshots visually inspected).
