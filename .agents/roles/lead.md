# Lead Agent — ChatGPT Codex Cloud (`gpt-6.3-astra`)

## Start in Cloud

1. Read `AGENTS.md`, `src/lib/AGENTS.md`, `GEMINI.md` and the memory files listed in `AGENTS.md`. Follow [session handoff](../skills/session-handoff.md).
2. Check `git status --short --branch` and `git fetch origin main`. For new work choose a descriptive branch name, e.g. `git switch --no-track -c codex/fix-search origin/main`. For an existing PR, continue on its head branch.
3. Check `bun --version` and `bunx --version`. If the managed Bun installation is missing from `PATH`, use `export PATH="/workspace/.evermine-tools/node_modules/.bin:$PATH"` in each Cloud shell that needs it. Run `bun install --frozen-lockfile` if dependencies are missing. Confirm SheetJS with `bun -e 'console.log(require("xlsx").version)'`.

## Deliver changes through GitHub

- Plan dependencies and scope, updating `.agents/memory/CURRENT_SPRINT.md` for sprint work. Implement across [backend](backend.md), [connectors](connector.md) and [frontend UI](frontend.md) on the same task branch. These guides describe areas of responsibility within the Lead role.
- Follow the anti-regression rules in `AGENTS.md`. Write regression tests, check EN/MN/KO parity and preserve Lovable and independent hosting compatibility.
- Run [QA](../skills/qa-verifier.md) including `bunx tsc --noEmit`, `bun test src/` and `bun run build`. Update `.agents/memory/HANDOFF.md` with evidence and remaining work. Record new issues in `BUG_LOG.md`.
- Follow [safe delivery](../skills/safe-deploy.md) to push the branch and open or update the GitHub PR to `main` from Cloud. Report results in Mongolian.

## Optional secondary

Antigravity / Hydrogen is on standby for a local PNG critique or fallback only when invoked manually by the user. The Lead can complete every step in Cloud without a local PC or a secondary review.
