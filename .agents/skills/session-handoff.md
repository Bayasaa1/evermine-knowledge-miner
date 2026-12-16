# Skill: Zero-Context-Loss Session Handoff (`session-handoff`)

Use this playbook at the start and end of every AI coding session (Antigravity, OpenAI Codex, or Lovable):

## On Session Start
1. Read `AGENTS.md`, `src/lib/AGENTS.md`, and `GEMINI.md`.
2. Read `.agents/memory/HANDOFF.md` and `.agents/memory/CURRENT_SPRINT.md`.
3. Run `git status --short` and `git log -n 3 --oneline` to confirm your starting commit matches `HANDOFF.md`.

## Before Session End
1. Run `bun test src/`, `bunx tsc --noEmit`, and `bunx eslint` on modified files.
2. Update `.agents/memory/HANDOFF.md` with:
   - Current branch & commit hash
   - Files created/modified
   - Exact test/typecheck/lint results observed
   - Next concrete steps for the next agent or sprint
3. Record any newly discovered traps or environment bugs in `.agents/memory/BUG_LOG.md`.
