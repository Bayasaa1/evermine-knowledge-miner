# Restore publishing — December 19
- [x] Restore Lovable's default server-module output without changing explicit Pages or Vercel builds.
- [x] Verify all three production outputs and all 663 unit tests.
- [x] Request Lovable publishing with the corrected configuration.
- [ ] Confirm the newly published version — deployment was scheduled; completion is not yet confirmed.

# Mining around the clock — December 15
- [x] Root cause: the Mind was fully rewritten after every 5-minute part (and waiting videos took turns being rewritten with no new progress), which used up the backend's disk budget and made it unreachable; mining last advanced 12:21 UTC. The global switch was already on.
- [x] Save the Mind on the first part, every sixth part and on completion; worker remembers each video's last save. An empty save turn now mines instead of idling a minute.
- [x] Replace contradictory status wording with one headline plus lease-based counts; copy states that mining continues with the app closed (EN/MN/KO).
- [ ] Confirm new parts are mined with the app closed — waits on the backend becoming reachable again and on publishing this change.

# Selected security findings — December 15
- [x] Require verified entitlement for paid persona robot bundles and active-admin-only security/mining reads. Live policy/function readback and 19 focused tests pass; full suite has 450 passes with two unrelated live search checks timing out.

# Crypto-only direct payments
- [x] Add owner wallets, private payment intents, atomic replay-safe 30-day entitlement confirmation and paid-price guards; browser write/confirmation privileges denied.
- [x] Replace legacy checkout and custodial screens with five-network checkout, payout wallets and subscription renewals; retire custodial sending and preserve historical records.
- [x] Verify RLS and real allocation/confirmation logic on isolated records; 446 tests pass. Signed-in owner wallet and monthly price saves read back, buyer checkout shows exact amount, QR and timer and remains locked without payment; mobile/desktop checks pass. Test records removed. Automatic compilation clean; manual typecheck not run under platform rules.
- [ ] Verify funded transfers on all five networks and a live paid renewal — requires real payment evidence; no customer funds or AI quota spent.

# Mining progress controls — December 12
- [x] Remove master/per-job Resume, Retry, Continue Now and Mine Next controls without changing mining execution or permissions.
- [x] Move saved error details into a collapsed-by-default, localized Show/Hide Log. Signed-in mobile/desktop checks confirm real saved error visibility only when opened; 429 tests pass, compilation clean.

# Selected security findings — December 9
- [x] Block suspended administrators from privileged reads and writes; block suspended mining writes and worker execution. 411 tests pass; applied restrictive policies confirmed in the database; signed-in active admin dashboard reads successfully. Suspended authenticated end-to-end checks are unavailable because the sandbox cannot assume that role; policy and guard tests cover the rules.
- [x] Persona deletion cleans room seats and turns only in rooms the owner owns.

# Video mining recovery — December 9
- [x] Apply the video-only 3.5 Flash-Lite → 2.5 Flash chain with 25-second abortable attempts and immediate transient/model-error failover; preserve text choices, account keys and denial handling.
- [x] Re-queue exactly the five identified stale jobs, preserving checkpoints; verify deployed atomic six-minute stale recovery and timestamp-checked writes without changing lease duration.
- [x] 401 tests pass, zero failures; automatic compilation clean. Signed-in monitor and database readback confirm Finance 1→2 and Sapolsky 8→9 checkpoints; three other jobs returned empty analyses, not stuck locks. Manual tsgo omitted under platform rules. Publish to apply the new chain to scheduled mining; full completion is not claimed.

# Social architecture — Step 4
- [x] Harden hierarchical Back navigation and preserve URL tabs.
- [x] Add localized loading, empty, retry and missing-page states; polish mobile sheets and story cleanup.
- [x] 389 unit tests pass; automatic compilation/type verification is clean. Real checks verified external-history Project → Persona → Account → Home, in-app Back, retained tabs, owner archive reads, follower sheets, close/scroll cleanup, 16px edit/search inputs, EN/MN/KO on all three pages, 320px/1280px layouts and missing-page returns. No data or RLS changes; manual tsgo omitted under platform rules.

# Social architecture — Step 3
- [x] Preserve expired stories in an owner-only archive; allow owner-controlled featured stories and explicit deletion.
- [x] Connect active-story rings and fullscreen viewing across Profile, public Account pages, Chats, and Community.
- [x] Add localized archive grid, Pin/Unpin, creator navigation, story progress, tap/swipe controls, and compact empty Chat story action.
- [x] 383 unit tests pass; automatic compilation is clean. Real mobile/desktop checks verified upload, active rings, loaded viewer/archive media, expired-story retention, Pin/Unpin, creator links, tap and real swipe-down navigation, signed-out public viewing without owner controls, explicit deletion, and the 320px compact Chat action. All temporary story rows and media were removed; manual tsgo omitted under platform rules.

