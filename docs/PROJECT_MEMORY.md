# Evermind project memory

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

- Council access requires the verified founder account and current Supabase session. The caller's JWT scopes chat and task data. Supabase project mkkrcfiyckjgxqfuexqu already had 0083. Applied 0084 via Dashboard SQL Editor after connector timeouts, outside the migration ledger. Do not run it again. Confirmed the claim RPC, restrictive policies and transition trigger. No mined data changes.
- The council-claude Edge Function is active with JWT verification. No ANTHROPIC_API_KEY was listed in Edge Secrets. A founder Anthropic BYOK entry was enabled. CLAUDE_COUNCIL_MODEL overrides the Edge default. Read docs/COUNCIL_BRIDGE.md for COUNCIL_ACCESS_TOKEN, COUNCIL_AGENT, the Docker checks and the restricted source paths.
- Production authorization denials, the deployed SHA and synthetic UI sessions were checked. Real founder calls and PC agent execution remain unverified.

## 2026-12-22 · v-20261222-1710-supabase-stability-safari-home-fix

Released 733014b9a75d3af77986d5583a9d3282a42554c0 to https://evermind.pages.dev on cloudflare-live. Health uses a one-row HEAD with one transient retry and a 22s overall budget. Queue observers share owner-scoped job reads, reconcile imported completions every five minutes and skip idle lane queries. No database mutations or configuration changes. Supabase logs included statement cancellations (57014) and pool acquisition timeouts (PGRST003). Queue pressure was substantial but failures occurred without polls as well.

On this SHA five health requests initially timed out with 503. After upstream recovery the next five uncached calls returned 200 with dbReachable true (14532, 3720, 1744, 1274, 661 ms end to end). Five anonymous Council requests returned 401. VERIFY_WEBKIT=1 verify:live and verify:browser passed on retry with real REST responses. Home ready in 5439 ms on WebKit and 3775 ms on Android Chromium in the browser run. Council layout passed with synthetic session and intercepted replies. Physical Safari and authenticated founder API unverified. Type checks, logic lint, security scan, build, 701 app tests and 21 script tests passed. Monitor sustained database latency beyond this sample.


## 2026-12-22 · v-20261222-1646-astra-council-wide-safari-fix

Released 7d1526fa0497fd7cb685d0219f3918906c7d620d on cloudflare-live at https://evermind.pages.dev. GET reads scoped provider metadata with no catalog lookup. History, minds and connectors have independent deadlines. The founder check remains mandatory. WebKit on deployed assets with a synthetic session and intercepted Council replies verified HTTP 502 handling, retry, four ready agents, desktop 272/848/320 widths, drawers and 16px input at 390px. Anonymous Council GET returned 401. No authenticated live founder session or physical Apple device was available. Historical upstream cause remains unconfirmed.

Type checks, logic lint, security scan, build and 694 app tests passed (8 skipped). Script tests passed (21, one skipped). Site smoke checks failed on feed network timeouts to Supabase. Public health fluctuated between 503 and 200. No database or credential changes.


## 2026-12-22 · v-20261222-0513-copy-lovable-mining

Deployed e15161c162aaebf48ac82c69ef098f2f63a92f10 to https://evermind.pages.dev.

- Pages and the read-only reference use different Supabase projects. The reference already used the same queue, checkpoint archive, video model order and worker route. Keep the Pages project guard, PKCE and settings intact. No configuration variables changed.
- A completed Mind is evidence even when its job points to an older queue snapshot. Read by owner, project, persona, kind, exact source URL, mined status and result. List polling is read-only. Workers link under a timestamp lease, leaving stored parts intact. Explicit repair stays separate from automatic maintenance.
- Keep the free video chain bounded. Consult the credential's generateContent catalog on congestion and preserve the primary error if the fallback is missing. No extra model was introduced.
- No production data migration was run. Shared private history and authenticated monitor parity remain unverified.

## Scope and preferences

Work on cloudflare-live only. Never modify main, ever-mind.dev, DNS, Lovable or the legacy backend. Compare the reference site only by anonymous public reads when authorized. Report in Mongolian, consolidate evidence, distinguish live checks from fixtures, and never echo or write credentials to disk, logs, documentation, commits or screenshots. Keep deployments isolated to evermind.pages.dev and Supabase mkkrcfiyckjgxqfuexqu. Read VERSION_LOG.md for release identifiers. See README.md for restore order and .agents/memory for historical domain decisions.

## Runtime and ownership

