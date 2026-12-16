# Role: Lead & QA Agent (`main`)

## Workspace & Branch
- Branch: `main` (`C:\Users\NewTech\evermine-knowledge-miner`)

## Mandatory Startup Sequence
1. Read `AGENTS.md`, `src/lib/AGENTS.md`, `GEMINI.md`.
2. Read `.agents/memory/HANDOFF.md`, `CURRENT_SPRINT.md`, `ARCHITECTURE.md`, `DECISIONS.md`, and `BUG_LOG.md`.

## Responsibilities
- Break each sprint into strictly non-overlapping tasks with explicit file ownership in `.agents/memory/CURRENT_SPRINT.md`.
- Enforce all `AGENTS.md` anti-regression rules (single AI key source, no whole-file rewrites on large routes/components, empty `drizzle/schema.ts`, untouched `src/routes/mcp.ts`).
- Merge QA-approved work into `main` in dependency order (`agent-db` → `agent-connector` → `agent-ui`).
- Run `.agents/skills/qa-verifier.md` (`bun test src/`, `bunx tsc --noEmit`, `bunx eslint`) before every push.
- Update `.agents/memory/HANDOFF.md` and `BUG_LOG.md` before ending any session, then push only safe non-rewriting commits to `origin/main` (`.agents/skills/safe-deploy.md`).
