# Session Handoff (Zero-Context-Loss Status)

## 2027-01-02 · API Manager v3 (production SHA)

Released `b25bd0a280f475ca1c0a25cca5552cb4118c6944` on `cloudflare-live` at https://evermind.pages.dev. Canonical health returned the exact SHA and DB reachable; eight anonymous API/page smoke checks matched expected statuses. GitHub CI passed, local 794 app tests (including two added security-contract tests), 23 script tests, typecheck, logic lint, security scan (0 critical), and Pages build passed; nine existing tests skipped. Desktop guest Chrome verified four workspace tabs, all 17 provider entries, and NVIDIA search narrowing. Authenticated UI and native/mobile browser smoke gates were not verified; the connected GitHub writer cannot publish an annotated remote tag.

API Workspace V3 provides provider search/filter, model and read-only credential discovery, masked connection editing by ID, free-only agent team planning, and observed usage/estimated budget. Direct YouTube capture still uses Gemini; NVIDIA and other compatible text providers can run appropriate text roles; independent audio/video adapters are not yet validated. OpenRouter free routes are explicit; provider/account pricing is not inferred solely from key labels. GitHub Models is marked retired. No inference calls were performed during this work.

Supabase migrations applied in order: `20270102064920 api_monthly_key_usage` (owner-scoped invoker RPC), then after live code and CI `20270102065300 api_connection_private_columns` (raw API key reads/writes revoked from `anon` and `authenticated`, owner metadata RLS preserved, service-role owner-scoped handlers). An authenticated scoped metadata test returned 17 owner key rows and 17 budget rows; raw table access denied by grants, service role allowed. Project counts preserved: 21 key rows, 746 jobs, 11,000 vaults. No secrets or mining payloads read. Legacy native browser upload still receives the creator's eligible Gemini credential as necessary for its existing workflow; encryption-at-rest redesign is not claimed. Three previously blocked jobs remained at 164/318 before the v3 deploy.


## 2027-01-02 · Mining Vault recovery and free-tier agent guard (production SHA)

Released `1265d424baf21b9ec51de6131602d26fc9d9f50a` on `cloudflare-live` at https://evermind.pages.dev. The canonical health response confirmed this SHA and DB reachability at 06:28 UTC. GitHub CI succeeded; local typecheck, 783 app tests, 23 script tests, logic lint, build and security scan passed (9 skipped, 0 critical). The connected GitHub writer preserved the exact tested tree; the shell could not authenticate for an annotated remote tag. The automated mobile browser gate could not launch Chromium in the Dot environment; a desktop guest browser loaded Create and API Manager successfully. Signed-in job recovery and native devices remain unverified.

Completion reconciliation uses the pre-existing migration `20270101142623_mining_completed_sources`, an owner-scoped read-only RPC; an inconclusive result fails closed before any model call. Mining, write-up and automatic Core Brain choose keys explicitly classified free-tier and never fall back to a paid-classified key. This is an app-side classification, not proof of a provider's actual billing or model pricing. Vault failure retries probe one eligible checkpoint before parallel browser recovery. No mining model calls, key edits, or job-state writes were made. Three error jobs retain all 164 saved checkpoints of 318 and wait for the signed-in app worker. No external scheduler activation.


## 2027-01-01 · v-20270101-1417-mining-dashboard-alerts

Released e119a31b6378c4da0fd6ccd49bd4311befc4fa1c on cloudflare-live at https://evermind.pages.dev. Owner-scoped rolling progress estimates, stale job diagnostics and grouped notifications. Batched retry respects cooldowns. WebKit fixture tested at 320, 390 and 1366px.

Local benchmark reduced concurrent requests from 320 to 120 for 20 mock clients. Live and browser checks passed. Both type checks, security, lint, build, 779 app and 23 script tests passed (9 skipped).

## 2027-01-01 · v-20270101-1409-mining-quality-report

Released e034264ff980c004db4ae591ec09f64bd70bae39 on cloudflare-live at https://evermind.pages.dev. Open Check quality on a Mining job to inspect processed text coverage and locate gaps and repeats. No model calls or writes. WebKit fixture tested at 320, 390 and 1366px.

Six quality cases passed including a 210 of 211 rounding regression. Live and browser checks passed. Both type checks, security, lint, build, 773 app and 23 script tests passed (9 skipped).

## 2027-01-01 · v-20270101-1401-mining-retry-guards

Released 62d86a173a7a0f3cc0df4ee93fa326e5e4f958de on cloudflare-live at https://evermind.pages.dev. Browser, native and cron use the shared retry decision. Synthetic tests only. No Worker activation or job restart.

Three retry tests failed before implementation and passed afterwards. Live and browser checks passed. Both type checks, security, lint, build, 767 app and 23 script tests passed (9 skipped).

## 2027-01-01 · v-20270101-1356-mining-workspace-clock