# Social architecture — Step 1
- [x] Add safe public Account, Persona, and Project lookups with published-content and owner-only visibility.
- [x] Build dedicated `/u/$handle`, `/persona/$id`, and `/project/$id` pages with localized navigation, stats, sharing, and existing Follow/Chat/Mind actions.
- [x] Connect Search, Home, Chats, and Share links to the dedicated pages and exact videos without changing playback or mined data.
- [x] 376 unit tests pass and automatic compilation is clean. Mobile/desktop checks verified canonical copy links, Search/Feed/Chat navigation, exact-video playback, both Mind dialogs, Follow/Unfollow cleanup, one-way Chat denial, anonymous public access, private-draft denial, and safe not-found states. No AI calls or mined-data changes; manual tsgo omitted under platform rules.

# Shared photos
- [x] Unify profile, feed, search, chats, sharing, and comment/review images.
- [x] Add compressed photo controls with owner-scoped writes, confirmation, and conditional Undo.
- [ ] Create public avatars bucket: storage service still reports public_buckets_blocked after the owner reported enabling public storage.
- [x] Verify profile/project saves and Undo through real account permissions with isolated storage simulation; verify persona photos match Chats/Search, video fallback, anonymous denial of private photos, and 320/440/1280px layouts. Real public uploads remain blocked by the storage setting above.

# Roadmap

## Unified chat and group-room cleanup — December 7
- [x] Remove the floating Robot Chat launcher app-wide; preserve on-demand assistant/Operator tools in the regular composer and settings.
- [x] Add two-person/Mind stacked avatars, member-only missing-Mind filtering without raw UUIDs, and move moderator/roster/order controls into settings.
- [x] Use dark pending cards, compact image thumbnails and a composer tools menu for Mind sharing, Auto-Build and assistant actions; localized EN/MN/KO labels and existing permissions retained.
- [x] 372 unit tests pass and automatic compilation is clean. Signed-in isolated room checks passed at 440px and 1280px: valid built-ins remained while raw persona UUID and deleted CTS references disappeared; image upload/send/readback, pending thumbnail/card, assistant open/close, stacked header/list avatars and room deletion verified. No Mind reply or Auto-Build generation was invoked; all temporary rows were deleted. Manual tsgo omitted under platform rules.

## Instant categorized chat search — December 7
- [x] Add 16px search input, clean search mode, localized Personas/Accounts/Projects/Chats groups, instant prefix-first filtering, and 150ms remote lookups.
- [x] Open the selected Mind, project, account, or existing chat directly; add image fallbacks and sufficient bottom clearance.
- [x] 359 unit tests pass, zero failures; automatic compilation OK. Signed-in 320/440/1280px checks verified fast typing, @/# filters, grouped existing chats, project chat opening, loaded images, broken-image fallback, no horizontal overflow, and last-row clearance after scrolling. No AI calls or data writes; manual tsgo omitted under platform rules.

## Compact Share experience
- [x] Compact bottom sheet with localized target switching, chat chips, and external actions.
- [x] Canonical Evermind video/project/creator links and secondary Tune feed access.
- [x] Verify real chat delivery, deep links, 320/440px mobile and desktop layout, external payloads, and 352 unit tests; automatic compilation clean.

## Mobile Home Feed refinement — December 6
- [x] Uniform 24px action icons, 48px targets and 16px spacing; retain existing actions without inventing unavailable engagement counts.
- [x] Reserve bottom-left creator/chip/caption space with right clearance, dynamic subtitle clearance and a subtle contrast scrim; move the live mining indicator above feed content. The assistant launcher is already hidden on Home.
- [x] 345 tests pass, zero failures; automatic compilation reports build OK. Signed-in real feed verified at 320/440/1508px: 24px icons, 48px targets, 16px gaps, no horizontal overflow, subtitles clear the caption and rail; CC settings, expanded caption and sharing open successfully with no runtime errors. Manual tsgo omitted under platform rules; no AI calls or data writes. AGENTS.md is over its protected budget, so no architecture note added.

