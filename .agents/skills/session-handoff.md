# Skill: Zero-Context-Loss Session Handoff (`session-handoff`)

The Cloud Lead maintains the shared handoff for every session.

## On Session Start

1. Read `AGENTS.md`, `src/lib/AGENTS.md`, and `GEMINI.md`.
2. Read `.agents/memory/HANDOFF.md` and the sprint, architecture, decisions and bug log files listed in `AGENTS.md`.
3. Run `git status --short` and `git log -n 3 --oneline` and compare with `HANDOFF.md`. Check the current PR and base before resuming work.

## Before Session End

1. Run [QA](qa-verifier.md), including `bunx tsc --noEmit`, `bun test src/` and `bun run build`.
2. Update `.agents/memory/HANDOFF.md` with:
   - Task branch, base commit and existing PR if available
   - Files created/modified
   - Exact test/typecheck/build/lint results observed
   - Next concrete steps for the next agent or sprint
3. Record any newly discovered traps or environment bugs in `.agents/memory/BUG_LOG.md`.
4. Include the handoff in the task branch commit and [open or update the GitHub PR](safe-deploy.md) to `main`.