Released e53d325edc3b11a3e457873b3ebeaa852b895c6b on cloudflare-live at https://evermind.pages.dev. The workspace driver remains mounted when the pill is hidden. Cloudflare scheduled Worker dry-run passed. No Worker deployment or secret installation. Check for external clocks before activation.

Two scheduler tests failed before implementation and passed afterwards. Live and browser checks passed. Both type checks, security, lint, build, 764 app and 23 script tests passed (9 skipped).

## 2027-01-01 · v-20270101-1350-mining-lookup-recovery

Released a64aa63a6bf9b866929d5460735f6afbfe2a0db5 on cloudflare-live at https://evermind.pages.dev. Mining looks up owner and source IDs before small batch verification. Failed checks conditionally release the lease with a five-minute delay. Keep historical jobs and API keys untouched. Scheduler and actual throughput remain unverified.

Two new regression cases failed before the recovery fix. All 10 completion tests passed afterwards. Live and browser checks passed. Both type checks, security, lint, build, 764 app and 21 script tests passed (9 skipped).

## 2027-01-01 · v-20270101-1327-google-drive-consent

Released 1848f1a71dece0df5c1e1124876c281101b973a4 on cloudflare-live at https://evermind.pages.dev. Google Drive uses isolated Google OAuth PKCE, a same-owner check and a Drive API probe. Agent tools list app-authorized files and create folders. Access expires and requires reconnect. External connector admin gate remains. Real user consent and Google project API enablement remain unverified.

Local and deployed WebKit fixtures verified both entry points. Local fixtures also verified both Drive entries, callback, session isolation, cancellation and account mismatch. Live and browser checks passed. Both type checks, security, lint, build, 758 app and 21 script tests passed (9 skipped).

## 2027-01-01 · Phase 0 Mining Pause Gate, Model 404 Fix & Stale Queue Cleanup (`cloudflare-live`, `v-20270101-0802-mining-pause-model404-fix-v2`)

- P0-M1: Enforced `public.mining_control` (`supabaseAdmin`, fail-closed) in `runNextChunk()` + `getMiningControlGate` (`src/lib/mining-jobs.functions.ts`) and `<MiningAutoResume />` (`src/components/mining-auto-resume.tsx`, preserving `useMiningProgress()` + `document.hidden`), plus exponential backoff (`1m→30m`, immediate `30m` on `model_unavailable`, `isQuotaMessage` excludes `model_unavailable`).
- P0-M2: Added `SKIPPED_VIDEO_FALLBACK_MODELS` (`gemini-2.5-flash`), 1-hour `MODEL_404_BREAKER_OPEN_MS`, `classifyVideoMiningError`, fail-closed `available()` catalog check, and model-named `raiseForGemini(res, model)` preserving primary `503`/`429` over fallback `404`.
- P0-M3: Checked local drives (no backup JSON present), confirmed `0` duplicates against `done` jobs, and marked the 230 stale `2026-11-21` jobs `stopped` (`done: 500`, `stopped: 232`, `abandoned: 14`; `11,000` `mind_vaults` and `15` `gemini` keys untouched). `public.mining_control.mining_paused` remains `true`.

## 2027-01-01 · v-20270101-0732-connector-marketplace

Released 9099f8826f83475916c0373ef84820218d652fbb on cloudflare-live at https://evermind.pages.dev. Connector marketplace groups 29 listings over 14 transport presets. Saved connections remain separate. Vendor OAuth is still external. Local WebKit desktop and phone fixtures checked search, filtering, dialog dismissal, no writes, icons and layout.

Both type checks, security scan, build, logic lint, 749 app and 21 script tests passed (9 skipped). Live and browser passed.

## 2027-01-01 · v-20270101-0720-council-workspace-ui

Released 5a87010b3cec7a4f2ded8d0f2ab571452d088279 on cloudflare-live at https://evermind.pages.dev. Shared desktop Council navigation, compact workspace bars and desktop Create progress panel. Mobile retains the dock outside Council and its own Council drawer.

Type checks, build, security, logic lint, 747 app and 21 script tests passed (9 skipped). Live and browser passed. Local WebKit fixtures checked route transitions, 216/64px navigation, 272px agents panel and mobile drawer. Native devices were not tested.

## 2027-01-01 · v-20270101-0709-chat-notifications-connectors

Released 9b7b741626cb7aced0bb57daf2b0a9c9a7790fd1 on cloudflare-live at https://evermind.pages.dev. Room receipts no longer reload membership, new inserts update locally, and filters simplify chat and alerts. Background observers read progress only. Studio scopes source reads. Six additional MCP templates need an authorized bridge. No native vendor OAuth added.

Types, logic lint, security scan, build, 747 app and 21 script tests passed (9 skipped). Live and browser checks passed. Desktop and phone WebKit fixtures checked composer, alert filter and Drive setup. Ten concurrent public health calls returned 200 with DB reachable in 379–1060 ms. Next measure signed-in load in staging and monitor vault query timeouts.

