# Evermind engineering lessons

Append dated evidence, root cause and prevention after non-trivial fixes. Never record credential values or private records.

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

## 2026-12-20 — Deployment isolation

- The initial Pages production branch targeted the wrong source. Only deploy cloudflare-live. Verify the project, domains, branch, preview setting and deployed SHA before marking a release healthy. Never change main, ever-mind.dev or DNS.
- The first build failed in targetUrl() because a stale VITE_SUPABASE_URL overrode the intended project. Keep the guard intact. Verify the target project and matching VITE_SUPABASE_PUBLISHABLE_KEY before building.
- The home page returned 200 while /api/public/health returned 503. The browser and Functions use separate bindings. Check SUPABASE_URL, SUPABASE_PUBLISHABLE_KEY and SUPABASE_SERVICE_ROLE_KEY against the same target. Redeploy after changing bindings and verify dbReachable and the commit SHA. A successful static page proves little about server connectivity.
- PUBLIC_ORIGIN disappeared after deployment when set only in the dashboard. Keep that non-secret variable in wrangler.toml and check it after deployment. Keep private bindings outside source control.
- The canonical deployment changed before all health responses agreed on the SHA. Retry a fresh request after propagation and require an exact SHA match. Do not weaken the check.

## 2026-12-20 — Access and data

- Legacy owner videos use user_media with an underscore. The other user-media bucket cannot satisfy those references. Create the legacy bucket privately with project defaults, preserve owner paths and verify storage.objects policies plus signed reads. Bucket presence alone does not prove files exist.
- The migration ledger did not fully cover Drizzle and storage.objects lacked policies. Compare catalog definitions and grants against both histories, then review after-drizzle.sql. Apply only missing changes in transactions. Do not replay an entire history against live data.
- Anonymous cron requests returned 500 because configuration was evaluated first. Reject absent or malformed credentials with 401 before reporting schedule configuration errors. Keep mining and payout credentials independent.

## 2026-12-20 — QA

- A first scanner treated short synthetic provider and JWT examples as credentials. Check format and decoded JWT role in memory, retain coverage for realistic synthetic inputs and never echo matched content. Test files stay in scope.
- The assistant chat route shares an authenticated handler factory across three methods. Check each method and its enforced early return. A file-level search for an auth import cannot protect an additional unguarded method.

## 2026-12-21 — Consent and private QA

- Missing consent query input became an empty authorization ID during router normalization, causing a 307 before the client-only guard ran. Validate before SSR routing and test absent, blank, repeated and populated IDs.
- A visible server-rendered form could accept interaction before React attached the login handler. A first browser attempt timed out despite successful Auth API login. Gate submit on hydration, wait for the enabled button and verify the returned identity. Test signed playback independently of login page navigation. Always verify fixture deletion in the cleanup path.
- A successful zero-row projection checks selectable column names. It cannot prove equality of database routines, triggers or authorization policies. Keep those checks separate.

## 2026-12-21 — Studio and browser scope

- The anonymous proxy blocks third-party thumbnails and the browser could not establish trusted Supabase realtime TLS. Counting their blocked requests as application errors misclassified the HTTP test. Explicitly isolate WebSockets and count excluded external images. Keep in-scope image decoding, 5xx and console failures fatal. Verify external playback and realtime separately in a permitted environment.
- The staged reviewer initially matched its own binary and PEM detection code. Anchor binary markers and constrain PEM labels. Dry-run the actual staged diff and reject malformed or truncated reviews.
- A skip-worktree production environment file was absent locally. Read the tracked public build settings in memory and stream the test input through a temporary pipe. Never recreate credential files on disk.

## 2026-12-21 — Claude context

The shared source inventory alone exceeded the compact review budget. Include only explicit source files or selected diffs. A full 21k diff failed closed and a scoped dry run passed. Check scope before spending. Keep the CLI entry point free of a top-level await cycle when the shared worker loads provider policy.

## 2026-12-21 — Phase 1