## Encoding and timer integrity — December 6
- [x] Confirm the three named files are valid UTF-8 with no NUL or replacement characters; leave encoding unchanged.
- [x] Gate recurring browser work with the existing visibility helper, stop idle mining queries, explicitly disable hidden query polling, and remove speech cancellation polling/listener retention. Preserve active media stop checks; cancel local voice extraction on creator-page unmount. Exported standalone HTML/bot template timers are not active app timers and remain unchanged.
- [x] 345 tests pass, 0 fail; automatic compilation OK. Real signed-in mining monitor: idle has no timer, live has one 4-second timer, hidden tab makes zero new polling requests for 16 seconds, returning refreshes, navigating away removes the monitor timer. Test records removed; no AI calls. Manual tsgo not run under platform rules. Two encoding-only files are untouched; use-mind-call.ts remains clean UTF-8 with surgical camera-timer changes. Architecture-note save skipped because protected AGENTS.md is already over its size budget.

## Upload consolidation and neutral recall — December 6
- [x] Share upload/mining retries, retain the selected category, and show audio decode warnings after a 45-second timeout.
- [x] Remove creator-specific recall terms, key mapped tree fragments, and remove the specified dead paths.
- [x] 339 unit tests pass, 0 fail; automatic compilation OK. Signed-in private upload verifies the robot category, audio warning, non-retried conflict, and persisted job error on mobile/desktop; temporary records/files removed. AI requests intercepted before execution. Full successful AI mining was not run; manual tsgo omitted under platform rules. Architecture-note save skipped because AGENTS.md is already over its protected size budget.

## UI latency and legacy credentials — December 6
- [x] Analytics refreshes once per 30 visible seconds, single-flight, with no one-second render timer; 90 hidden seconds produce zero reads and returning refreshes once.
- [x] Editors, robot deployment and DiagnosticChat load behind lazy/Suspense only when opened; lightweight Architect launchers no longer import the chat. KnowledgeGraph is already unused with zero live imports, so no replacement map or dead wrapper was added.
- [x] EngineHub keeps selection-only preferences and the canonical account API manager. Browser uploads receive transient owner-only Gemini lanes via user-ai.server.ts; signed-in UI never falls back to legacy credentials. Legacy keys remain migration-only/read-only pending rows. Gemini query-string keys and the obsolete device thinking pass removed; RLS and account role logic unchanged.
- [x] 330 tests pass (all original 325 plus five credential regressions), 0 fail; automatic compilation OK. Real signed-in tests verify mining excludes chat-reserved keys while both stay visible in API Manager, nonempty Analytics timing, on-demand robot/assistant/editor downloads, mobile/desktop editor opening and no runtime errors. Private test fixtures removed; no AI calls made. Manual tsgo omitted under platform rules.

## Database indexing and multi-user mining — December 6
- [x] Add three hot-path indexes and service-only, atomic, distinct-user job claims preserving creator overrides and upload exclusion.
- [x] Run up to five independently leased checkpoints concurrently; retain independent single-flight maintenance turns and quota isolation.
- [x] Clear duplicate job results only after a durable completed vault link; preserve partial/restarted work.
- [x] Keep native players within the active card's immediate neighbours; preserve the existing stricter active-only YouTube safety.
- [x] 325 tests pass, 0 fail; real claim function verified on isolated temporary database rows (five distinct oldest users, lease safety, upload/pause/stop/quota exclusion, service-only access). Cleanup and lossless archive tests pass; signed-in desktop/mobile feed windowing verified and fixtures removed. Automatic compilation OK; manual typecheck omitted under platform rules.
- [ ] Validate 1,000 concurrent users and five real AI-key calls — requires an approved load-test environment and working test keys; no customer data, AI quota or Lovable AI credits used for testing.

## Selected security findings — December 6
- [x] Protect accuracy and video views against creator-written inflation; preserve legacy data without presenting unverified scores.
- [x] Guard mining project/persona references and privileged persona binding by owner.
- [x] Require catalog purchases and subscriber-project access for normal and challenge chats, including persona aliases.
- [x] 319 unit tests pass; signed-in tests reject forged scores, inflated views, foreign mining references and unpaid catalog chat/challenges; ordinary edits and owner persona access remain allowed. Temporary fixtures removed, no AI calls made.
- [ ] Four external website/custom AI endpoint findings await approval before restricting user-facing link reading or custom providers.

## Mind chat latency and minor logic fixes — December 6
- [x] Cache the deterministic project persona/Core Brain with owner-scoped source freshness checks; refresh after full video finalization and preserve existing context.
- [x] Correct Mongolian word-bridge regexes and require a 600-second session for longest_talk.
- [x] 315 unit tests pass, 0 fail; cold/warm/stale, 701-video coverage, concurrent rebuilds and owner isolation verified with the real loader against a database contract. Automatic compilation reports build OK; manual typecheck omitted under platform rules. No AI calls added or run.
- [ ] Verify live cache persistence and warm latency — real 1,082-video project probes hit database statement timeouts, then the database connection pool became unavailable; no live speed improvement is claimed.