## 2027-01-01 · v-20270101-0654-quick-create

Released f246110ad3dbdec7d51f32b5100109e75df9fa3b to https://evermind.pages.dev on cloudflare-live. Create combines one YouTube video, upload, recording and progress. The default uses My Studio or the sole persona and a private Create · Drafts project. Advanced settings expose destination overrides and the original studio. Existing /mining links redirect to /creator#progress. Native media extraction needs the tab open.

Both type checks, security scan, logic lint, build, 746 app tests and 21 script tests passed. Live and browser checks passed using WebKit and Chromium. Deployed Create was checked at 1440px and 390px with intercepted requests and synthetic accounts. No live private writes or paid generation were tested.


## 2026-12-31 · v-20261231-0829-desktop-workspaces

Released 85ec95c88b636f0a951464f477d5f12c023b3b3e to https://evermind.pages.dev on cloudflare-live.

- Desktop routes share .workspace-page and --workspace-gap from 64rem. Use adaptive grids, video list mode, unique desktop discovery chips, project galleries, a notification drawer and separate Studio, mining and assistant controls. Preserve mobile navigation, slides and feed players. No credentials, data, API routes, mining or model changes.
- Initialize the API Manager countdown after mount and handle unavailable usage responses. Both TypeScript checks, Pages build and security scan passed. Logic lint reported 0 errors and 111 warnings. Source tests passed 744 with 8 skipped. Script tests passed 21 with 1 skipped. Two Codex reviewers advised on layout. Claude, Antigravity and NVIDIA were unavailable.
- Pages matched the tag. verify:live and verify:browser passed with Chromium mobile profiles. Public discovery showed 3, 4 and 5 columns at 1024, 1440 and 2048 px. Member checks used isolated data including Mongolian UI. Ten of eleven local mobile captures matched the prior build. API Manager used a different failure fixture and rendered the page after repair. YouTube image access failed in QA, so visual checks used sample covers. Parallel browser runs exceeded readiness and playback deadlines. Both mobile profiles passed independently. Public project reads returned 403 when the QA harness stripped browser context. Forwarding the browser's original same-origin metadata restored HTTP 200 and confirmed a 24-item gallery with 3, 4 and 5 desktop columns and a mobile carousel. Native devices, real YouTube playback and private signed media remain unverified.

## 2026-12-31 · v-20261231-0752-desktop-feed

Released 6ed1536f3e5257ea556e7c887baedcb7e2154ce4 to https://evermind.pages.dev on cloudflare-live.

- Match desktop shell spacing and navigation using --workspace-rail. Use icons at 1024–1199 px, full labels from 1200 px and the existing bottom dock below 1024 px.
- Keep desktop controls below the video, Mind actions and upcoming items in their own panel, and the captions popover within the fullscreen player. Reuse the feed window and player state. No database, key, mining or provider changes.
- Both TypeScript checks, Pages build and security scan passed. Logic lint had 0 errors and 111 warnings. Source tests passed 743 with 8 skipped. Script tests passed 21 with 1 skipped. Astra performed local review because Antigravity was unavailable.
- Pages health matched the tag. verify:live and verify:browser passed with Chromium device profiles. Tested desktop layouts from 520 to 2048 px including Mongolian. Used synthetic accounts, WebM and a simulated embed for player interaction tests. Native devices, real YouTube playback and private signed media remain unverified.

## 2026-12-30 · v-20261230-0944-guest-privacy-council

Released f19c3c5345f167d849d3bd3b1518fad939212613 to https://evermind.pages.dev on cloudflare-live.

- Guests see sign-in with a return path in Profile and Mining. Guard restored Studio steps, show cancellation only for eligible jobs and explain private storage and Gemini uploads before file selection. Search favors matching title words within the loaded results.
- Council defaults to ready NVIDIA alone. Show recipients and a Claude cost notice. Require explicit selection or mention for Claude, including synthesis eligibility. No provider calls, credential changes, schema changes or production mining writes in QA.
- Both TypeScript checks, Pages build and security scan passed. Logic lint had 0 errors and 111 warnings. Source tests passed 741 with 8 skipped. Script tests passed 21 with 1 skipped. Astra ran local checks without an external Claude or Antigravity review.
- Health matched the release SHA. An initial Safari profile run reported 13 console errors without 5xx responses. The cause remains unconfirmed. Separate verify:live and verify:browser runs passed with zero console or server errors and zero overflow on both Chromium mobile profiles.
- Six role checks passed locally and again against deployed UI assets. Guest used public reads. Member and founder used isolated fixtures. Playback controls passed with synthetic media only. Real devices, YouTube, private streams and paid inference remain unverified in this release.

## 2026-12-30 · v-20261230-0607-nvidia-workerd-fetch