- Limiting player creation still mounted 394 cards. Window the cards themselves, keep stable slot keys, and preserve full scroll height with spacers. A rejected play promise needs a user gesture. Invalidate stale promises on pause and unmount.
- After the production SHA changed, old HTML still requested retired chunks and produced transient 404 responses. Verify both routes with fresh contexts after propagation. Keep failures visible until the complete browser gate passes.
- Use identical routes and profile settings for script counts. Log decoded body size separately from network transfer size.

## 2026-12-21 — Phase 2

- Adding `validateSearch` on a TanStack Start route (`chats.assistant.tsx`) with required keys whose types include `undefined` makes `search` mandatory on every existing `<Link to="/chats/assistant">` call site across the app. Omit absent keys cleanly so `search` stays optional while enabling typed handoff links from `mining-monitor.tsx`.
- Slicing raw JSON (`JSON.stringify(...).slice(...)`) inside `assistant-chat.server.ts` wastes context budget on JSON punctuation and hides older relevant records behind newer filler. Extract structured readable snippets with explicit source citations and score against tokenized queries with a bounded recency tie-breaker.
- Joint `Promise.all` initializers in control-center components (`agent-runner.tsx`) wipe working sections when one endpoint fails. Always isolate independent reads via `Promise.allSettled` with per-panel retry actions, and guard mutating connector controls with synchronous write locks.

## 2026-12-21 — Phase 3

- Public health probes should never run `count: "exact"` on live tables; `.select("id").limit(1)` with `AbortSignal` checks connectivity with bounded work. Place timing/outcome observability (`Server-Timing`, `X-Health-Probe`) in HTTP headers instead of expanding strict JSON payloads or exposing error text.
- Combining Prettier formatting with logic rules in a single ESLint config hides real defects behind CRLF/line-wrap noise. Keep `eslint.logic.config.js` as the CI-enforced logic gate (`0 errors`) and retain legacy type/refresh items as warnings so new regressions fail immediately.

## 2026-12-21 — EV-009 AI Council

- Always pass `skipIds = []` as the 3rd argument when calling `resolveUserAiKey(userId, role, [], { providerId })`; placing options in the 3rd slot fails strict TypeScript and would skip key selection silently.
- Multi-AI chat rooms must parse `@mention` tags strictly from user prompts (never from prior AI outputs) and hard-cap `roundtable` mode to 1 sequential round plus at most 1 synthesis turn so cross-model loops can never drain BYOK quotas.
- New API routes must place `const auth = await guardApi(...)` and `if (auth instanceof Response) return auth;` explicitly in every method handler to satisfy the AST guard audit in `scripts/security-scan.mjs`.

## 2026-12-21 — Mobile 16:9 feed layout polish

- Vertical-centering a 16:9 video inside a full-height phone card (`align-items: center`) while floating `position: absolute` subtitles/info via viewport height guesses leaves ~30%+ dead space at the top and collides captions with wide frames on iPhone (`390x664`–`844`). Stack wide (`data-wide="true"`) cards top-down (`stage` -> `belowVideo` containing `subtitle` + `info` with `4.75rem` right gutter), reserving `right: 4.5rem` on `episode-dots` so dots and captions never cross into the right action rail.
- In `FeedSafari`/`FeedAndroid` CSS modules, `feed-view.test.tsx` enforces zero Tailwind `truncate|rounded-full|bg-black` strings on rail markup and `verify-live.mjs` checks `[data-feed-rail] > button` (`>= 44px` bounds) and `span` font-size (`>= 12px`); style translucent icon circles (`rgba(0,0,0,0.45)` + blur) on `[data-rail-glyph]` inside the CSS modules and keep `bottom` clearance above `.seek` on short `max-height: 45rem` viewports.

## 2026-12-21 — Feed visibility and authentication

Idle timers, inert attributes and CSS all affected rail access. Test the secondary controls hidden state on both platforms. Asymmetric episode margins shifted the dot strip off center. Check equal insets on narrow displays. Supabase settings returned external.google=false, so show an email alternative when the Google button cannot start OAuth.

## 2026-12-21 — Feed tap ownership