## Remaining critical security fixes — December 6
- [x] Apply the seven uploaded QR, payout, confirmation, cron, sequence, audit and health fixes with surgical diffs; migration applied and generated types refreshed.
- [x] 306 tests pass, 0 fail; automated compilation OK. Real test-account requests reject all four unconfirmed writes; atomic/inverse/concurrent sequence swaps persist correctly and fixtures were removed. Local QR renders without external QR requests using a browser-only checkout fixture. No AI calls or funds transfers performed; manual typecheck omitted because platform compilation is automatic.
- [ ] Verify funded checkout unlock and an AI audit with configured account keys — requires payment evidence and a test account with working core_brain credentials; no customer funds or AI quota spent for verification.

## Visual Search & Discover — December 6
- [x] Add sticky search, six owner-tagged recent terms, popular topics, visual video grids and Top/Videos/Creators/Projects/Topics tabs; preserve lightweight reads and sharing.
- [x] 295 tests pass; automatic compilation OK. Real signed-in searches, six-term persistence/Clear, all tabs, share dialog and clicked-video player verified. EN/MN/KO empty states and 320/390/1508 layouts verified; sticky form remains visible and last row clears dock. Manual typecheck omitted because the platform runs it automatically; no AI or mined-data writes.

## Language placement and Mind feedback — December 6
- [x] Move the app language selector to Profile → More; leave video CC unchanged.
- [x] Separate comments and reviews, add rating breakdown/filter and collapsible review/spec forms; preserve tables and permissions.
- [x] 293 tests pass; automated typecheck/build OK. Signed-in EN/MN/KO settings and real comment insert/delete verified; temporary comments removed. Mobile/desktop review breakdown/filter verified with browser-only data.
- [ ] Verify a real eligible review upsert — test account is rejected by existing review RLS (403); permissions and existing records intentionally unchanged.

## Uploaded mobile overlap and minor bug fixes — December 6
- [x] Apply the seven requested surgical UI, metadata, thumbnail and stale-deletion fixes.
- [x] Run all unit tests (290 pass) and verify signed-in mobile/desktop pages, earnings, notifications and Mind modal without changing existing user data; deletion is regression-tested, not executed against saved Minds. Preview build OK; manual typecheck omitted because the platform checks compilation automatically.

## Restart four short mining benchmarks — December 5
- [x] Stop the owner's three active long-video jobs through the canonical authenticated controls, preserving saved checkpoints and Minds.
- [x] Start fresh watch-mode jobs for Code Review: C (10:13), TanStack SSR/RSC (10:06), Postgres Explain (10:17), and TDD (10:26), using existing owned projects and account Gemini free-tier keys; database readback confirms all four entered running state with zero old results.
- [x] Keep completed source jobs and existing Minds intact for comparison; no bulk old-video re-mining or application code changes.

## Comprehensive miner evidence fixes — December 5
- [x] Share conservative timestamp/code normalization and structured demo/scope/context metadata across extraction paths; retain raw cleaned content and mark out-of-window times unverified rather than guessing.
- [x] Preserve file evolution and genuine subscription code; deduplicate only matching nearby captures and label demo/partial evidence in chat. Ambiguous bare numeric prefixes remain intact rather than corrupting real code.
- [x] Harden both mining prompts without item quotas or invented full files; version deterministic outline extraction to V4 and prevent the writing-up pass replacing watched screenItems.
- [x] 268 tests pass, including ingestion → chunk merge → outline → query-ranked chat fixtures; preview build OK. No AI calls or stored-Mind rewrites were performed for this verification.
- [ ] Certify four-video footage-to-JSON accuracy before old-video re-mining — requires fresh post-update mining and complete footage comparison; no bulk re-mine in this request.

## Project episode dots — November 30
- [x] Add one selectable dot per episode using the existing project order and cached list, without changing saved content.
- [x] Verified first/last/repeated selection on a real 83-episode project, unchanged vertical position, desktop/mobile screenshots, no browser errors, and 245 passing tests.

## One-video outline quality — November 28
- [x] Improve typography/whitespace matching without accepting paraphrases or cross-value quotes; expose rejected evidence and version checkpoints
- [x] Rebuild the selected ChatGPT-3 video with the owner's free Gemini key, add a source-audit pass and verify saved readback without changing mined Minds
- [x] 227 tests pass, preview build OK; signed-in Prisma search returns the project
- [ ] Certify semantic completeness before spreading this extraction to other videos — source audit still produces unsupported classifications and rejects some quotes; not certified or rolled out