Released 20786f2d42bcb2ac3ad3a4b499a10e4cd2c18bb7 to https://evermind.pages.dev on cloudflare-live.

- Call the injected NVIDIA fetch function directly in performSingleNvidiaRequest. A regression test covers both the diagnostic and Council chat. No schema, environment, BYOK or mining changes.
- Both TypeScript checks, security scan, Pages build, verify:live and verify:browser passed. Lint reported 0 errors and 111 warnings. Source tests passed 739 with 8 skipped. Script tests passed 21 with 1 skipped. Mobile checks used emulation.
- Health matched the release and the database was reachable. The signed-in NVIDIA diagnostic returned HTTP 200 with final content in 600 ms. One NVIDIA-only mention returned NVIDIA_OK on nvidia/nemotron-3.5-super-vl-120b-a12b. Legacy Ultra remapping remained active. No Claude calls.
- Live checks covered the primary success path only. Rate limiting, negative caching and fallback behavior were unchanged and were not exercised against the live provider.

## 2026-12-23 · v-20261223-1059-founder-council-claude-bridge

Released 151cddec276b77ec8c53c80dd83449b5e32d1d01 to https://evermind.pages.dev on cloudflare-live.

Applied 0084 through SQL Editor and verified its schema separately. The Edge Function council-claude is active. Its ANTHROPIC_API_KEY was absent in the dashboard. Existing BYOK is enabled. Read docs/COUNCIL_BRIDGE.md before starting a PC runner. Never use a service key for the runner.

CI, type checks, Pages build, logic lint (111 warnings), security scan, 707 app tests and 21 script tests passed. Nine tests skipped. Verified 403 on the five unsigned Council API operations and 401 from the unauthenticated Edge gateway. Tested RLS and task transitions in a disposable PostgreSQL database. Mocked sessions on deployed Chromium assets covered anonymous, unverified, nonfounder and founder desktop/mobile views. verify:live passed. verify:browser initially reported a script 404 and passed on retry. No paid generation, real founder session, external reviewer, hardware media test or agent push was exercised.

## 2026-12-22 · v-20261222-1710-supabase-stability-safari-home-fix

Released 733014b9a75d3af77986d5583a9d3282a42554c0 to https://evermind.pages.dev on cloudflare-live. Health uses a one-row HEAD with one transient retry and a 22s overall budget. Queue observers share owner-scoped job reads, reconcile imported completions every five minutes and skip idle lane queries. No database mutations or configuration changes. Supabase logs included statement cancellations (57014) and pool acquisition timeouts (PGRST003). Queue pressure was substantial but failures occurred without polls as well.

On this SHA five health requests initially timed out with 503. After upstream recovery the next five uncached calls returned 200 with dbReachable true (14532, 3720, 1744, 1274, 661 ms end to end). Five anonymous Council requests returned 401. VERIFY_WEBKIT=1 verify:live and verify:browser passed on retry with real REST responses. Home ready in 5439 ms on WebKit and 3775 ms on Android Chromium in the browser run. Council layout passed with synthetic session and intercepted replies. Physical Safari and authenticated founder API unverified. Type checks, logic lint, security scan, build, 701 app tests and 21 script tests passed. Monitor sustained database latency beyond this sample.


## 2026-12-22 · v-20261222-1646-astra-council-wide-safari-fix

Released 7d1526fa0497fd7cb685d0219f3918906c7d620d on cloudflare-live at https://evermind.pages.dev. GET reads scoped provider metadata with no catalog lookup. History, minds and connectors have independent deadlines. The founder check remains mandatory. WebKit on deployed assets with a synthetic session and intercepted Council replies verified HTTP 502 handling, retry, four ready agents, desktop 272/848/320 widths, drawers and 16px input at 390px. Anonymous Council GET returned 401. No authenticated live founder session or physical Apple device was available. Historical upstream cause remains unconfirmed.

Type checks, logic lint, security scan, build and 694 app tests passed (8 skipped). Script tests passed (21, one skipped). Site smoke checks failed on feed network timeouts to Supabase. Public health fluctuated between 503 and 200. No database or credential changes.

## 2026-12-22 · Council Desktop Command Center, Non-Blocking Load & Flagship Models (`cloudflare-live`, `v-20261222-1632-council-desktop-ui-hang-fix`)

