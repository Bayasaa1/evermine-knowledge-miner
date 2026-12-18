# Skill: GitHub PRs and Lovable sync (`safe-deploy`)

1. **Protect Published Git History (`AGENTS.md` LOVABLE rules):**
   - Never run `git push --force`, `git rebase`, `git commit --amend`, or squash commits already pushed to any branch — doing so corrupts Lovable editor history.
2. **Pre-Push Gate:**
   - Run [QA](qa-verifier.md) on the Cloud task branch and update `.agents/memory/HANDOFF.md` before committing.
   - Confirm `git status --short` is clean and no secrets (`.env`, API keys) are staged.
   - Verify any new migration in `drizzle/migrations/` has matching updates in `drizzle/migrations/meta/_journal.json` and `src/integrations/supabase/types.ts`.
3. **Open or update the GitHub PR**
   - Confirm the current branch is the task branch. Check `git diff --check origin/main...HEAD` and review `git diff --stat origin/main...HEAD`.
   - Run `git push -u origin HEAD` from the task branch. Open or update its GitHub PR against `main` from Cloud. Include scope, QA evidence, skipped checks and risks. Check GitHub CI and report the PR URL and status.
   - Keep merge and deployment separate from PR creation. Merges to `main` sync to Lovable. After an authorized merge, verify sync, relevant migrations and live smoke checks on `ever-mind.dev`. Preserve independent hosting per [hosting inventory](../memory/LOVABLE_EXIT.md).