## One completed project outline — November 27
- [ ] Process all saved JSON for the 18 completed Full-Stack SaaS videos using only the owner's free Gemini keys; preserve original Minds
- [ ] Save evidence-grounded outlines, mistakes/fixes, prerequisites, recommendations and keyword indexes with full-input coverage records
- [ ] Verify all 18 saved entries, search and a real project chat response

## Upload session — displayed step 3
- [x] Reuse upload/record tabs and live mining monitor in the mining step, with independent Show/Hide controls and no duplicate handlers or jobs
- [x] Verify signed-in controls on desktop/mobile and run existing tests (219 pass, 0 fail); no new upload or funds transfer performed

## Crypto checkout currency regression — November 22
- [x] Read creator pricing, feed/plan picker, export prices, checkout, proof/approval, sales, usage analytics, wallet sending, address-waiting/hourly queues and database definitions; no payment-processing database functions exist
- [x] Fix currency-mixed sales totals and usage payout deductions, price hints, and source-currency checks before queueing or sending creator/cold-wallet transfers; block invalid crypto proof/manual approval without rewriting settled records
- [x] Confirm non-dollar prices are treated as USDT without conversion
- [x] Guard new orders, reused orders, verification and displayed payment details; preserve creator prices
- [x] 201 tests pass; signed-in checkout and browser currency/earnings rules verified; simulated checkout error checked on desktop/mobile without QR or verification controls; build OK
- [ ] Verify a real non-dollar paid checkout — no published non-dollar fixture exists; creator prices left unchanged and no funds transferred
- [ ] Verify live outgoing transfers and external card charges — no funded payment test performed; orders and payout tables are empty; no payment settings changed

## Group-room build speaker regression — November 17
- [x] Confirm typed coding requests bypass room speaker rules
- [x] Reserve full squad relay for the explicit Auto-Build action; preserve ordinary room selection
- [x] 181 tests pass; signed-in room verified zero calls for unaddressed code and one saved non-relay reply for @Frontend Architect; test room removed
- [x] Sweep related selection paths; Next round now counts the judge within the chosen turn limit

## Uploaded chat integration audit — November 11
- [x] Guard preset IDs and resolve built-in profiles without UUID queries
- [x] Share reactive account-scoped Operator selection and Architect roster across chats, preserving room ownership
- [x] Connect confirmed directives/drafts and safe four-second website fetching; real read-only authenticated checks pass
- [x] Keep automatic health/activity checks read-only and token-free
- [ ] Restore missing 0040 snapshot — platform inspection confirms missing history but cannot reconstruct a unique original; do not fabricate managed metadata
- [x] Run unit tests and authenticated integration checks (167 tests; preset aliases, reactive roster, real web fetch, confirmation guards, mobile/desktop)
- [ ] Verify destructive repairs/publishing live — requires an appropriate active issue and explicit owner action; no source data or public posts changed during audit

## Selectable Operator Mind
- [x] Add account-scoped Operator selector with three labeled archetypes and all 72 owned Minds; preserve separate Sub-Mind roster and room-owner controls
- [x] Ground chat, post drafting and challenge packs in the chosen lens; retain confirmation, ownership and evidence safeguards
- [x] 132 tests pass and build OK; signed-in 75-choice selector, persistence, mined Operator context and desktop/mobile layout verified
- [ ] Verify generated Operator reply, persona post and challenge pack — Gemini returned 429 per-minute throttling during the real chat test; no shared-credit fallback

## Active Architect operator
- [x] Add consent-scoped Auto-Pilot and timestamped activity stream; stopping/closing cancels further work
- [x] Add attached-project mining, evidence fusion/Core Brain preview, post draft/publish with Undo, and three-level challenge tools
- [x] 126 tests pass; build OK; signed-in project selection, draft validation, natural-chat confirmation/cancel, and mobile layout verified
- [ ] Verify post publishing — tested finance Mind lacks a stored mental model with a usable video timestamp; no evidence invented or post published
- [ ] Verify live automatic repair, next checkpoint and full challenge pack — not executed to avoid changing mined evidence or spending customer-key quota during verification
- [x] Add unpublished-project video draft suggestions; publication remains manually confirmed, never automatic

## Attached Mind repair directives — November 10
- [x] Add account-scoped Architect roster and room moderator roster controls
- [x] Inspect attached owned Minds without AI; execute revalidated project-specific directives only after confirmation
- [x] 122 tests pass, preview build OK; authenticated roster persistence/removal and one evidence-layer repair verified; desktop/mobile dialog fits