- Applied `0083_founder_council_tasks.sql` live on Supabase `mkkrcfiyckjgxqfuexqu` (`council_tasks` + RLS + `is_council_founder()` + restrictive `chat_messages` verified). Upserted founder `user_ai_keys` BYOK rows (`anthropic`: `claude-opus-5-6`, `monthly_limit_usd = 100`; `nvidia`: `nvidia/nemotron-3-ultra-550b-a55b`) without touching 15 `gemini` keys or 7 `user_ai_roles` rows.
- Fixed `Loading AI Council...` hang (`1800ms` catalog race + `2500ms` fetch timeout + `10s` client `AbortController` + `Retry` + `hasLoadedWorkspace` gating against false `0/5 Ready` flash).
- Hid `BottomNav`, `ChatHeads`, and `lg:pl-60` on `/chats/council` (`src/routes/__root.tsx`) and rebuilt `src/routes/chats.council.tsx` into a full-viewport `h-dvh overflow-hidden flex flex-col` Desktop Command Center with zero top clipping, untruncated 5-agent row + active model IDs, and auto-growing bottom composer.
- Flagship-first ranking helpers added (`rankAnthropicCouncilModels`, `rankNvidiaCouncilModels`, `rankGeminiCouncilModels` with `neon`/`ultra`/`carbon`/`pro` priority). Live benchmarks: `claude-opus-5-6` 200 (883ms), `nvidia/nemotron-3-ultra-550b-a55b` 200 (4469ms), `nvidia/nemotron-3.5-super-vl-120b-a12b` 200 (2052ms), `moonshotai/kimi-k3.1-pro` timeout (>20s).
- Verification: `tsc --noEmit` (0 errors), `lint:logic` (0 errors, 111 warnings), `security-scan.mjs` (0 critical, 0 warnings), `bun test src/` (693 pass, 8 skip, 0 fail), `bun run build` (1.77s).

## 2026-12-22 · Council Agents, Models Upgrade & UI Fixes (`cloudflare-live`, `v-20261222-1414-council-agents-models-fix`)

- Audited `0079_connectors_and_agent_runs.sql`, `0083_founder_council_tasks.sql` (not yet applied on live Supabase `mkkrcfiyckjgxqfuexqu`), `scripts/orchestrator/*`, `scripts/council-bridge.ts`, `/api/connectors`, `/api/agent-run`, `/api/ai-council`, and `/api/council-tasks`.
- Configured `.env.local` (gitignored) and live-pinged both `NVIDIA_API_KEY` (HTTP 200 on `nvidia/nemotron-3.5-lightning-30b-a3b`, 33 models listed) and `ANTHROPIC_API_KEY` (HTTP 200 on `claude-sonnet-4-6`, `anthropic-version: 2026-10-21`). `wrangler` is unauthenticated locally (`wrangler login` required to set Pages Production Secrets).
- Upgraded `Gemini` and `Antigravity` away from hardcoded `gemini-3.1-flash-lite` via live `/v1beta/models` ranking + fallback, added per-seat model selectors & Antigravity `Direct`/`Local Bridge` mode, raised NVIDIA Council token floor to `1600`, fixed `@mention` filtering against stray `Add key` cards, updated `claudeSecretNeeded` copy to Cloudflare Pages Secrets, fixed provider grammar (`an Anthropic`, `an OpenAI`, `an NVIDIA`), prevented `ChatGPT / Astra` truncation, and handled missing `council_tasks` gracefully.
- Verification: `tsc --noEmit` (0 errors; `scripts/backup-stream.ts` pre-existing `stream-json`), `lint:logic` (0 errors, 111 warnings), `security-scan.mjs` (0 critical, 0 warnings), `bun test src/` (691 pass, 8 skip, 0 fail), `bun run build` (1.37s).

## 2026-12-22 · v-20261222-0513-copy-lovable-mining

Deployed e15161c162aaebf48ac82c69ef098f2f63a92f10 to https://evermind.pages.dev.

CI passed. Local checks passed with 680 app and 21 script tests, 9 skipped, 111 lint warnings and no scan findings. Pages health, anonymous mining GET and both emulated mobile profiles passed. A synthetic queue exercised the built worker. Production aggregate reads showed no new mining calls or changes to the matched unfinished rows during the 111-second sample. The authenticated page can resume work on mount and was not opened. No manual SQL writes, real video calls, reference account access, hardware playback tests or external AI review. Keep completed results and checkpoint data intact.

## 2026-12-21 · v-20261221-1413-google-oauth-build

Deployed 8db954f10b504ff4e5c4ca38a0b644e8aa574f7b to https://evermind.pages.dev. CI, build, types, lint (111 warnings), security and live checks passed. Browser verification passed on rerun after a script 404 during deployment. 674 app tests and 21 scripts passed with 9 skips. Local Playwright with intercepted OAuth requests verified a single exchange, denial, session persistence and home redirect. Live mobile emulation confirmed the button and callback retry. Supabase external.google=false. Follow README Google setup when the three operator credentials are available. Real Google login, hardware and external worker review were unavailable.

## 2026-12-21 · v-20261221-1352-settings-language-vault-cleanup

Released 99d1d2ad57884dbf030c799bac12779067e47f8a on https://evermind.pages.dev. Profile → Settings owns language choice. Removed duplicate Vault shortcuts. Kept legacy routes and data. Ranking audit is in docs/PROJECT_MEMORY.md. CI, build, type checks, security, lint (111 warnings), 670 app tests and 18 script tests passed with 9 skipped. Live and browser checks passed. Anonymous Chromium iPhone 13 and Pixel 7 emulation verified language persistence. No authenticated data or native hardware checks.

