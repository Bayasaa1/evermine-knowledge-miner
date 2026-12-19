# Skill: Safe Deploy to Lovable / `ever-mind.dev` (`safe-deploy`)

1. **Protect Published Git History (`AGENTS.md` LOVABLE rules):**
   - Never run `git push --force`, `git rebase`, `git commit --amend`, or squash commits already pushed to `origin/main` — doing so corrupts Lovable editor history.
2. **Pre-Push Gate:**
   - Only push from `main` after `.agents/skills/qa-verifier.md` passes (`bun test src/` + `bunx tsc --noEmit` + `bunx eslint`).
   - Confirm `git status --short` is clean and no secrets (`.env`, API keys) are staged.
   - Verify any new migration in `drizzle/migrations/` has matching updates in `drizzle/migrations/meta/_journal.json` and `src/integrations/supabase/types.ts`.
3. **Push & Verify:**
   - Run `git push origin main`.
   - Remember: commits pushed to `main` sync automatically to Lovable and deploy to `ever-mind.dev`; monitor migration execution (`0078+`) and live smoke tests after sync.
