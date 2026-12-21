# Evermind v2 queue

[GOAL] Execute Roadmap Phase 1 selects only the ordered rows in Phase 1. Substitute 2 or 3 for later phases. Astra checks prerequisites and records evidence per row, then advances Planned → Running → Verified after live QA or records Blocked with cause. Never fabricate reviews when workers are offline. Link releases in VERSION_LOG. Targets below are acceptance criteria, not measured results.

## Phase 1 — Mobile speed and polish

1. EV-001 [Antigravity] Verified. Live feed of 394 slots rendered 4 initial cards and at most 7 through scrolling. Synthetic Chromium playback harness tested denied autoplay, waiting, retry and one playing video across 14 transitions per profile.
2. EV-002 [Antigravity] Verified. Both mobile profiles passed 12px rail text, 44px minimum rail controls and overflow checks. Extra 360×640 scroll check passed. No native device or external stream certification.
3. EV-003 [Astra] Verified. Email remained enabled after hydration. Supabase reported both OAuth providers inactive and the page showed neither. Combined script requests fell from 155 to 42. See v-20261221-0430-evermind-v2-phase1 in VERSION_LOG.

## Phase 2 — Intelligence

4. EV-004 [Claude] Verified. `agent-runner.tsx` uses `Promise.allSettled` partial loading with isolated Connectors/Runs errors & retries, Connected/Degraded/Offline badges, live step progress, and tool execution history; `connectors-hub.tsx` adds load retry and synchronous write locks. Unit tests verify offline connector isolation & duplicate lock prevention.
5. EV-005 [Claude] Verified. `assistant-chat.server.ts` queries Mind vaults/outlines in parallel, scores older owner-scoped matches within budget, formats readable cited excerpts, and enforces strict `user_id` isolation. Unit tests prove older relevant matches win cleanly and foreign rows are excluded.
6. EV-006 [Antigravity] Verified. `mining-monitor.tsx` replaces the 12-item history cap with paginated full history, processed checkpoint stats, duplicate source warnings, per-job/master retry wiring in `mining-master-controls.tsx`, and direct Assistant Chat handoff (`chats.assistant.tsx`). Unit tests cover 15+ jobs, duplicate detection, and handoff prompts. External Claude review stopped before dispatch (`cloud: false`, 0 tokens). See `v-20261221-0443-evermind-v2-phase2` in `VERSION_LOG`.

## Phase 3 — Reliability

7. EV-007 [Claude] Verified. `src/lib/public-health.server.ts` replaces `count: "exact"` with a bounded `.select("id").limit(1)` probe, fires `AbortSignal` on deadline (`timeoutMs`, default `2500ms`), and exposes safe `Server-Timing` / `X-Health-Probe` headers from `/api/public/health` while keeping the JSON payload intact and uncached. Tests cover empty, unavailable, slow/timeout, zero secret leak, and p95 latency.
8. EV-008 [Astra] Verified. Separated logic rules (`eslint.logic.config.js`, `npm run lint:logic`) from Prettier formatting (`eslint.config.js`), fixed 17 logic lint errors across `src/` so `lint:logic` passes with 0 errors (111 legacy warnings remain visible for `@typescript-eslint/no-explicit-any` and React hooks/refresh), and added `bun run lint:logic` to `.github/workflows/ci.yml`. Inventoried `.lovable` (plan docs/metadata only, zero runtime imports); preserved generated `src/routes/mcp.ts` and `src/routes/[.well-known]/oauth-protected-resource.ts`. See `v-20261221-0455-evermind-v2-phase3` in `VERSION_LOG`.

## Phase 4 — Multi-AI Council

9. EV-009 [Antigravity] Verified. Added Evermind AI Council (`src/routes/chats.council.tsx`, `src/routes/api/ai-council.ts`, `src/lib/ai-council.ts`, `src/lib/ai-council.server.ts`) reusing `chat_messages` (`council:hub`), encrypted per-user BYOK keys, `EV-005` ranked Mind context, and `anthropic-version: 2026-10-21` for Claude. Enforces cost-safe `@mention` routing (default, ignores AI-authored mentions) and 1-round max sequential `roundtable` with single synthesis, graceful missing-key pills, partial failure retry, and token/model badges. See `v-20261221-0503-evermind-v2-ev009` in `VERSION_LOG`.