## 2026-12-21 · v-20261221-1337-feed-layout-dots-controls

Released 99df9e18c8da7f12f43312befb8c023b0ecbab8c to https://evermind.pages.dev. This replaces the always-visible rail and Google button. Verified CI, production SHA and DB, both live checks, shared tap state and hidden disabled Google action. Local checks passed with 670 app tests, 18 script tests, 9 skipped, 111 lint warnings and zero security findings. Chromium emulation used simulated YouTube playback and a 12-episode fixture for caption layout, player controls and dot selection. Live anonymous checks excluded third-party media. Native hardware and independent worker review unavailable.

## 2026-12-21 · v-20261221-1311-astra-master-nvidia-ux

Released 0d3ccb9cd83e67908fe72ff93c97ba954c22f6f8 to https://evermind.pages.dev. CI, Pages build, lint (111 warnings), security scan, type checks, 669 app and 18 script tests passed with 9 skips. Both live checks passed in Chromium emulation. After 21 seconds both rails remained visible with transparent glyphs, no feed language selector and visible Google buttons on auth. Google sign-in needs Supabase provider enablement. No native device, private playback, external model or independent worker review was available. NVIDIA and Helium routing used mocked tests.

Astra alone orchestrates sequential tasks on cloudflare-live. Antigravity uses Helium ONLY. NVIDIA advice is optional. See AGENTS.md.
## 2026-12-21 · Mobile 16:9 Feed Layout Polish (`cloudflare-live`, `v-20261221-1242-feed-mobile-polish`)

Released commit `f4297e07735b32ebcbece5d0c39679fd7dafa586` (`v-20261221-1242-feed-mobile-polish`) to `cloudflare-live` and verified live on `https://evermind.pages.dev` (`dbReachable: true`). Consolidated landscape 16:9 mobile stacking (`FeedSafari`, `FeedAndroid`, `src/routes/index.tsx`), circular `rgba(0,0,0,0.45)` + blur rail backdrops (`social-bookmarks.tsx`), `episode-dots` right-rail clearance, and 6-icon `BottomNav` dock with top-right floating `<LanguageSelector>` on `/` (plus compact inline on `/profile`). Verified `lint:logic` (0 errors), `security-scan` (0 findings), `tsc --noEmit` (0 errors), `bun test src/` (667 pass, 8 skip, 0 fail), Pages `bun run build`, Playwright mobile screenshots (`390x664`, `412x839`, `360x800`), and live `verify-live.mjs` + `--browser-only` (0 errors, 0 overflows, 0 broken images). Native iOS Safari hardware remains unverified locally (Chromium device emulation used).

## 2026-12-20 · Super-Lovable baseline

Start with docs/PROJECT_MEMORY.md and docs/VERSION_LOG.md. The release tools are local until explicitly pushed. Verify the tagged SHA on Pages. Keep live credentials out of the checkout.


## 2026-12-20 · Independent Cloudflare branch

Only push cloudflare-live to the same remote branch. Base bc07b075 includes the v1 exporter. See README.md for the independent project setup, Pages cutover, SQL order, owner provisioning, quota and CLI usage. Do not apply historical Lovable release instructions here. Safari and Android use distinct views and CSS modules under src/components/feed. The Safari frame geometry comes from 5d1f7833. Landscape video uses a muted backdrop behind the centered frame.

Local verification covered Pages SSR, the public feed with local anon SQL results via a test transport, an interrupted and repeated import and a synthetic 1,499,309,875-byte file with 11,004 vaults on PostgreSQL. Storage and Pages API tests use fixtures. No user backup was accessed. Live Cloudflare settings, managed Supabase migrations, actual OAuth and transfer remain unverified without credentials and network access.

## 2026-12-20 · Custom AI addresses limited to active admins (security finding)

Deep scan flagged that any signed-in account could save a `custom` provider row in `user_ai_keys` and make the server send the saved key and prompt to any public HTTPS host (via `testAllAiRoles` → `testRoleKey` → `generateRoleTextOnce`). The owner had no question tool answer path, so the same decision as external connectors was applied: `canUseCustomAiEndpoint` (active, non-banned admin; fails closed) now gates save/update (`user-ai-keys.functions.ts`), listing, both `resolveUserAiKey` branches and `assignedUserAiKey`, and `generateRoleTextOnce` refuses a custom key unless the resolver set `customEndpointAllowed`. This also covers rows inserted directly through the Data API. Live data had zero `custom` keys (19 Gemini keys only), so nobody loses a working key. The "Custom" add option in the keys UI is unchanged; a non-admin gets the server message. If ordinary users must use custom addresses later, switch to a server-chosen host list instead. QA: `bunx tsc --noEmit` clean, 644 tests pass (new proof test in `byok-providers.test.ts`).

