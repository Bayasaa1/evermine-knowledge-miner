# Skill: Deep Audit, Debate & Auto-Fix (`/audit`)

Run this strict 4-phase protocol for **one unchecked domain** per `/audit` invocation from `.agents/memory/AUDIT_QUEUE.md`.

---

## Phase 1 — Independent Deep Scan & Experiment
1. **Hydrogen (Antigravity) Audit:**
   - Inspect all code, routes, configs, and migrations belonging to the target domain.
   - When the domain touches database/auth/storage/cron, inspect live Supabase state via `supabase_mcp` (`get_issues`, `get_advisors`, `list_tables`, read-only `execute_sql`).
   - Check for dead code, missing EN/MN/KO i18n, unhandled errors, SSRF/RLS gaps, and run targeted runtime/script experiments where applicable.
   - Produce a numbered **Hydrogen Initial Findings** list (`path`, line/symbol, concrete failure mode, evidence).
2. **Astra (`codex exec`) Independent Audit & Critique:**
   - Invoke `codex exec -s read-only` (explicitly instructed NOT to edit files in Phase 1) with the domain scope AND Hydrogen's initial findings.
   - Astra independently scans the exact same domain for logic bugs, security flaws, race conditions, and edge cases, and explicitly critiques Hydrogen's findings (confirm, refine, or refute).

## Phase 2 — Debate & Consensus
1. Hydrogen reconciles Hydrogen's list and Astra's audit.
2. If Hydrogen and Astra disagree on root cause, severity, or fix architecture, run **1 short rebuttal round** via `codex exec -s read-only` to converge on the cleanest, minimal-risk fix.
3. Classify every finding strictly:
   - `P0`: Security vulnerability, data loss, auth/RLS bypass, or runtime crash
   - `P1`: Real logic bug or broken user/server flow
   - `P2`: Edge-case hardening, UX/error-state gap, or missing EN/MN/KO i18n
   - `REJECTED`: False positive, already guarded, or unnecessary over-engineering

## Phase 3 — Surgical Fix & Proof Tests
1. Fix all confirmed `P0` and `P1` issues (plus low-risk `P2` issues). Defer large architectural refactors cleanly to `AUDIT_REPORT.md` / `TASK_QUEUE.md`.
2. **Delegation boundary:**
   - Delegate backend/logic/security/config fixes to `codex exec --approve-for-me` (do NOT hand-edit backend code as Hydrogen).
   - Handle pure UI/i18n/docs/Supabase MCP fixes directly with Hydrogen.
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
   - Hydrogen vs Astra Debate Notes
   - Experiments Run (DB queries, runtime checks, script probes)
   - Fixes Applied & Proof Tests Added
   - Verification Results (`tsc`, `bun test`, `bun run build`)
   - Deferred Items (if any)
3. Log significant root causes in `.agents/memory/BUG_LOG.md`.
4. Mark the domain `[x]` in `.agents/memory/AUDIT_QUEUE.md`, update `.agents/memory/HANDOFF.md`, commit, and `git push origin main`.
