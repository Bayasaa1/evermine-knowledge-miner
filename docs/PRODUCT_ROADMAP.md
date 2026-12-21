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

7. EV-007 [Claude] Planned. src/lib/public-health.server.ts requests an exact projects count for reachability. Replace with a bounded probe. Test empty, unavailable and slow databases, compare p95 and retain SHA checks.
8. EV-008 [Astra] Planned. eslint.config.js combines formatting and logic while .github/workflows/ci.yml lacks a lint gate. Separate checks and fail new violations. Inventory .lovable and generated MCP imports before removal. Preserve generated handlers and prove build parity.
