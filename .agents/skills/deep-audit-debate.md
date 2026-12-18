# Cloud Lead audit and fixes (`/audit`)

Apply all four phases to each unchecked domain in `.agents/memory/AUDIT_QUEUE.md` in order.

## Phase 1 — Investigate

1. Inspect the domain's code, routes, configs and migrations. Check dead code, missing EN/MN/KO translations, error handling, SSRF and RLS. Run targeted experiments.
2. For database, auth, storage or cron work, use authorized read-only Supabase checks where available. Record any limits on live verification.
3. List findings with file, line or symbol, failure mode and evidence.

## Phase 2 — Challenge the findings

1. Recheck each finding against existing guards, alternative explanations, edge cases and races. Use a focused reproduction to resolve uncertainty before editing.
2. Record the evidence for confirming, revising or rejecting each finding.
3. Classify every finding strictly:
   - `P0`: Security vulnerability, data loss, auth/RLS bypass, or runtime crash
   - `P1`: Real logic bug or broken user/server flow
   - `P2`: Edge-case hardening, UX/error-state gap, or missing EN/MN/KO i18n
   - `REJECTED`: False positive, already guarded, or unnecessary over-engineering

## Phase 3 — Surgical Fix & Proof Tests

1. Fix all confirmed `P0` and `P1` issues (plus low-risk `P2` issues). Defer large architectural refactors cleanly to `AUDIT_REPORT.md` / `TASK_QUEUE.md`.
2. The Cloud Lead implements the fixes directly across backend, UI, i18n, config and docs on the task branch.
3. **Mandatory Proof Tests:** Every fixed bug MUST add or update a unit/integration test (`node:test` + `node:assert/strict`) that fails before the fix and passes after it.
4. Preserve Lovable sync (`AGENTS.md` LOVABLE block, empty `drizzle/schema.ts`, untouched generated `src/routes/mcp.ts`) and independent hosting compatibility (`cloudflare-pages` / `vercel`).

## Phase 4 — Verification & Report

1. Run full verification after the final edit:
   - `bunx tsc --noEmit`
   - `bun test src/`
   - `bun run build`
   - Plus any targeted runtime/DB checks relevant to the domain.
2. Append a structured entry to `.agents/memory/AUDIT_REPORT.md` containing:
   - Domain & Date/Commit
   - Findings (`P0`/`P1`/`P2`/`REJECTED`)
   - Counterevidence and classification rationale
   - Experiments Run (DB queries, runtime checks, script probes)
   - Fixes Applied & Proof Tests Added
   - Verification Results (`tsc`, `bun test`, `bun run build`)
   - Deferred Items (if any)
3. Log significant root causes in `.agents/memory/BUG_LOG.md`.
4. Mark the domain `[x]` in `.agents/memory/AUDIT_QUEUE.md`, update `.agents/memory/HANDOFF.md`, and commit to the task branch. Follow [safe delivery](safe-deploy.md) for the GitHub PR to `main`.