## 2026-12-19 · Temporary account backup export (`/export-backup`)

Owner asked for a one-click JSON backup of all mined data without changing the main UI or any data. Added the standalone page `src/routes/export-backup.tsx` (not linked from navigation), the bearer-authenticated route `src/routes/api/export-backup.ts`, the shared table list `src/lib/backup-export.ts` and the service-role reader `src/lib/backup-export.server.ts`. Every query is filtered by the verified caller's id; pages are keyset-ordered by primary key and read until an empty page, with page size adapting to payload bytes. Storage files under the caller's folders are listed recursively and exported as 7-day signed links. `user_ai_keys`, `user_connectors` and payment tables are excluded on purpose, and `robot_packages.deploy_token`, `mining_jobs.ai_credential` and `agent_runs.lease_token` are omitted. QA: 642 tests pass. Browser download checked using short-page test responses (33 tables, 66 rows, valid JSON); incomplete counts withhold the file and anonymous requests return 401. Real-account browser run traversed all 11,004 vaults and 1,638 versions, but the preview server restarted during usage-history export, so a complete real-account download is not confirmed. Strengthened per-request timeout/retries after that interruption. Real storage checks found four native files and six account-owned room files; signed download links returned 200. No data writes.

Review follow-up: require both before/after exact counts to equal the exported total; include optional legacy `user_media` in discovery, skipping only confirmed bucket absence. Existing bucket listing/signing failures still abort. Tests: 643 pass, browser short-page download and mismatch rejection pass, real absent legacy bucket returns an empty list, build OK. Full real-account download remains unconfirmed as above.

The feature is read-only and temporary: remove these four files plus `backup-export.test.ts` when the owner no longer needs it.

## 2026-12-19 · Lovable Cloud recovery

The owner requested one history-preserving recovery commit directly on main. The original head 5aa7d961 is saved on backup/pre-recovery-2026-12-19. PR #3 was never in that head. Its separate mobile implementation remains on codex/split-mobile-feed at 74918856. Keep Pages and Android experiments off production until a separate review. Reassess PR #3 against this base before considering it again.

Restored 5d1f7833, the parent of the shared mobile overhaul, including Lovable Auth, feed reads and the official Vite integration. Preserved the active admin restriction for external connectors. The public environment defaults belong to koprmchwjjhgtyrqslaj. Vite aliases inherit the public server values, with explicit environment values taking priority. Never add secret bindings to this file. Plain builds write dist/server/index.mjs and dist/client just like Lovable. The single mobile UI retains the original frame geometry, transparent buttons and an untruncated Comment label.

TypeScript passed. Bun reported 632 passed and six database-dependent skips. Clean npm run build and a separate clean install and build with LOVABLE_SANDBOX=1 passed. The historical source still has Prettier and ESLint findings, including six non-formatting diagnostics. Avoid mass reformatting during recovery.

Chromium on local Wrangler used the real public Lovable backend. Two HTTP 200 video reads returned 200 rows each. After deduplication Home rendered 374 cards on desktop and the iPhone-sized profile. Both providers targeted the local /~oauth/initiate route, stopping before external login. Native Safari, authenticated sessions and live publishing remain unverified. The network denied requests to ever-mind.dev and the YouTube iframe API.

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
- UI (`[hydrogen]`): Pinned non-deletable **"Evermind Assistant" / "Evermind Туслах" / "Evermind 어시스턴트"** hub at the very top of `src/routes/chats.index.tsx`; built dedicated `/chats/assistant` (`src/routes/chats.assistant.tsx` + `src/lib/assistant-hub.ts`) with 0–4 Mind Picker, Chat / Autonomous Task switch, Quick Playbooks (including *"Summarize my recent chats"*), Execution Timeline, Recent Runs drawer, and enriched `targetRoomTitle` + `draftMessage` Approve/Reject cards in `src/components/agent-runner.tsx`; cleaned up `src/routes/chats.$roomId.tsx` (replaced embedded `ChatModes` panel with subtle `/chats/assistant` shortcut while keeping `talk-to-mind-modal.tsx` intact). Added `src/lib/assistant-hub.test.ts` and updated `src/components/agent-runner.test.ts`.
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

## 2026-12-20 · Super-Lovable v2

Read the leading v2 section in AGENTS.md and docs/LESSONS_LEARNED.md first. Release 81ae93d3 passed SHA-pinned live QA and both mobile profiles. Use npm run version:status for the canonical version. The receipt commit skips deployment.

## 2026-12-21 · Private QA

d65a0a78 passed real temporary-user and signed WebM playback tests. Cleanup verified. See the release log and memory for scope. Catalog comparison still needs SUPABASE_ACCESS_TOKEN through secure environment injection. Do not replay migration histories.

## 2026-12-21 — Studio release

