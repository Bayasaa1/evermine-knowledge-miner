# Evermind Autonomous Task Queue

> Orchestrated by `/auto` (or `ажлаа хий`) in `AGENTS.md`.
> Owners:
> - `[astra]` — Heavy backend, DB, auth/config, or adapter engineering via `codex exec --approve-for-me`
> - `[hydrogen]` — UI, i18n, Supabase MCP ops, docs, QA, and git commits/pushes executed directly by Antigravity
> - `[human]` — External browser clicks, cloud dashboard logins, DNS cutover, or live account verification

---

## Week 1 — Sprint 1 Foundation (Completed)
- [x] `[hydrogen]` Create Sprint 1 multi-agent architecture, DB migration `0079`, connector adapters, autonomous agent loop, UI (`ConnectorsHub`, `AgentRunner`), and `HANDOFF.md` (commits `0e60744`–`3f841e2`)
- [x] `[astra]` Verify Settings Connectors entry, add `.github/workflows/ci.yml`, move `AgentRunner` into regular chat (`ChatModes`), and audit Lovable exit (`05ac804`)

## Week 2 — Independent Hosting Readiness (`dev.ever-mind.dev`)
- [x] `[astra]` **W2.1:** Audit Lovable dependencies/env vars in `.agents/memory/LOVABLE_EXIT.md`, support `DATABASE_URL ?? LOVABLE_DB_MIGRATION_URL` in `drizzle.config.ts`, fix Windows MCP `vite.config.ts` build, and add `bun run build` to `.github/workflows/ci.yml` (`05ac804`)
- [x] `[astra]` **W2.2:** Create `.env.example` (documenting `SUPABASE_*`, `VITE_SUPABASE_*`, `DATABASE_URL`, `MINING_CRON_SECRET`, and independent host vars with zero secrets), add `wrangler.toml` / `vercel.json` independent hosting configuration aligned with `NITRO_PRESET` and `src/server.ts` forwarded-host safety, and add unit tests verifying env/config guards.
- [x] `[hydrogen]` **W2.3:** Sync pending Drizzle migrations (`0078_require_active_admin_for_mind_specs.sql`, `0079_connectors_and_agent_runs.sql`, `0080_apply_pending_connectors_and_agent_runs.sql`) to personal Supabase project `mkkrcfiyckjgxqfuexqu` via `supabase_mcp`, then verify `list_tables` and `get_issues`.
- [x] `[astra]` **W2.4:** Add an env-gated direct Supabase OAuth path in `src/routes/auth.tsx` (bypassing `@lovable.dev/cloud-auth-js` when `VITE_DIRECT_SUPABASE_AUTH=true`, while keeping Lovable OAuth intact by default) and verify `src/integrations/supabase/cron-auth.ts` works with `MINING_CRON_SECRET` alone; add unit tests.
- [ ] `[human]` **W2.5:** Provision Cloudflare Pages / Vercel staging project for `dev.ever-mind.dev`, configure runtime env vars (`SUPABASE_URL`, `SUPABASE_PUBLISHABLE_KEY`, `SUPABASE_SERVICE_ROLE_KEY`, `MINING_CRON_SECRET`, `VITE_DIRECT_SUPABASE_AUTH=true`), and add `dev.ever-mind.dev` DNS + Supabase Auth redirect URLs.

## Week 3 — Sprint 2: Connector Templates & Hardened Autonomous Runs
- [ ] `[astra]` **W3.1:** Add curated Connector Templates registry (`src/lib/connectors/templates.ts`: Notion MCP, GitHub MCP, Slack Webhook, Custom REST Webhook) and harden `src/lib/connectors/registry.ts` with transient retry/backoff, strict per-call deadlines, and structured duration/error telemetry + unit tests.
- [ ] `[hydrogen]` **W3.2:** Add one-click Connector Template picker to `src/components/connectors-hub.tsx` (EN/MN/KO translations) and update `src/components/connectors-hub.test.ts`.
- [ ] `[astra]` **W3.3:** Add autonomous run resume/timeout recovery helper (`stepAutonomousRun` continuation & stale lease recovery) in `src/lib/evermind-agent.server.ts` and expand `src/lib/evermind-agent.test.ts` for timeout/retry/approval persistence.
- [ ] `[human]` **W3.4:** Live smoke test on `dev.ever-mind.dev`: connect a real external MCP server + Webhook, run a multi-step Autonomous Agent goal, and verify `waiting_approval` → Approve/Reject + Settings persistence end-to-end.

## Evermind v2.0 — Autonomous Intelligence, Connectors v2, Agent UX & Mining Self-Healing
- [x] `[astra]` **v2.0 Phase 1 — Cross-Mind Vault Reasoning Tools:** Add `search_vault_knowledge`, `compare_minds`, and `get_mining_health` read-only user-scoped built-in tools in `src/lib/connectors/evermind-internal.ts` / `src/lib/evermind-agent.server.ts` with payload caps, citations, and unit tests.
- [ ] `[astra]` + `[hydrogen]` **v2.0 Phase 2 — Connectors v2 (Presets, Hardening & Live Diagnostics):** Add connector presets, HMAC-SHA256 webhook signing, read-only exponential backoff retry, `POST /api/connectors/test` (or test action) SSRF-checked diagnostics with unit tests (`[astra]`), plus one-click preset cards and "Test Connection" button in `Settings -> Connectors & Agents` (`[hydrogen]`, EN/MN/KO).
- [ ] `[hydrogen]` + `[astra]` **v2.0 Phase 3 — Autonomous Agent UX v2 (Execution Timeline, Playbooks & Run History):** Expose user-scoped recent `agent_runs` + `agent_run_steps` trace + `rerun` helper with unit tests (`[astra]`), plus Quick Playbook chips, collapsible Execution Timeline, Copy Final Answer, inline Approve/Reject cards, and Recent Runs drawer in `src/components/agent-runner.tsx` & `src/components/chat/chat-modes.tsx` (`[hydrogen]`, EN/MN/KO).
- [ ] `[astra]` + `[hydrogen]` **v2.0 Phase 4 — Mining Self-Healing Controls, Production Healthcheck & Full Smoke Gate:** Add rate-limited user-scoped `retry_failed_mining_jobs` + `GET /api/public/health` with unit tests (`[astra]`), plus failed-job counts/reasons & "Retry Failed" button in Mining Monitor (`[hydrogen]`, EN/MN/KO) and live `bun run dev` smoke verification.

## Week 4 — Production Cutover & Lovable Exit
- [ ] `[human]` **W4.1:** Cut over `ever-mind.dev` production DNS, Supabase OAuth redirect URLs, and production cron scheduler (`MINING_CRON_SECRET`) to the independent host and confirm zero downtime.
- [ ] `[astra]` **W4.2:** Remove `@lovable.dev/*` packages (`package.json`, `bunfig.toml`), `src/integrations/lovable/`, `LOVABLE_*` fallbacks, and legacy `.lovable/` files once cutover is verified; confirm clean `bun install`, `bunx tsc --noEmit`, `bun test src/`, and `bun run build`.
- [ ] `[hydrogen]` **W4.3:** Update `README.md`, `AGENTS.md`, `.agents/memory/ARCHITECTURE.md`, and `.agents/memory/HANDOFF.md` for post-Lovable independent operation and push final release commit to `main`.