- Bun frozen lock, Node 24, React, TanStack Start file routes under src/routes, Vite, Tailwind, Nitro Cloudflare Pages preset, dist, node compatibility. Git integration deploys cloudflare-live to the evermind production project. Preview deployments disabled. PUBLIC_ORIGIN belongs in wrangler.toml so deployment preserves canonical forwarded headers.
- src/server.ts handles forwarding and rate limits. Keep generated MCP and route tree files intact. Health uses the server admin client to probe projects within 2.5 seconds. The build embeds the Pages SHA. Both client and server validate the destination in src/supabase-project.ts.
- Email auth uses /auth with next. Site URL is the Pages origin. Keep redirects for /** and /auth**. OAuth consent needs an authorization ID. The last authorized inspection found Google and Apple disabled. Supabase Auth manages provider settings. Never expose privileged keys to Vite.
- Supabase migrations precede Drizzle migrations through 0082, then supabase/cloudflare/after-drizzle.sql. Reconcile catalog evidence before applying SQL. Leave drizzle/schema.ts empty. Regenerate src/integrations/supabase/types.ts after migrations. Never reset a live database. Prior checks found 30 Supabase migrations, 83 Drizzle files with partial ledger coverage, 51 public tables with RLS and 137 expected policy names. Earlier repairs applied missing storage policies and table grants. These counts do not prove identical definitions. The previous Management API token was rejected. Anonymous projection checks reached 43 tables, with eight protected.
- Private buckets are creator-videos, user-media, room-media and legacy user_media. Avatars are public. Preserve owner-bound signed playback, original paths and privacy. The legacy bucket uses project defaults for MIME and size. A previous sample contained 732 published YouTube rows, no legacy pointers. Account backup import is opt-in and requires owner mapping and trusted source files. Check missing parents and object sizes first. Never assume IDs, user sessions or credentials transfer.
- /api/agent-run and /api/connectors use authenticated, owner-scoped user_connectors, agent_runs and agent_run_steps. Server provider resolution is in user-ai.server.ts and ai-roles.functions.ts via user_ai_keys and user_ai_roles. Keep chat, assistant and translate separate from mine, mine_write and core_brain. No general Pages AI provider key is required. Architect write actions require explicit user actions. Retired payout handler never pays. Mining needs a separate authorized scheduler.
- src/routes/index.tsx owns the feed player and its state. src/components/feed/FeedSafari.tsx and FeedAndroid.tsx have separate CSS modules and share feed-view.ts props with FeedDesktop. Preserve active-only YouTube playback, native video signing, landscape backdrop, creator sequence, gestures and caption controls. Chromium device emulation exercises layout selection. It cannot certify native WebKit, protected playback or decoder behavior.

## Variable inventory (names only)

- Pages server secrets and bindings: SUPABASE_URL, SUPABASE_PUBLISHABLE_KEY, SUPABASE_SERVICE_ROLE_KEY, PUBLIC_ORIGIN.
- Build and platform: VITE_SUPABASE_URL, VITE_SUPABASE_PUBLISHABLE_KEY, CF_PAGES_BRANCH, CF_PAGES_COMMIT_SHA, NITRO_PRESET. SSR is a Vite flag. SUPABASE_PROJECT_ID and VITE_SUPABASE_PROJECT_ID appear in the example only.
- Schedules: CRON_SECRET or MINING_CRON_SECRET for mining. PAYOUT_CRON_SECRET and PAYOUT_CRON_SECRET_PREVIOUS only for retired schedule compatibility. No schedule secrets were present during the baseline audit. Missing authorization is denied.
- Operator tooling only: SUPABASE_ACCESS_TOKEN, CLOUDFLARE_ACCOUNT_ID, CLOUDFLARE_API_TOKEN, DATABASE_URL, IMPORT_OWNER_EMAIL, CHROMIUM_PATH. Keep privileged management credentials outside Pages. Supabase provider configuration uses external_google_client_id, external_google_secret, external_apple_client_id and external_apple_secret.

## Release and recovery

1. Use a clean cloudflare-live checkout and Node 24. Install with bun install --frozen-lockfile. Use installed Chromium or run bunx playwright-core install chromium. Run npm run typecheck, bun test src/, node --test scripts/*.test.*, scoped ESLint and npm run build with the Pages preset. Existing repo-wide lint debt is mostly formatting. Never format unrelated files.
2. Update memory, commit reviewed files and annotate the commit with git tag -a v-YYYYMMDD-HHMM-short-slug -m "Public summary" using UTC. Push the branch and that tag only. Check Pages production success and the canonical commit. Run npm run verify:live -- FULL_SHA. Without a SHA the smoke test checks the current deployment. Anonymous browser traffic is limited to the Pages site and target project. Third-party embeds, authenticated sessions, signed media and paid AI need separate authorized checks.
3. Run npm run version:log -- TAG DEPLOYMENT_URL "Summary" "Second bullet" and npm run version:list. Commit the receipt with a [skip ci] prefix to avoid a redundant Pages deployment. Keep the exact deployed SHA in the log. Never put credentials into arguments.
4. Run npm run version:rollback -- TAG_OR_SHA in a clean checkout. It verifies ancestry, restores the target Git tree, makes a new commit and annotated tag, and prints the forward SHA. It does not push, reset history, change data or restore environment configuration. Review and repeat the release gates before publishing. Re-run with the forward SHA to return. Snapshot logs reflect their own date. Recover later receipts from Git history. If restoring a pre-tooling snapshot, use git show BASELINE_TAG:scripts/version.mjs piped to node --input-type=module - rollback FORWARD_SHA. Environment file changes require separate review.

## Baseline verification on 2026-12-20 UTC

Production 3667284f passed typecheck, build and the SHA-pinned live check after propagation. A first check saw a different SHA. Recheck the canonical deployment and wait for propagation before diagnosing a failed release. PUBLIC_ORIGIN persisted alongside all five Supabase bindings. The 29 unauthenticated method checks across 23 API routes yielded six successes, 22 authentication denials and one invalid package identifier response. No server errors were observed. Of 32 public GET route comparisons, only bare /oauth/consent differed (reference 404, Pages 307). Preserve the authorization flow. Dummy IDs test routing, not access to real records. Native playback, personal data parity and provider calls remain unverified. Public Auth settings confirmed email enabled and Google and Apple disabled. No Supabase changes were made in this release.

## Super-Lovable v2 — 2026-12-20 UTC

Release v-20261220-1321-super-lovable-v2, commit 81ae93d33a0f12f520fc13f7128ed38d7d7f4980, deployed at https://db6268fe.evermind.pages.dev and verified on the canonical production origin.

Read docs/LESSONS_LEARNED.md with the memory and release log before work. [CHAT] and [PLAN] are read-only, including memory files. [PLAN] requires approval. [BUILD] is the default. [GOAL] iterates to verified acceptance or a genuine blocker. Preserve both mobile UIs and expose typed agent actions with the same authorization and consent boundaries as the UI.

- npm run security:scan checks credentials by pattern, route guard structure per method, including the assistant handler factory and cron, and RLS enablement in Supabase migrations. CI runs it too. Static checks do not prove live policy behavior. Add tests for new guard shapes and review all warnings.
- npm run verify:browser uses the existing Playwright Chromium dependency and two mobile profiles. It checks the home feed stage and controls, email form, JS/CSS and page/network errors. No screenshots or storage state are retained. Third-party traffic and writes are blocked. Keep .qa-artifacts local. Run npm run verify:live with the SHA too.
- npm run version:status prints branch, annotated tag, last five receipts and live database health. Use Node 24 with Chromium available. No new credentials are required.

Typecheck, production build, 660 Bun tests, scoped lint, security scan and both live commands passed. Node scripts reported eight passes and one optional local database integration skip because TEST_LOCAL_POSTGRES was unset. No production schema or user data changes.

## Private QA — 2026-12-21 UTC

Release d65a0a78 verified on evermind.pages.dev. CRON_SECRET now exists as a protected production binding. No schedule was started. Missing, blank or duplicate authorization IDs receive 404 at the consent entry. A populated ID still reaches the consent application. The login submit button stays disabled until hydration.

The opt-in scripts/private-qa.mjs ran inside a SHA-scoped Pages build. The original build command was restored and checked. Keep this test outside HTTP routes and ordinary builds. It requires explicit authorization for temporary account and object creation and cleanup. The test confirmed 51 live table projections from 537 typed columns including eight restricted tables, confirmed email/password Auth and session identity, GET access to agent-run, assistant-chat and connectors, and private user_media playback in Chromium on the Pages origin. Upload used the admin import role and signing used the owner's session. Both temporary accounts and objects from two attempts were removed. The latest run passed. Raw catalog reconciliation of RPCs, triggers and policies remains blocked by a rejected Management API credential. No schema writes were made.

## Better Lovable v3 — 2026-12-21 UTC

v-20261221-0411-multi-agent-studio at f4430a218767daf37404a07dc1b8a063b7128eeb deployed to https://85bb3bb5.evermind.pages.dev and verified on the production origin. Read DESIGN_SYSTEM, PRODUCT_ROADMAP and CONNECTORS_ARCHITECTURE. Astra retains release authority. The next phase is planned, not executed. Four mirrored skills, advisory scripts and MCP stdio dry calls passed. Developer runtime names only — GEMINI_API_KEY, ANTHROPIC_API_KEY, optional GEMINI_MODEL, CLAUDE_MODEL, CLAUDE_CODE_OAUTH_TOKEN, GITHUB_TOKEN, SUPABASE_ACCESS_TOKEN, CLOUDFLARE_API_TOKEN and BROWSER_CDP_ENDPOINT. Keep these off Pages. Neither local CLI nor paid provider nor external MCP sessions were available for live worker testing.

GitHub CI and Pages succeeded. Local typecheck, scoped lint, build, security scan (959 files and 23 API routes, zero findings), Bun (653 pass, 8 skip), Node (14 pass, 1 skip), SHA-pinned verify:live and verify:browser passed. Chromium iPhone and Pixel profiles showed zero overflow, in-scope image failures, console errors or 5xx. Home readiness 6701 and 6441 ms under the 20s smoke ceiling. These are proxy timings, not LCP. One external poster per home and realtime were excluded.

## Claude budget — 2026-12-21 UTC

v-20261221-0418-claude-budget at ef17f6567a7c0d751759c68ce1ec8ffd110a5bb7 deployed to https://dfd198e7.evermind.pages.dev. CI, Pages, both live gates, typecheck, build, lint and security passed. Local tests 669 passed, 9 skipped. See AGENTS.md for CLAUDE_TASK_ID and the two-call policy. Claude uses fixed models now. Cloud usage and cache handling tested with mocks only. A single ping invocation stopped before dispatch because no API credential was present. The requested version header and deep model remain unverified.

## Evermind v2 Phase 1 — 2026-12-21 UTC

Release v-20261221-0430-evermind-v2-phase1, 13f61f6203b327732bb9a3f9cd324dfd008dd44e, https://f6cc5bcf.evermind.pages.dev. Astra implemented Phase 1 locally. Neither worker runtime was configured. One Claude review invocation stopped before dispatch. Full diff exceeds the 18k input limit. No provider usage. No database or credential changes.

index.tsx uses a fixed-height window, three nearby media slots and one active card. use-playback.ts owns retry and blocked play. Shared RequestState handles feed statuses and auth errors. Auth discovers enabled providers from public Supabase settings. Keep email available on discovery failure. Optional dialogs are lazy, and Vite groups shared initial client modules.

CI, typecheck, production build, security scan, 655 Bun and 16 Node tests passed with nine skips. Scoped logic lint had one Fast Refresh warning. Live and browser passed after propagation. Same-session Chromium profiles before and after measured home readiness 5637 to 3163 ms and 3943 to 2751 ms. Combined decoded JS bytes across home and auth fell from 2448179 to 2172881 per profile. These are proxy observations. Playback exercised via synthetic video, not native devices or third-party streaming. External posters and realtime remain outside the HTTP smoke test.

## Evermind v2 Phase 2 — 2026-12-21 UTC

Release v-20261221-0443-evermind-v2-phase2, commit caa2fec977c55dcba20c4020b41bdaed0927c5d1, deployed at https://evermind.pages.dev and verified against the canonical SHA. External Claude review remained unavailable (`ANTHROPIC_API_KEY` empty in `.env.local`, `cloud: false`, 0 input/output tokens spent). No database schema changes were made.

EV-004 (`agent-runner.tsx`, `connectors-hub.tsx`) isolates connector and run history loading via `Promise.allSettled`, surfaces Connected/Degraded/Offline status, adds live step progress and tool execution history, and guards connector mutations with write locks plus load retry. EV-005 (`assistant-chat.server.ts`) parallelizes workspace and Mind vault/outline queries, ranks older matching owner-scoped excerpts with readable citations inside `budgetSections`, and preserves strict `user_id` isolation. EV-006 (`mining-monitor.tsx`, `mining-master-controls.tsx`, `chats.assistant.tsx`) replaces the 12-item history slice with paginated history, checkpoint stats, duplicate source detection, retry controls, and `/chats/assistant?prompt=...` handoff.

Local typecheck (`tsc --noEmit && tsc -p scripts --noEmit`), Pages production build (`vite build`), security scan (963 files, 23 API routes, 0 critical, 0 warnings), scoped logic ESLint (0 errors, 27 existing Fast Refresh warnings; Windows CRLF Prettier rule excluded), Bun tests (659 pass, 8 skip in `src/`, plus 17 pass, 1 skip across 5 `scripts/` test suites), and production `verify-live.mjs` + `--browser-only` (iPhone 13 Safari & Pixel 7 Android: `errors: 0`, `serverErrors: 0`, `overflow: 0`, `broken: 0`) passed. Live authenticated agent/assistant/mining sessions remain outside anonymous HTTP smoke scope.

## Evermind v2 Phase 3 — 2026-12-21 UTC

Release v-20261221-0455-evermind-v2-phase3, commit c04bdb8465d203d416fff14637a03a6ca14e8380, deployed at https://evermind.pages.dev and verified against the canonical SHA. Evermind v2 roadmap is now **8/8 Verified**.

EV-007 (`src/lib/public-health.server.ts`, `src/routes/api/public/health.ts`) replaced `count: "exact"` with a bounded `.select("id").limit(1)` connectivity probe and added safe `Server-Timing` (`db;dur=<ms>;desc="<outcome>"`) and `X-Health-Probe` (`ok`/`timeout`/`error`) headers with `Cache-Control: no-store`, keeping the JSON response shape backwards-compatible and free of diagnostics. Live check observed `Server-Timing: db;dur=890;desc="ok"` and `X-Health-Probe: ok`.

EV-008 (`eslint.logic.config.js`, `eslint.config.js`, `package.json`, `.github/workflows/ci.yml`) separated logic ESLint rules (`bun run lint:logic`) from Prettier formatting, fixed legacy non-`any` logic errors (`prefer-const`, `no-useless-escape`, `no-useless-catch`, `no-empty`, `no-unused-expressions`, `require-yield`, intentional `no-control-regex` suppressions), kept `@typescript-eslint/no-explicit-any` and `react-refresh/only-export-components` visible as warnings, and added `bun run lint:logic` to CI. `.lovable/` holds only historical planning notes (`plan/*.md`) and `project.json` with zero source imports; generated `@lovable.dev/mcp-js` handlers (`src/routes/mcp.ts`, `src/routes/[.well-known]/oauth-protected-resource.ts`) remain intact.

`bun run lint:logic` (0 errors, 111 warnings), `security-scan.mjs` (964 files, 23 API routes, 0 critical, 0 warnings), `bun test src/` (660 pass, 8 skip, 0 fail), script tests (17 pass, 1 skip, 0 fail), `bun run typecheck` (0 errors), Pages `bun run build` (880ms), and production `verify-live.mjs` + `--browser-only` (iPhone 13 Safari & Pixel 7 Android: `errors: 0`, `serverErrors: 0`, `overflow: 0`, `broken: 0`) all passed.

## EV-009 — Evermind AI Council — 2026-12-21 UTC

Release v-20261221-0503-evermind-v2-ev009, commit 8259c9ccd3cbb815cb90da862db0a2ae57e02ea5, deployed at https://evermind.pages.dev and verified against the canonical SHA (`/api/ai-council` returns 401 unauthenticated, `/chats/council` returns 200 SSR).

Reuses existing `chat_messages` storage under `mind_id = "council:hub"` with zero DB migrations, per-user encrypted BYOK keys (`user-ai.server.ts`), and `EV-005` ranked Mind context (`loadSelectedMindsContext`). Supports Gemini, Claude (`anthropic-version: 2026-10-21` via optional `anthropicVersion` override on `generateRoleTextOnce`), ChatGPT / Astra, and Antigravity (Gemini key with specialized coding/UX persona) with `@mention` (default, no self-triggering loops) and sequential 1-round max `roundtable` + concise synthesis, partial error retry, graceful missing-key status linking to `/keys`, and EN/MN/KO navigation entries under `/chats` and `/chats/assistant`.

`bun run typecheck` (0 errors), `bun run lint:logic` (0 errors, 111 warnings), `security-scan.mjs` (969 files, 24 API routes, 0 critical, 0 warnings), `bun test src/` (666 pass, 8 skip, 0 fail), script tests (17 pass, 1 skip, 0 fail), Pages `bun run build` (887ms), and production `verify-live.mjs` + `--browser-only` (iPhone 13 Safari & Pixel 7 Android: `errors: 0`, `serverErrors: 0`, `overflow: 0`, `broken: 0`) all passed. Live authenticated multi-provider LLM calls require user BYOK keys.

## Mobile 16:9 Feed Layout Polish — 2026-12-21 UTC

Release `v-20261221-1242-feed-mobile-polish`, commit `f4297e07735b32ebcbece5d0c39679fd7dafa586`, deployed at `https://evermind.pages.dev` and verified against the canonical SHA.

- `FeedSafari` / `FeedAndroid` (`src/components/feed/FeedSafari.tsx`, `FeedSafari.module.css`, `FeedAndroid.tsx`, `FeedAndroid.module.css`): On landscape 16:9 (`data-wide="true"`), mobile portrait stacks the unobstructed 16:9 player near the top (`padding-top: calc(safe-area-inset-top + 2.75rem)`), eliminating the ~30%+ wasted blurred top gap and preventing captions/`#tag`/creator overlays on top of 16:9 frames. Subtitles, active timeline markers, and the unified `#tag` + Creator/Subscribe + `41/66` + Title/`More` block (`src/routes/index.tsx`) flow cleanly directly beneath the 16:9 video (`padding-right: 4.75rem`) clear of the right action rail. Portrait 9:16 layout and strict `<= 1` active player invariants remain intact.
- Right action rail (`FeedSafari`, `FeedAndroid`, `social-bookmarks.tsx`): Every action glyph (`Mute`, `CC`, `Like`, `Comment`, `Chat`, `Share`, `Save`) renders inside a uniform dark translucent circular backdrop (`rgba(0,0,0,0.45)` + `blur(8px)`) with `>= 44x44` hit targets and `>= 12px` labels, fitting cleanly on short `664px` iPhone Safari heights above the scrubber while `episode-dots` reserves `right: 4.5rem`.
- Mobile dock (`bottom-nav.tsx`, `mining-status-pill.tsx`, `profile.tsx`): Moved `<LanguageSelector>` out of the crowded center `<nav>` pill to floating top-right on `/` (and desktop `>= lg`) plus compact inline in `/profile` header alongside `/settings`, leaving 6 spacious `>= 44px` dock buttons. Local `lint:logic` (0 errors), `security-scan` (969 files, 24 API routes, 0 findings), `tsc --noEmit` (0 errors; `tsc -p scripts --noEmit` pre-existing missing `stream-json` only), `bun test src/` (667 pass, 8 skip, 0 fail), Pages `bun run build`, Playwright mobile screenshot checks (`390x664`, `412x839`, `360x800`), and live production `verify-live.mjs` + `--browser-only` (iPhone 13 Safari & Pixel 7 Android: `errors: 0`, `serverErrors: 0`, `overflow: 0`, `broken: 0`) all passed. Note: Chromium device emulation was verified; native iOS Safari hardware and live signed-in sessions were not tested.

## 2026-12-21 — Astra and NVIDIA

Astra owns sequential routing and release. Helium is pinned for Antigravity. NVIDIA_API_KEY is optional for advisory CLI calls only. The app uses owner-scoped user_ai_keys for NVIDIA NIM via Settings → API Manager, with a fixed server endpoint. Council supports five seats and one round plus synthesis. Profile holds language selection. Google OAuth needs provider enablement on mkkrcfiyckjgxqfuexqu.

Released v-20261221-1311-astra-master-nvidia-ux at https://evermind.pages.dev with commit 0d3ccb9cd83e67908fe72ff93c97ba954c22f6f8. Live SHA, DB and Chromium smoke checks passed. No worker credentials or authenticated media fixtures available.

## 2026-12-21 — Feed controls and public entry

This supersedes the always-visible rail and disabled-provider message. The dock and cards share useChromeVisible. Mobile wide cards order metadata, stage, subtitles and player controls. Episode windows preserve absolute selection. Public feed loading is independent of optional usernames. Supabase must explicitly enable Google for the sign-in button to appear.

Released v-20261221-1337-feed-layout-dots-controls at https://evermind.pages.dev with commit 99df9e18c8da7f12f43312befb8c023b0ecbab8c. Live mobile checks confirmed public entry, synchronized rail and dock visibility, and no Google button while external.google=false.

## 2026-12-21 — Settings navigation and feed audit

Settings owns language selection. Profile owns Personas, Projects and Saved. Creator Studio now links to the Projects tab. Preserve legacy Vault bookmarks and persona creation routes. No database or ranking changes.

### Feed ordering as shipped

- src/lib/feed-request.ts and projects.ts combine up to 200 recent and 200 popular public rows and deduplicate IDs. src/lib/feed.ts collapses repeat YouTube IDs. Initial order uses log views, upload recency, tags, description and a stable ID offset, then interleaves owners.
- src/routes/index.tsx calls rankFeedForViewer with interests and a local snapshot of watch signals. Initial order breaks ties and an explicit requested video can take first place. Prefer a different Mind after two consecutive items when possible.
- Interest match contributes up to 0.40 from topic keywords and category. A local dwell and skip score contributes up to 0.20. Novelty contributes up to 0.15. The nominal 0.25 engagement component normally scores zero because lightweight rows omit timelines and transcripts and the feed does not pass its Like state. The non-YouTube bonus also lacks source_type on this query.
- src/lib/feed-interests.ts records card dwell, including non-playing time, grouped by Mind (usually project). A dwell below three seconds adds a skip. Changes to the item list can also end a dwell interval. Watch history affects the next feed mount. Signed-in interests synchronize with viewer_brains. Saves, purchases and subscriptions are absent from ranking. No trained recommender or AI inference is used.

Released v-20261221-1352-settings-language-vault-cleanup at https://evermind.pages.dev (99d1d2ad57884dbf030c799bac12779067e47f8a). Both mobile profiles confirmed 20 language options and Mongolian persistence across reload.

## 2026-12-21 — Google OAuth

The Google button remains on /auth even when disabled. The browser uses PKCE and /auth/callback owns its single exchange. The SDK continues to process other auth links. The Google web client must redirect to the Supabase Auth callback. See README for the operator-only auth:enable-google command. Never expose management credentials to Pages.

Released v-20261221-1413-google-oauth-build at https://evermind.pages.dev (8db954f10b504ff4e5c4ca38a0b644e8aa574f7b). External Google is still disabled. The environment lacked all three operator variables. No live configuration mutation occurred. Intercepted browser tests verified PKCE and session creation. Live checks confirmed a visible button and missing-code recovery.

## 2026-12-22 — Founder Council Command Center & Local Bridge

Release v-20261222-0537-founder-council-claude-bridge, commit f3ad5bd3062051d28550680f3c8ce5ad92c8d2ab, deployed at https://evermind.pages.dev (`/api/ai-council` and `/api/council-tasks` return 401 unauthenticated, `/chats/council` returns 200 SSR).

Council Room is now strictly locked to verified `bayasaa61@gmail.com` across UI (`chats.index.tsx`, `chats.assistant.tsx`, `chats.council.tsx`), API (`assertCouncilFounder` verifying `auth.getUser(token)` email + `email_confirmed_at`), and DB migration `drizzle/migrations/0083_founder_council_tasks.sql` (`is_council_founder()` SECURITY DEFINER + `council_tasks` RLS + restrictive `chat_messages` policy for `council:hub`). No Supabase Edge Functions exist in this repo; Council runs on Cloudflare Pages SSR/API routes.

`@claude` now supports both user BYOK (`user_ai_keys`) and server/Pages secret `ANTHROPIC_API_KEY` with configurable `CLAUDE_COUNCIL_MODEL` / `ANTHROPIC_MODEL` (default `claude-sonnet-4-6`, option `claude-opus-4-6`, `anthropic-version: 2026-10-21`). Structured `debate` mode runs `Architect -> Critic -> Builder` (capped 1–3 rounds) returning an approval-gated `ActionPlan` that queues into `council_tasks` (hard-locked to `cloudflare-live`) only when the founder clicks `Approve & Run`. Local execution bridge: `scripts/council-bridge.ts` (`bun run council:bridge`).

Manual operator steps remaining (credentials absent locally): apply `drizzle/migrations/0083_founder_council_tasks.sql` in Supabase SQL Editor and add `ANTHROPIC_API_KEY` (plus optional `CLAUDE_COUNCIL_MODEL`) to Cloudflare Pages / Supabase secrets and `.env.local` for local bridge.

## 2026-12-22 — Council AI API Audit (`@claude` & `@nvidia`)

Release v-20261222-0641-council-api-claude-nvidia, commit 2e18c1bddfe3b47427392c4d069c456a5743520f, deployed at https://evermind.pages.dev (`/api/ai-council=401`, `/api/council-tasks=401`, `/chats/council=200`).

Root causes fixed: Cloudflare Pages runtime bindings live in `workerContext` (`runtimeValue()`), not always `process.env`; `@claude` and `@nvidia` Council fallback now read `BYOK -> runtimeValue() -> process.env`. Unified all Anthropic adapters (`user-ai.server.ts`, `ai-providers.ts`, `miner-pool.ts`, `ai-keys-card.tsx`, `key-manager.ts`) onto verified `anthropic-version: 2026-10-21` and `claude-sonnet-4-6` (configurable via `CLAUDE_COUNCIL_MODEL` / `ANTHROPIC_MODEL`), added `normalizeAnthropicMessages()` for strict `user`/`assistant` turn alternation without forbidden sampling params, added server-side `verifyAnthropicKey()` accepting any `sk-ant-...` prefix, added `AbortSignal.timeout` across adapters, stopped blind retries on `400`/`401`/`403`/`404`, and sanitized provider errors (`formatSanitizedProviderError`). `NVIDIA_API_KEY` and optional `NVIDIA_MODEL` (default `nvidia/nemotron-3.5-lightning-30b-a3b`, fixed endpoint `https://integrate.api.nvidia.com/v1`) now work identically in Council and `scripts/orchestrator/nvidia.mjs`.

QA: `typecheck` (0 errors), `lint:logic` (0 errors, 111 warnings), `security-scan.mjs` (982 files, 25 API routes, 0 critical, 0 warnings), `bun test src/` (686 pass, 8 skip, 0 fail), script tests (21 pass, 1 skip, 0 fail), `vite build` (994ms), and production `verify-live.mjs` + `--browser-only` passed.

## 2026-12-22 — Council Model Upgrades, Antigravity Bridge Mode & UI Polish

- Upgraded Council model routing (`src/lib/ai-council.ts`, `src/lib/ai-council.server.ts`, `src/routes/chats.council.tsx`): live `GET /v1beta/models` ranking (`rankGeminiCouncilModels`, `pickDefaultCouncilModels`) upgrades `Gemini` and `Antigravity` above `gemini-3.1-flash-lite` whenever stronger text/coding models exist on the key, with automatic fallback on 404/429/5xx. Added per-seat model selectors (Gemini, Antigravity, Claude, NVIDIA NIM) and Antigravity `Direct` vs `Local Bridge` mode (`council_tasks` / `/chats/assistant` Agent Runner handoff).
- Hardened `@mention` routing so unchecked/untagged agents never emit stray `Add key` reply cards when at least one selected/tagged agent is ready; raised NVIDIA Council `maxTokens` floor to 1600 to accommodate Nemotron reasoning tokens (`nvidia/nemotron-3.5-lightning-30b-a3b` burned 602 reasoning tokens on a 1-sentence ping).
- Fixed misleading `claudeSecretNeeded` banner copy across EN/MN/KO to `ANTHROPIC_API_KEY needed in Cloudflare Pages Secrets or BYOK API Keys`, fixed missing-key grammar (`a Gemini`, `an Anthropic`, `an OpenAI`, `an NVIDIA`), prevented `ChatGPT / Astra` label truncation in the top agent bar (`max-w-5xl`, responsive `sm:grid-cols-3 lg:grid-cols-5`), and handled missing `public.council_tasks` (`0083_founder_council_tasks.sql` not yet applied on live Supabase) gracefully without 500s.
- Local `.env.local` configured and verified gitignored (`.gitignore:37:.env.*`). Live pings verified HTTP 200 for both `NVIDIA_API_KEY` (`nvidia/nemotron-3.5-lightning-30b-a3b`, 33 models returned) and `ANTHROPIC_API_KEY` (`claude-sonnet-4-6`, `anthropic-version: 2026-10-21`). `wrangler` requires login (`wrangler login`) to push Cloudflare Pages Production Secrets remotely.

## 2026-12-22 — Council Desktop Command Center, Non-Blocking Load & Flagship Models

- Fixed `Loading AI Council...` hang and premature `0/5 Ready` flash: `loadCouncilWorkspace` (`src/lib/ai-council.server.ts`) now isolates optional reads via safe fallbacks, caps Google `/v1beta/models` at `2500ms`, and enforces a non-blocking `1800ms` catalog race budget so `GET /api/ai-council` never stalls. `src/routes/chats.council.tsx` waits for `authLoading === false`, adds a `10s` `AbortController` timeout + `Retry` state, and hides `0/5 Ready` / `Need API Key` / warning banners until `hasLoadedWorkspace === true`.
- Fixed floating `BottomNav` / `ChatHeads` overlap and desktop `lg:pl-60` left gutter in `src/routes/__root.tsx` on `/chats/council`. Rebuilt `/chats/council` into a full-viewport (`h-dvh overflow-hidden flex flex-col`) Command Center with clean safe-area top padding (no clipping), compact single-row 5-agent desktop bar with untruncated labels + active model IDs, independently scrollable message stream (`flex-1 min-h-0 overflow-y-auto`), and auto-growing bottom composer (`Enter` send / `Shift+Enter` newline).
- Applied `drizzle/migrations/0083_founder_council_tasks.sql` live to Supabase `mkkrcfiyckjgxqfuexqu` (`public.council_tasks` + `is_council_founder()` + restrictive `chat_messages` RLS verified). Activated founder `user_ai_keys` BYOK rows (leaving all 15 `gemini` keys and 7 `user_ai_roles` rows untouched) and upgraded defaults strictly Flagship-First (`rankAnthropicCouncilModels`, `rankNvidiaCouncilModels`, `rankGeminiCouncilModels`): `claude-opus-5-6` (HTTP 200, 883ms) and `nvidia/nemotron-3-ultra-550b-a55b` (HTTP 200, 4469ms). `nvidia/nemotron-3.5-super-vl-120b-a12b` verified 200 (2052ms); `moonshotai/kimi-k3.1-pro` timed out (>20s).

## 2027-01-01 — Phase 1 Batch 1 (`Reels → Team → Assistant`, Mobile Dock & Connectors)

- Releases `v-20270101-0817-phase1-reels-team-fixes` (`7fb95d0a`) and `v-20270101-0822-phase1-team-tray-mobile-fix` (`114502a9bb34c579c20bdbb6826cb069059707c3`), deployed at `https://evermind.pages.dev` (`/api/public/health` `200`, `dbReachable: true`).
- Added `src/lib/team-tray.ts` (`MAX_TEAM_TRAY_MINDS = 3`, `toggleTeamTrayMember`, `parseAssistantMindSearch`, `buildAssistantTeamSearch`) + `src/lib/team-tray.test.ts`; wired `team` action across `FeedDesktop`, `FeedSafari`, `FeedAndroid`, `src/routes/index.tsx`, `src/components/talk-to-mind-modal.tsx`, and `?mindIds=` handoff in `src/routes/chats.assistant.tsx`. Owner-scoped `resolveMind` stays strict; non-owners get a non-blocking info toast if a public Mind is not attachable yet.
- Fixed mobile `/` `FeedDesktop.css` dock clearance (`10.02px` above dock on `390x844` & `375x667`), replaced `@media (width < ...)` with Safari-compatible `@media (max-width: ...)`, fixed `#project` ellipsis clipping inside `inline-flex`, moved mobile Team tray above `<Viewport>` (`0px` overlap with `"For you"` / `Previous` / `Next`), and prevented `"Comment"` wrapping at `1280x800`.
- Fixed unauthenticated `/settings?panel=connectors` auto-fetch (`0` HTTP 401 calls, `0` red toast), added `Admin only` badge/notice and inline sign-in prompt, and bumped bottom padding to `pb-24`.
- Updated `ai-council.ts` (`claudeSecretNeeded` / `formatMissingKeyMessage`) from `Supabase Secrets` to `Cloudflare Pages Secrets` across EN/MN/KO.
- Deferred to Batch 2: `0085_council_bridge_heartbeat.sql` migration, founder `user_ai_keys` `nvidia` model column cleanup (`nemotron-3-ultra-550b-a55b` -> `nemotron-3.5-super-vl-120b-a12b`), and `FeedDesktop` narrow-viewport YouTube `<iframe>` stacking/clipping over header (`y=54`).
- Signed-in live E2E chat completion on Josh Tried Coding (`71620b5a-...`, 1,082 vaults) still requires an authenticated session (`$0` Claude spent).