Independent dock events, card state and player timers diverged. Keep one external visibility store and move YouTube transport outside the picture. Verify a second tap restores controls without replacing the player. Optional username lookup previously delayed public clips by up to 1200ms. Hydrate handles after first render. Display OAuth actions only after positive provider discovery.

The old 44px episode targets overlapped the scrubber by 22px. Reserve 46px above the dock for the range input before placing the 24px dot row. Test selection with a known playback duration.

## 2026-12-21 — Navigation and feed signals

Two Settings rows opened the same Vault route. Keep one owner for language changes and test both the profile header and the Settings action. When auditing personalization, trace the caller and selected database columns before attributing an effect to a scorer weight.

## 2026-12-21 — OAuth callback ownership

Automatic SDK URL detection competes with an explicit PKCE exchange. Exclude /auth/callback from automatic detection, isolate its route from sign-in onboarding and reuse one promise across effect replays. Keep provider failures generic and scrub callback parameters. Preserve existing redirect entries when enabling Google.

Browser testing caught a second failure that isolated callback tests missed. Anonymous boot cleanup removed Supabase verifier entries before the SDK could exchange a code. Preserve only the current project's verifier entries on a pending callback. Sign-out still clears them. Test a full navigation and one token request using an intercepted provider.

## 2026-12-22 · Completed mining and provider errors

- A queue snapshot can lag a final Mind even with identical worker code. Check the actual deployment target first. Match owner, persona, project, URL and final result before mining. Keep partial saves eligible, preserve archived and inline checkpoints, and test the lease race. A displayed completion count alone cannot establish that two private databases match.
- Usage events isolated video 404 responses to the fallback model. Compare provider errors by model before changing the chain. Keep the approved order and report the original retry signal when an unavailable fallback would mask it. Zero new requests during observation does not prove a successful provider call.

## 2026-12-22 — Founder Council lockdown & bridge

- Never trust client-editable `user_metadata.email_verified` for founder authorization; verify `auth.getUser(token)` (`email_confirmed_at`) server-side and `auth.users.email_confirmed_at IS NOT NULL` inside a `SECURITY DEFINER` Postgres helper (`public.is_council_founder()`). Use an `AS RESTRICTIVE` policy on `chat_messages` so locking `council:hub` cannot disturb regular chat rooms.
- When passing options to `resolveUserAiKey`, always supply `skipIds = []` as the 3rd argument. When running structured `debate` tests, match explicit role directives (`DEBATE ROLE — ARCHITECT`) rather than raw words repeated in prior-round transcripts.

## 2026-12-22 — Cloudflare runtime env & Anthropic `2026-10-21`

- On Cloudflare Pages / Nitro `workerd`, secrets may exist only on `workerContext.getStore()?.env` rather than `process.env`. Always read server secrets through `runtimeValue(name)` in `src/lib/worker-context.server.ts`.
- Anthropic `anthropic-version: 2026-10-21` is the current valid API version and strictly rejects `temperature`/`top_p`/`top_k` plus malformed message alternation. Normalize turns via `normalizeAnthropicMessages()` and never retry `400`/`401`/`403`/`404` responses.
- Synthetic `sk-ant-...` strings longer than 20 chars after `sk-` in unit tests trigger `security-scan.mjs`; assemble synthetic redaction fixtures dynamically instead of embedding literal key-shaped tokens.

## 2026-12-22 — Council Gemini/Antigravity model routing & NVIDIA reasoning tokens

- Both `Gemini` and `Antigravity` previously matched the same first `user_ai_keys` row (`model = "gemini-3.1-flash-lite"` on 14/15 founder Gemini rows) and `invokeCouncilMember` only passed `modelOverride` for Anthropic. Use live `/v1beta/models` ranking (`rankGeminiCouncilModels` / `pickDefaultCouncilModels`) with safe 404/429/5xx fallback, plus explicit per-seat model selectors and Antigravity `Direct` vs `Local Bridge` mode (`council_tasks` / `/chats/assistant`).
- `nvidia/nemotron-3.5-lightning-30b-a3b` is a reasoning model that spent `602` `reasoning_tokens` on a single-sentence ping; tight `max_tokens` (e.g. `16` or `700`) can return `content: null` (`finish_reason: "length"`). Use a `>= 1600` token floor in Council turns.
- When mocking Supabase in unit tests that call additional tables (e.g. `user_connectors`), handle those table paths in the mock fetch; throwing assertions inside `fetch` triggers `supabase-js` exponential backoff retries and causes 5s test timeouts.

