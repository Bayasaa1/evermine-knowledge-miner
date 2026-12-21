# Evermind v2 queue

[GOAL] Execute Roadmap Phase 1 selects only the ordered rows in Phase 1. Substitute 2 or 3 for later phases. Astra checks prerequisites and records evidence per row, then advances Planned → Running → Verified after live QA or records Blocked with cause. Never fabricate reviews when workers are offline. Link releases in VERSION_LOG. Targets below are acceptance criteria, not measured results.

## Phase 1 — Mobile speed and polish

1. EV-001 [Antigravity] Planned. src/routes/index.tsx maps every item and swallows play rejection. Window cards while preserving scroll snap. On 100 items keep at most 7 cards, three nearby players and one audible player. Confirm retry after blocked autoplay, pause on chat and recovery after seek.
2. EV-002 [Antigravity] Planned. src/components/feed/FeedSafari.module.css and FeedAndroid.module.css use 9px labels and different bottom offsets. Apply DESIGN_SYSTEM with 44px touch targets. Check no rail, seek or caption collisions at 360×640, iPhone and Pixel sizes.
3. EV-003 [Astra] Planned. src/routes/auth.tsx gates provider buttons on busy state only. Verify provider availability before showing OAuth. Profile src/routes/__root.tsx and vite.config.ts chunks. Preserve email hydration and reduce cold JS bytes against a recorded baseline.

## Phase 2 — Intelligence

4. EV-004 [Claude] Planned. src/components/agent-runner.tsx silently catches a joint initial fetch. Isolate connector and run failures. Simulate offline connectors and verify history stays usable, with retry and no duplicate writes in connectors-hub.tsx.
5. EV-005 [Claude] Planned. src/lib/assistant-chat.server.ts selects recent records then truncates JSON. Rank relevant owner-scoped context within budget. Test cited older matches and exclusion of other users.
6. EV-006 [Antigravity] Planned. src/components/mining-monitor.tsx slices past jobs at 12. Paginate, show progress and surface retry in mining-master-controls.tsx. Verify 13+ jobs and idempotent resume.

## Phase 3 — Reliability

7. EV-007 [Claude] Planned. src/lib/public-health.server.ts requests an exact projects count for reachability. Replace with a bounded probe. Test empty, unavailable and slow databases, compare p95 and retain SHA checks.
8. EV-008 [Astra] Planned. eslint.config.js combines formatting and logic while .github/workflows/ci.yml lacks a lint gate. Separate checks and fail new violations. Inventory .lovable and generated MCP imports before removal. Preserve generated handlers and prove build parity.