## Finished Minds during active mining — November 10
- [x] Confirm finalization is starved while mining candidates exist
- [x] Alternate independent saving and mining invocations; restore partial checkpoint saves
- [x] Completed/partial save regression coverage; 113 tests pass, preview build OK; authenticated checkpoint then partial vault save succeeded with 20 queued jobs
- [ ] Verify published worker uses the revised scheduling — requires publishing; signed-in project list readback was intermittent

## Project monitoring — November 8
- [x] Confirm production mining CPU-limit failures and phone-only chat dismissal issue
- [x] Make minimized chats dismissible on touch screens and verify persistent removal; 104 tests pass
- [x] Bound mining to one checkpoint and independent leased maintenance; lightweight candidates and durable cursors
- [x] Preserve timing output with linear processing; 108 tests pass, authenticated worker and overlap guards verified
- [ ] Verify a new AI checkpoint and published CPU-limit recovery — all 247 jobs are already done; updated code not published

## Consolidated mining fix
- [x] Harden bounded Gemini/key cascade and configured text-provider fallback; no shared credit fallback
- [x] Prioritize awaited checkpoints, preserve leases, and bound retry cooldowns
- [x] Verify private native playback; share storage upload helper and preserve visible upload failures
- [x] Add stored-transcript/visual evidence fusion and explicit legacy deepening
- [x] Upgrade requested Ramsay vault; preserve 14 screen items and 10 actually stored embodied primitives; include all project vaults in synthesis
- [x] Reset owner's stalled jobs preserving checkpoints; 104 tests pass and signed-in playback works
- [ ] Verify new Gemini checkpoint and project Core Brain readback — provider overload and authenticated data-read timeout remain blockers

## Mining pipeline recovery
- [x] Keep browser mining requests alive, poll every eight seconds, and recover two-minute stale leases
- [x] Bound native decoding and extraction, verify private uploads and visible native job progress
- [x] Reset the requesting owner's stalled jobs without losing checkpoints and run all tests
- [ ] Verify a successfully completed real AI checkpoint — Gemini currently returns high-demand errors

## SEO findings
- [x] Inspect the stored Explore/Profile heading finding against current pages
- [x] Add a multilingual descriptive Profile heading; preserve Explore's redirect
- [x] Verify signed-in page headings, 43 existing tests and nine passing SEO foundations checks
- [x] Inspect content-page metadata and fill missing app-connection page tags

## Community comments
- [x] Add comment/reply and like storage with owner-scoped writes
- [x] Add multilingual live comment threads to Community posts
- [x] Verify posting, replies, likes, deletion and RLS configuration

## Step 3 — Mind call and chat reliability
- [x] Stop late camera/microphone permission results and cancelled call work
- [x] Limit recalled knowledge to eight relevant topic chunks without trimming conversation history
- [x] Release stalled room turns after 45 seconds while preserving moderator control
- [x] Run focused tests and verify signed-in late-permission cleanup and real 45-second RPC recovery

## Universal in-app sharing
- [x] Friends and recent rooms, optional message, external sharing
- [x] Explicit Mind invitation to owned rooms with Undo
- [x] Rich shared content cards and share triggers across content surfaces
- [x] Verify signed-in room sending, invitation/Undo, and mobile share sheet

## Room moderator and sharing upgrade
- [x] Owner-only manual turns and persistent message queue
- [x] Room name/avatar settings and friend/Mind participant management
- [x] Private image/video uploads and interactive shared Mind cards
- [x] Verify database permission guards, queue rules, and signed-in room experience

## Deep branch chat
- [x] Expose every nested Root branch and move focus to the selected child
- [x] Retrieve focused branch facts without unrelated generic-word matches
- [x] Verify nested progression and fact recall

## Per-topic chat progression
- [x] Replace contextless interview starters with topic openings
- [x] Follow each topic through development and optional conclusion; restart on topic change
- [x] Connect Root branch selection and verify multilingual progression without changing saved knowledge

## Visible chat translation
- [x] Translate displayed chat messages and suggestions only; preserve original saved text and proof links
- [x] Verify selected-language display and unchanged outgoing/saved messages

## Vault ownership and project stability
- [x] Keep My Vaults scoped to the signed-in owner and selected persona
- [x] Show Step 3 mining choices only from the selected persona and saved project
- [x] Prevent mining and background finalization from creating projects
- [x] Require the owner to save and select a project before mining
- [x] Consolidate Digital Diary of Arika videos into the owner-created Arika mind project

## Permanent video deletion and multi-display feed
- [x] Delete the video, saved brain/version data, mining jobs, feed card, and interaction records together
- [x] Refresh every affected view immediately after deletion
- [x] Scale the vertical feed across phone, tablet, 1080p, 2K, and 4K displays