## 2026-12-22 — Council full-screen desktop layout & flagship model activation

- Never synchronously block `GET /api/ai-council` on an external `/models` HTTP call; race the catalog fetch behind a short deadline (`1800ms`) with a `2500ms` socket timeout and always pair client initial load with an `AbortController` timeout + `Retry` state. Gate `0/5 Ready`, `Need API Key`, and missing-key banners on `hasLoadedWorkspace === true`.
- Full-screen chat rooms (`/chats/council`) must opt out of `BottomNav`, `ChatHeads`, and the desktop `lg:pl-60` left gutter in `src/routes/__root.tsx`, and use `h-dvh overflow-hidden flex flex-col` so the composer sits cleanly with zero overlap.
- In `user_ai_keys`, `cost_kind = 'paid'` with `monthly_limit_usd = 0` marks a key `"capped"` in `resolveUserAiKey`; always set a positive limit (e.g. `100`) when provisioning a paid BYOK row.
- Live Anthropic (`GET /v1/models`) and NVIDIA (`GET /v1/models`) flagship checks verified `claude-opus-5-6` (200, 883ms) and `nvidia/nemotron-3-ultra-550b-a55b` (200, 4469ms); `moonshotai/kimi-k3.1-pro` timed out (>20s) and must never be default.

## 2026-12-22 · Council GET diagnostics
WebKit reproduced the generic failure on bbf5fc31 with an intercepted 502 HTML response. The old JSON fallback discarded HTTP status. This reproduces a failure path without identifying the founder's historical upstream response. Preserve status, allowlist public codes and test malformed replies. Keep credential material and catalog discovery out of readiness reads. Bound optional work independently and distinguish unavailable history from a new conversation.

## 2026-12-22 · Health and feed deadlines
Five independent Pages probes hit the 2500ms deadline. A direct one-row REST HEAD took 28940ms, including 28837ms upstream. WebKit got 200 responses for popularity and recency after 6815ms and 14440ms while Home cancelled both at 6000ms. The expected card never mounted. Measure REST separately from rendering and avoid repeating an underfilled result set with a different order. No SQL statistics were available to attribute the delay to a specific query or connection pool.

## 2026-12-22 · Queue pressure and upstream statement cancellation
PostgREST returned PostgreSQL 57014 for both feed orders. Across the inspected 24h, the queue completion lookup accounted for 5864 scoped GETs with 812 server failures. A later five-minute window also saw feed failures without queue traffic, so queue pressure is not sufficient to explain every outage. Share reconciliation across visible observers per owner and use only queue metadata between reconciliations. The server-side lease and pre-generation completion check remain authoritative.

## 2026-12-23 · Founder Council

- The previous Command Center used BYOK or Pages secrets and the Supabase project had no Edge Functions. Verify the serving runtime and key source separately. A saved provider entry cannot prove provider availability.
- A general account confirmation can refer to a phone. Require email confirmation and compare both the JWT and current account against a live session. Test stale sessions, ordinary chat and nonfounder denial separately.
- A default approval action and unrestricted row updates defeat the review step. Keep one immutable pending plan per agent message, require explicit promotion, lock the claim and test that a second claim cannot succeed. Keep release credentials away from generated code and return bounded diagnostics.

## 2027-01-01 · Quick Create
Splitting upload, YouTube and queue status across entry points forced repeated setup. Keep automatic destinations owner-scoped and private, recheck them on submission, and normalize a watch URL before queueing so an incidental playlist cannot enqueue other videos. Test navigation after removing desktop items and retain the old progress URL for existing notifications.

### Shared chat and mining observers
- Keep read receipts separate from membership refreshes. Subscribe to message inserts without querying every member and Mind again.
- App-wide progress observers share an owner-scoped progress cache. Reserve source reconciliation for queue views and the server's pre-model claim check. Scope Studio source reads by kind before transferring payloads.
- Anonymous health concurrency measures reachability only. Benchmark authenticated workflows in staging before setting a capacity target.

