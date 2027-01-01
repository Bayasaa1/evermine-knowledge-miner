# Evermind A–Z Deep Audit Queue

> Orchestrated by `/audit` (or `шалгаад зас`) in `AGENTS.md` using `.agents/skills/deep-audit-debate.md`.
> One domain is audited, debated, fixed, proven with tests, and reported per `/audit` run.

- [x] Domain A: Security, Auth (Lovable + Direct Supabase), DB Schema, Migrations & RLS
- [x] Domain B: Knowledge Mining Pipeline, Queues, Leases, Retries & Cron Jobs
- [x] Domain C: Autonomous Agent Runtime, Connectors, Approvals, SSRF & External APIs
- [x] Domain D: Core Product Logic (Vault, Minds/Personas, Chat, Talk-to-Mind, Feed/Stories, Billing/Wallets)
- [x] Domain E: Frontend UX, Routing, Error/Empty States, EN/MN/KO i18n, Performance & Live Dev-Server Smoke Experiments

## Phase 0 — Active Follow-Up Findings (2027-01-01)
- [x] **P0-M1 (`MiningAutoResume` ignores global pause & loops on failing jobs):** Fixed in `src/lib/mining-jobs.ts`, `src/lib/mining-jobs.functions.ts` (`readMiningControlGate` + `getMiningControlGate` via `supabaseAdmin` fail-closed before any job claim, `failureRetryAfter` exponential backoff + 30m `model_unavailable` cooldown), and `src/components/mining-auto-resume.tsx` (hard gate check + immediate stop on `res.paused` + per-job client exponential backoff). Temporary DB pause `public.mining_control.mining_paused = true` remains active.
- [x] **P0-M2 (Video mining `"Google changed its free Gemini models..."` masking 503 vs 404):** Fixed in `src/lib/video-mining-models.ts` (`SKIPPED_VIDEO_FALLBACK_MODELS` skips deprecated `gemini-2.5-flash` by default, 1-hour `MODEL_404_BREAKER_OPEN_MS` on HTTP 404, `classifyVideoMiningError`, preserves primary 503/429 over fallback 404) and `src/lib/user-ai.server.ts` (`raiseForGemini(res, model)` reports exact model name & status; fail-closed catalog check).
- [ ] **P0-M3 (230 stale `2026-11-21` jobs reconciliation vs `ever-mind.dev`):** `mkkrcfiyckjgxqfuexqu` holds 230 unfinished jobs (`6 running` + `224 queued`, `already_has_vault_id = 0`, across 4 projects: 81 / 68 / 64 / 17) from before the `2026-12-16` split. Checked local drives (no backup JSON present locally); closing stale jobs as `stopped` without touching `done: 500`, `11,000` `mind_vaults`, or `15` `gemini` keys.