Read docs/PRODUCT_ROADMAP.md and docs/CONNECTORS_ARCHITECTURE.md. v-20261221-0411-multi-agent-studio passed CI and both live gates. Run npm run agents:status first. Provider calls were mocked and the bridges tested in dry mode. Phase 1 remains queued.

## 2026-12-21 — Claude budget

Read the cost policy before dispatch. The release passed both live gates. Provider validation remains pending credentials.

## 2026-12-21 — Phase 1

EV-001 through EV-003 verified within the scope in PROJECT_MEMORY. Worker credentials unavailable. Phase 2 remains planned.

## 2026-12-21 — Phase 2

EV-004 through EV-006 implemented, built, tested (`v-20261221-0443-evermind-v2-phase2`, commit `caa2fec9`), and live-verified on `https://evermind.pages.dev`. External Claude API key remained unconfigured in `.env.local` (`cloud: false`, 0 tokens spent). Phase 3 (`EV-007`, `EV-008`) remains queued.

## 2026-12-21 — Phase 3 (Evermind v2 8/8 Verified)

EV-007 and EV-008 implemented, built, tested (`v-20261221-0455-evermind-v2-phase3`, commit `c04bdb84`), and live-verified on `https://evermind.pages.dev` (`Server-Timing` + `X-Health-Probe`, `lint:logic` 0 errors in CI). All 8 roadmap items (`EV-001` through `EV-008`) are now Verified.

## 2026-12-21 — EV-009 AI Council

Evermind AI Council shipped at `/chats/council` and `/api/ai-council` (`v-20261221-0503-evermind-v2-ev009`, commit `8259c9cc`), live-verified on `https://evermind.pages.dev` (401 unauthenticated API, 200 SSR room). Reuses `chat_messages` (`council:hub`), BYOK keys, and `EV-005` ranked Mind context with zero DB migrations.

## 2026-12-22 — Founder Council Command Center & Local Bridge

Locked Council Room strictly to verified `bayasaa61@gmail.com` (UI + API 403 + `0083_founder_council_tasks.sql` RLS), connected Claude env secret fallback (`claude-sonnet-4-6` / `claude-opus-4-6`), added `debate` mode (`Architect -> Critic -> Builder`) with `Approve & Run` -> `council_tasks`, and shipped `scripts/council-bridge.ts` (`bun run council:bridge`). Tag `v-20261222-0537-founder-council-claude-bridge` (`f3ad5bd3`) live-verified on `https://evermind.pages.dev`. Operator must apply `0083_founder_council_tasks.sql` and configure `ANTHROPIC_API_KEY`.

## 2026-12-22 — Council AI API Audit (`@claude` & `@nvidia`)

Unified Anthropic adapters on `2026-10-21` + `claude-sonnet-4-6`, switched Council secret lookups to `runtimeValue()` (`BYOK -> Pages runtime env -> process.env`) for both `ANTHROPIC_API_KEY` and `NVIDIA_API_KEY`, added `NVIDIA_MODEL` support, strict message alternation, timeouts, no-retry on `400`/`401`/`403`/`404`, and sanitized error types. Tag `v-20261222-0641-council-api-claude-nvidia` (`2e18c1bd`) live-verified on `https://evermind.pages.dev`.

## 2027-01-01 — Phase 1 Batch 1 (`114502a9`)

- Shipped `v-20270101-0817-phase1-reels-team-fixes` (`7fb95d0a`) + `v-20270101-0822-phase1-team-tray-mobile-fix` (`114502a9bb34c579c20bdbb6826cb069059707c3`) live on `https://evermind.pages.dev`.
- Reels `Add to Team` (`src/lib/team-tray.ts`, max 3 Minds) + `TalkToMindModal` button -> `/chats/assistant?mindId=` / `?mindIds=`. Mobile `/` dock clearance `10.02px` (`390x844`, `375x667`), mobile Team tray docked above `<Viewport>` (`0px` overlap with `"For you"` / `Prev` / `Next`), `#project` ellipsis fixed, `1280x800` `"Comment"` single-line fixed, `/settings?panel=connectors` 0 401 toast + `Admin only` notice, `ai-council.ts` `Cloudflare Pages Secrets` copy updated.
- Verification: `tsc` 0, `lint:logic` 0 errors / 113 warnings, `security:scan` 0 critical / 0 warnings, `bun test src/` 756 pass / 8 skip / 0 fail, `build` 1.21s, live browser unauthenticated 0 overflow / 0 console errors across `1440x900`, `1280x800`, `390x844`, `375x667`.
- Next (Batch 2): apply `0085_council_bridge_heartbeat.sql`, clean founder `user_ai_keys` `nvidia` model row (`nemotron-3.5-super-vl-120b-a12b`), fix narrow `FeedDesktop` YouTube `<iframe>` visual stacking over header (`y=54`), and run signed-in Demo flow on Josh Tried Coding (`71620b5a-...`, 1,082 vaults).