### Route consistency
Council and the main outlet had separate desktop rails with different width rules. Keep collapse state above the route outlet. Check both QuickStudio and advanced Studio when changing Create, since the default route returns before the advanced header.

### Connector discovery
Grouping unrelated services in one technical preset obscured which tools a user could configure. Keep names searchable separately, distinguish templates from saved connections and test dialog dismissal without issuing writes.

## 2027-01-01 — Phase 0 Mining Pause Gate & Video Fallback 404 Isolation

- Browser-side auto-resume loops (`<MiningAutoResume />` → `runNextChunk()`) must enforce the global `public.mining_control` gate via `supabaseAdmin` (because `get_mining_status` / RLS only allows admins to read it directly), fail closed on read errors, stop every lane on `paused: true`, and apply exponential backoff (up to 30m) on failing jobs so stale queues cannot burn quota on page load.
- `isQuotaMessage()` matches `"unavailable"`, so any HTTP 404 message containing `"unavailable"` must be excluded via `isModelUnavailableMessage()` first; otherwise `miningFailure()` never increments `attempts` and spins every 20s forever.
- Production `ai_usage_events` proved `gemini-2.5-flash` produced `1,547` HTTP 404s (0 successes after `2026-12-16`) while `gemini-3.5-flash-lite` stayed healthy (`4,635` ok, `1,585` transient 503). Skip retired fallback models unconditionally (`SKIPPED_VIDEO_FALLBACK_MODELS`), open a 1-hour breaker on any HTTP 404, fail closed when `/models` cannot confirm fallback availability, and preserve primary 503/429 errors with the exact model name in `raiseForGemini(res, model)`.

## 2027-01-01 — Phase 1 Batch 1 (`FeedDesktop` Mobile Fallback, `inline-flex` Ellipsis & Connectors Auth Gate)

- Non-touch desktop-UA viewports resized to mobile (`390x844`, `375x667`) render `FeedDesktop`, not `FeedSafari`/`FeedAndroid`. Avoid `@media (width < ...)` range syntax (older Safari) and keep `overflow: hidden` + `calc(4.75rem + env(safe-area-inset-bottom, 0px))` dock clearance on `.desk-card`.
- Applying `truncate` directly to an `inline-flex` chip clips without ellipsis; wrap the label in `<span className="min-w-0 truncate">`.
- Fixed floating overlays (`top: 8px`) collide with compact mobile feed headers (`3rem`); render conditional mobile action trays as `shrink-0` bars above `<Viewport>` inside `flex h-dvh flex-col`, reserving floating placement for `lg:`.
- Always gate mount-time private API reads (`GET /api/connectors`) behind `useAuth()` (`!authLoading && isAuthenticated`) so unauthenticated marketplace visitors never trigger 401 error toasts that occlude headers.
### Drive consent
Browser autofill mistook the generic connector URL and secret for sign-in fields. Both Drive entry points now use a separate PKCE exchange and a same-owner check, followed by a Drive API probe. Never request a Google password or authenticator code in the app. Reject redirects manually on Workers and keep provider tokens out of URLs, browser storage and diagnostics.

### Mining completion checks and claimed jobs

A source can have hundreds of partial checkpoints. In a read-only plan the combined project/persona predicate chose a bitmap scan over unrelated checkpoints. Fetch IDs by owner, kind and URL first. Verify final results in small ID groups and enforce project, persona, kind and URL before linking. A sampled 12-ID SQL plan used the source index and primary key in 71.781 ms. This is a single measurement, not end-to-end latency.

Both runners check for completion after claiming. An inconclusive check must stop execution before model calls. A conditional update on owner, ID, status and lease timestamp schedules a five-minute delay while retaining progress and attempt counts. If writes fail, stale lease recovery still applies. Display enrichment gets four seconds and falls back to persisted queue entries. Regression tests reproduce the timeout and polling failures, cover a 211-row history and simulate isolated owners. No production jobs were restarted during testing.