## Gaming Mind (Minecraft clone)
- [ ] Creation type "Gaming Mind" + mining schema (skills, tactics, decisions, tutorials, commentary voice) + vision-capable AI pool
- [ ] Gameplay tab in vault to inspect mined skills/tactics/tutorials
- [ ] Coach mode: watches and hears your gameplay, teaches and advises — never plays
- [ ] Teammate bot: Mineflayer agent that plays with you in a Minecraft Java server, driven by the mined mind; no watching, partner only
- [ ] Chat + voice call for the gaming mind
- [ ] Token-scoped gaming mind package export (mirror robot package security)

## Per-account privacy (each customer their own space)
- [x] Clear every private screen the instant the signed-in account changes
- [x] File private lists (vaults, minds, versions, jobs, notifications, content) under the owner
- [x] Give every browser-stored record an owner and erase it on sign-out
- [x] Projects and mined videos private until the creator publishes them
- [x] Owner filter on every edit/delete sent from the app
- [x] Gemini key test limited to two calls, stops on rate limit
- [x] No server-stored or shared AI key in any chat path
- [x] Require the active owner on every remaining project, persona, and graph mutation
- [x] Make “Move to feed” publish the selected video’s project
- [x] Refresh Groq key testing so retired models do not reject valid keys

## Knowledge map built for 1000 videos
- [x] Project is the unit — one project, one knowledge space, never mixed
- [x] Three zoom levels (project topics → videos → one video's concepts) with a hard node cap
- [x] Concept index table written as mining finishes, rebuildable for old Core Brains
- [x] Table view with search, paging and bulk move / feed-or-training / delete
- [x] Persona level shows project cards with counts instead of one huge canvas

## Full control over mined videos, projects and personas
- [x] Bulk move videos to another persona or project, or into a brand-new project
- [x] Split selected videos off into a new project; merge one project into another (same persona)
- [x] Remove videos from a project without deleting (Unsorted holder + Not filed strip)
- [x] Rename persona (name, handle, bio) and project (title, description, cover)
- [x] Rename a video, re-mine selected, select all of one kind, 10-second Undo on moves

## API Manager as the real AI control centre
- [x] Make account-saved keys the single source used by every device and job
- [x] Wire all compatible text providers to translation and chat
- [x] Keep full-video mining on Gemini and rename face cloning to video-call sight
- [x] Add per-role key selection, automatic fallback setting, and end-to-end checks
- [x] Prove no AI job can call Lovable AI credits
- [x] Route Core Brain generation through the account resolver
- [x] Keep unavailable keys visible in role choices and test the assigned key without hidden Gemini fallback
- [x] Never cache failed subtitle output as a successful translation
- [x] Remove old device-only Gemini bypasses from chat, diagnostics, subtitle repair and mining setup
- [x] Route game-camera coaching through the video-call vision assignment, not the text-chat assignment
- [x] Make mining resolve its assigned account key and remove the obsolete Engines alert
- [x] Stop English pages translating themselves and wasting the user's quota
- [x] Treat Gemini per-minute throttling as a short cooldown, not daily exhaustion
- [x] Use Gemini Flash-Lite without hidden thinking tokens for translation
- [x] Make failed translation responses retry or show the real error instead of caching original text
- [x] Route Mind Auditor through the selected Core Brain AI
- [x] Add a separate text-engine role for organizing mined video notes
- [x] Let mining switch to another saved Gemini key when the selected key reaches its limit
- [ ] Verify real translation, Core Brain, chat, video mining and voice behavior through a signed-in customer account

## Chat audit and repair
- [x] Preserve real conversation turns and complete history when asking the selected AI
- [x] Reject empty AI replies instead of displaying an ellipsis
- [x] Use only the persona owner's transcript lines for voice samples
- [x] Show a Gemini recommendation for chat without changing the user's selection
- [x] Refresh missing personality data only on explicit user action, with Undo
- [ ] Pass the Elon chat flow twice on mobile with Cyrillic Mongolian replies

## Talk and play with Technoblade now
- [x] Persona rename must reach the project, chat self-intro and every mined file automatically
- [x] Fix the stale "Technobkade" name on the Technoblade project
- [x] Voice call + Game Coach usable right now for the gaming mind

## Voice calls that anyone can use
- [x] Understand any language the caller speaks, including mixed sentences
- [x] Reply in the same language the caller just used
- [x] Free voice reply with the phone's own voice when no paid voice is set up
- [x] Replace tap-to-call recording with hold-to-talk and release-to-send
- [x] Improve casual Khalkha Mongolian and mixed-language transcription

## Feed sequence and recommendations
- [x] Let creators control the video order inside each project
- [x] Swipe right for the project's next/newer video and left for its previous/older video
- [x] Rank the main feed with popularity, freshness, quality, and creator diversity without AI credits

## Monochrome glass look
- [x] Remove orange from the whole app (black / white / grey only)
- [x] Floating frosted-glass dock with five icons and no labels
- [x] Move My Vaults into Profile
- [x] Stop the phone status bar covering pop-up titles and close buttons
- [x] Real see-through frosted glass on the bottom bar (not flat grey)
- [x] Language button becomes icon only, no text
- [x] Like / chat / call / reviews become floating glass icon buttons
- [x] Remove the Assets button and the duplicate speaker button
- [x] Hide videos YouTube refuses to play instead of showing an error card
- [x] Clean the leftover YouTube logo / "More videos" strip
- [x] Cancel a subscription from the Subscribed button

## Feed polish and everyone-is-a-creator
- [x] Remove the Evermind label chip from the top of the feed
- [x] Rotate / fullscreen button on landscape videos only
- [x] Replace the star review icon with a clearer one
- [x] Change profile picture from the Profile page
- [x] Post stories (24h) — Posts & stories page, opened from Profile
- [x] Write text/photo posts that appear on the Posts & stories page

## Social chat (people + Minds)
- [x] Chat tab in the dock; inbox with group rooms + every Mind chat from videos (MD/JSON export)
- [x] Group rooms: create/delete, invite code, people admin/member/remove, leave
- [x] Minds in rooms with roles (debater/judge/host/creator twin), @mention / round-table / relevance modes, turn limit, pause/continue
- [ ] Share button on feed videos → send to a room or Mind
- [ ] Direct messages between two users; viewer/creator community rooms

## Miner repair (Oct 2026)
- [x] 15-minute mining parts for new jobs; each mined part records its own time range
- [x] Subtitle lines confined to their part (MM:SS:frames rescued, strays dropped, foreign-script AI summaries kept out)
- [x] Player ignores clocks past the video end
- [x] Chat uses mined knowledge nodes; 3-letter creator names (CTS) recognised
- [x] Vault "Subtitle timing" shows problems per part + one-press "Fix with Gemini"
- [ ] Mine 2 parts at once (deferred: needs a safe claim per part so two runners never save over each other)

## Miner journal and persona identity
- [x] Miner writes a detailed timed journal (speech, actions, screen text, chat, donations)
- [x] Persona name auto-passed as Mind Owner; reaction-video voices kept out of Mind, face and voice clone data
- [x] "Who is the persona?" picker per video to assign heard voices to the persona

## Older video outlines — November 29
- [x] Background worker upgrades older finished videos to full outlines on free Gemini keys, one checkpointed segment per turn.

## Miner evidence contract completion
- [x] Explicit metadata and nested lessons contracts across mining paths; preserve unresolved reviewed problems without inventing fixes or Q&A.
- [x] Safe REPL cleaning, retained descriptive evidence, and metadata/steps propagation through outlines.
- [x] Regression tests for subtitle-to-transcript preservation and the full normalize → merge → outline → chat flow; 287 tests pass and signed-in read-only processing of all four saved benchmark jobs succeeds.
- [ ] Fresh four-video footage validation after these changes; blocked on a new mining run and footage audit, not satisfied by old saved output. No re-mining or saved-Mind rewrites performed in this implementation.

## Social architecture — Step 2
- [x] Complete account profiles with interactive follower/following sheets and optimistic follow controls
- [x] Add visitor/owner action bars, account editing, sharing, block/report and Story Archive access
- [x] Polish Personas, Projects, Videos and owner-only Saved/Reviews tabs in EN/MN/KO
- [x] Verify privacy, persistence, tests and mobile/desktop layouts; 381 tests pass and signed-in browser flows completed without leftover Follow records

## Persona-first profile and mobile performance
- [x] Verify and fix the three monitoring findings: global search paging, avatar fallback, Robot release metadata; 418 tests pass, old-project search and signed-in empty-directory photo fallback verified. Robot publishing was not performed on real user data.
- [x] Persona-first three-column account grids and shared swipe carousels with restored position.
- [x] Owner-private unified persona/project/video bookmarks.
- [x] Cached social navigation, bounded grid rendering, gentle mining polling and secondary code splitting.
- [x] Run unit tests and signed-in mobile verification; commit changes.

Verification: 406 tests pass; automatic compilation is clean. Signed-in profile/public-account grids load 24 then 48; all three bookmark types survive reload; video Back restores slide 2/12. Manual tsgo was not run under platform verification rules; physical-device 60fps is not measured.