### Mining scheduler and workspace visibility

Keep the authenticated browser driver mounted independently of the progress pill in WorkspaceNavigation. Visibility and online events wake the existing loop and still obey the gate, per-job retry times and lease checks. An expired running lease is waiting, not proof of progress.

Pages does not install scheduled Workers. The optional workers/mining/wrangler.toml targets a separate clock with no public fetch handler. Before enabling, verify no other external schedule exists and obtain approval for automatic model calls and maintenance writes. Provision MINING_CRON_SECRET securely on the Worker to match the Pages mining credential (CRON_SECRET takes precedence there). Deploy with npx wrangler deploy --config workers/mining/wrangler.toml from cloudflare-live. Verify scheduled events and mining_worker_state.lease_until over two intervals and confirm next_index advances. Disable the trigger if checks fail. Never reset existing job rows to test scheduling.

### 2027-01-01 Mining retry consistency

The cron and native paths applied a fixed quota delay even for ordinary errors. Cron could also skip a short tail on unrelated failures. Three tests failed against the extracted prior behavior. All runners now use miningRecovery, including provider wait hints capped at one day, ordinary backoff and terminal states without retry timestamps. A short duration alone cannot justify skipping a failed clip. Tests use synthetic responses only.

### 2027-01-01 On-demand Mining quality report

Progress counts processed windows, including skipped ones. Check owner-scoped inline or archived checkpoints only on demand. Never scan the queue for content. The report compares normalized text across transcript, journal, scenes, on-screen text, knowledge and other text channels, ignoring timing and speaker IDs. It shows the fraction of distinct non-empty parts among processed parts. Pending windows are excluded. A repeated knowledge string alone does not disqualify a part with other distinct content. A missing archive yields no score. A 210/211 regression showed rounding could display 100% despite a missing part. Reserve 100% for reports without gaps. This heuristic cannot validate factual accuracy, paraphrases or non-text signals. Production records remain read-only.

### 2027-01-01 Mining dashboard, alerts and concurrent polling

Before the change only initial reconciliation shared in-flight reads. Run bun scripts/bench/mining-load.ts for a loopback fixture with 750 synthetic jobs per client, six rounds and three simultaneous observers. At 10 and 20 clients the original 160 and 320 requests fell to 60 and 120 by sharing owner-specific progress reads. Every row was checked against the requesting owner. This measures local read coalescing only. It does not test production capacity, RLS or inference.

Use the query refresh timestamp to age leases even on unchanged rows. Keep estimates local to the signed-in workspace, omit estimates until progress is observed and exclude newly added jobs from measured gains. Group recent completions by destination and prioritize stale and failed jobs before truncating alerts. Filter retry_after atomically during bulk recovery so a retry for one stalled job cannot clear another job's cooldown.

## 2027-01-02 · Mining source reconciliation and billing guard

- A confirmed database function without a deployed caller did not recover the queue. Replace the exact-count scan with the owner-scoped RPC and distinguish empty successful results from errors or malformed responses. Check saved checkpoint counts before retry; never reset the rows to test recovery.
- Background roles must not silently fall back to paid-classified credentials. Preserve quota cooldowns and attempts when there is no free key. Provider-side model price and account billing cannot be inferred from a key label alone.
- Deployment health and CI do not prove an authenticated agent resumed. Record actual release SHA, missing remote tag and unavailable mobile gate explicitly.

## 2027-01-02 · API catalog, free execution and grant sequencing

- Provider-level free labels were insufficient: a mixed-price API may use a paid model with the same key. Explicit free-model routing must survive overrides/fallbacks; account-tier allowance is not an invoice guarantee. Retire unavailable providers without deleting saved history.
- API key validation should use server-side metadata and safe fixed endpoints, not browser CORS or unsolicited inference tests. Restrict raw credential columns only after server-side owner-scoped handlers are deployed and verified. Existing native upload credential handling remains a separate compatibility boundary.
- Never present a fixed quota or estimated usage as actual charges. Read monthly ledger aggregates with owner scope; fail closed for automatic paid routing when the estimate is unavailable.
