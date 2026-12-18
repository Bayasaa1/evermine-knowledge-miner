<!-- LOVABLE:BEGIN -->
> [!IMPORTANT]
> This project is connected to [Lovable](https://lovable.dev). Avoid rewriting
> published git history — force pushing, or rebasing/amending/squashing commits
> that are already pushed — as it rewrites history on Lovable's side and the
> user will likely lose their project history.
>
> Commits you push to the connected branch sync back to Lovable and show up in
> the editor, so keep the branch in a working state.
<!-- LOVABLE:END -->

## Cloud Lead and GitHub workflow

- **Lead Agent — ChatGPT Codex Cloud (`gpt-6.3-astra`)** plans and implements backend, database, connector and frontend UI changes, writes tests, runs QA, updates `.agents/memory/HANDOFF.md` and manages GitHub PRs directly from Cloud.
- **Secondary — Antigravity / Hydrogen** is optional standby. Only the user invokes it manually for a local PNG critique or fallback. No task requires a local PC, a desktop CLI, a second agent or a local worktree.
- Start with `.agents/memory/HANDOFF.md`, `CURRENT_SPRINT.md`, `ARCHITECTURE.md`, `DECISIONS.md` and `BUG_LOG.md` in the same directory. Follow `.agents/roles/lead.md`, the relevant domain guides, nested `AGENTS.md` files and `.agents/skills/` playbooks.

### Required for every change

1. Inspect the Cloud checkout, fetch `origin/main` and create a focused branch from it, or resume the existing PR branch. Preserve unrelated edits and published history.
2. Implement and test the change directly in Cloud. Preserve EN/MN/KO i18n with matching copy keys and tests. Maintain Lovable sync and independent hosting on Cloudflare Pages and Vercel (see `.agents/memory/LOVABLE_EXIT.md`).
3. Run `bunx tsc --noEmit`, `bun test src/` and `bun run build` plus the checks in `.agents/skills/qa-verifier.md`. Record results, skips and remaining work in `.agents/memory/HANDOFF.md` and new issues in `BUG_LOG.md`.
4. Review the diff, commit only intended changes and push the task branch. Open or update a GitHub PR targeting `main` using `.agents/skills/safe-deploy.md`. Never push directly to `main`. Report the PR link and verification in Mongolian.

## `/auto` or `ажлаа хий`

Read `.agents/memory/TASK_QUEUE.md` and work through all actionable unchecked tasks in order. The Cloud Lead handles both `[astra]` and legacy `[hydrogen]` items. Skip `[human]` items and their blocked dependents, continuing with independent work.

Run the required checks per task. On success, mark it `[x]`, update the handoff and commit to the PR branch. Continue without batch limits until no actionable items remain, a usage limit blocks work or the same task fails QA three consecutive times. Log repeated failures in `.agents/memory/BUG_LOG.md` and leave the failed item unchecked.

## `/audit` or `шалгаад зас`

Work through all unchecked domains in `.agents/memory/AUDIT_QUEUE.md` using `.agents/skills/deep-audit-debate.md`. Investigate, challenge findings against evidence, classify severity, fix confirmed issues and add proof tests. Record results per domain and follow the same QA, stop and PR rules as `/auto`.

## `/visual-audit` and responsive UI changes

Follow `.agents/skills/visual-qa-loop.md` in Cloud. Run `bun scripts/visual-audit.mjs` with `--out` outside the repository. Inspect `report.json` and actual Android (360×800) and desktop (1440×900) PNGs. Fix issues directly and repeat until both layouts pass visual review with zero overflows, collisions, clipped or obscured controls and page errors. Keep screenshots out of Git and complete the required checks and PR.

## Application invariants

- AI receives complete structured history to address the right message.
- Call media permissions use generation guards and cancelled work cannot restart playback; this prevents streams granted after closing from surviving.
- Chat prompt knowledge is query-ranked to eight topic chunks with a bounded system context, while structured conversation history remains separate and intact.
- Room turn leases expire after 45 seconds in both RPCs and UI; token-checked cleanup rejects late replies and advances only an owner-selected sequence.
- Early module recovery reloads once/minute; its non-user timestamp survives account cleanup to prevent loops.
- Chat progression is read-only per topic; every nested branch exposes its children and sends its source title for subtree recall across all depths, so parent facts cannot crowd out detail. No AI calls or mined-data writes for suggestions.
- Open-chat display translation uses a viewport-scoped Google client with account-scoped in-memory caching; originals remain the source for saving, editing, exports and AI history, because screen translation must not mutate knowledge or spend AI credits.
- Empty provider output is an error, never a visible ellipsis, because silence must not look like a valid assistant reply.
- Mined interview voice samples are restricted to the named persona's speaker-tagged lines, because host speech corrupts character identity.
- Project video sequence is creator-controlled through project_content.sequence_index; horizontal feed navigation must respect it.
- Feed ranking is deterministic and signal-based, never an AI call, so recommendation does not spend anyone's credits.
- Rooms use member-gated RPCs/media and owner-only atomic moderator turns; replies use the caller's keys. Sharing uses ShareModal and typed cards, separate from confirmed owner-only Mind invitations with Undo.
- Group-room Mind prose strips hidden clip and video-proof markers on generation, writes, reads, and exports; legacy messages are cleaned without rewriting saved history, because rooms do not render proof metadata.
- Friendship is mutual subscription (user_subscriptions both ways, no user_blocks); human DMs are chat_rooms kind 'dm' opened only via open_dm RPC, because one-way subscribers must never DM a creator directly.


- The project map shows the topic map as a root tree (groups → topics → nested sub-topics via parentId), with thickness = facts + Q&A under it; it replaces the old network graph because a weighted hierarchy shows where knowledge is richest.
- Topic roots grow automatically on the owner's key; background finalization defers growth to a separately leased maintenance unit, while viewer question/report colour remains read-only, because topic growth must not share a checkpoint's processing budget.
- Mongolian questions reach English-titled topic branches through a fixed read-only word bridge (bridgeQuery), and near-duplicate topics are only nested via parentId, never merged, because facts must never move or vanish.

## Anti-Regression & Surgical Edit Rules (apply on every prompt)

- Community comments use post_comments/comment_likes with RLS-backed writes and soft-deleted parent tombstones, so deleting a comment never deletes another user's replies.

- Never rewrite or regenerate an entire route or component file to fix a bug. Make the smallest diff that changes only the faulty behaviour and preserves every existing state, filter and handler, because whole-file rewrites silently drop the logic earlier work added. This covers large surfaces such as `src/routes/index.tsx`, `src/routes/creator.tsx`, `src/routes/chats.$roomId.tsx`, `src/routes/api/mind-chat.ts`, `src/components/saved-minds.tsx` and `src/components/vault-hub.tsx`.
- Single source of truth for AI keys: server-side AI execution resolves keys and role teams only through `src/lib/user-ai.server.ts` and `src/lib/ai-roles.functions.ts` (backed by tables `user_ai_keys` and `user_ai_roles`). Never add another localStorage key store, and never read legacy `src/lib/keystore.ts` / `src/lib/key-vault.ts` for server calls, because a second key source splits quota state and re-creates the false "quota exhausted" failures.
- Single source of truth for mining: every video mining job goes through `src/lib/mining-jobs.functions.ts` and `src/lib/youtube-mine.server.ts`, because the lease/claim guards that stop two workers mining the same part live only on that path.
- Browser mining awaits each checkpoint and releases its timestamp-checked lease after saving; cron returns early only with a real continuation context, because detached promises may be terminated after a response.
- Background mining alternates one checkpoint with one independent leased save/maintenance invocation; finished Minds precede partial saves and rotating repairs regardless of queue length, because idle-only maintenance starves vaults and combined work exceeds published CPU limits.
- Native videos use the canonical private creator-videos bucket and owner-scoped upload jobs; extraction failures are persisted on those jobs, because browser-only decoding must stay visible in the monitor.
- Legacy native storage uses bucket-qualified pointers and owner-only signed playback; never publicize either bucket, because fallback must preserve account privacy.
- Legacy Brain fusion adds evidence layers from stored speech and embodied steps without generating mental models, because deterministic extraction cannot invent first-principles reasoning.
- Whenever a database migration is added in `drizzle/migrations/`, regenerate only `src/integrations/supabase/types.ts` in the same commit, because stale types let the app compile against columns that no longer exist. `drizzle/schema.ts` must stay an empty placeholder — the platform never reads it and filling it breaks the migration tool — and `src/routes/mcp.ts` must never be hand-edited because the MCP plugin generates it; its rate limiting lives in `src/server.ts`.
- Before finishing any bug fix, run the existing unit tests (`*.test.ts` via `bun test`) to prove no regression was introduced, because a fix judged only by reading the code is how regressions ship.
- Architect Co-Pilot tools live in src/lib/architect.server.ts (types in architect-types.ts) and are dispatched by `action` in /api/diagnose-chat; read tools never write, and writes (FAQ patches beside mined data, persona binding) run only from user-pressed chat buttons, because mined data must never change without the user's say.
- Attached Mind directives are deterministic owner-scoped health reports, never model-authored executable instructions; execution revalidates the attached Mind, project and current issue after explicit confirmation. Opt-in Architect Auto-Pilot may only resume stalled leases or repair timings while its dialog is open, one awaited repair per minute; brain changes and public posting still require explicit buttons. Architect rosters are account-scoped; room rosters keep owner-controlled persisted membership, because generated prose must never authorize repairs.
- Operator selection is account-scoped and server-resolved from owned evidence or labeled archetypes; lenses never authorize writes. Mining uses runNextChunk; Operator challenge packs use saved target evidence and the assistant role. Drafts require revalidated video proof, because persona prose cannot grant authority or invent evidence.
- Paid Mind access is server-side only: crypto verification atomically confirms one unique transaction and extends subscriptions plus legacy mind_purchases, because client receipts never authorize access.
- Mastery challenges run through /api/mind-chat modes challenge_generate/challenge_evaluate (pure logic in src/lib/mastery-challenge.ts); passed levels live only in the viewer's browser, because judging must never write to mined data.
- Background AI jobs (mine, mine_write, core_brain) never borrow keys on live-job teams (chat, assistant, translate), because long mining runs drained every key and blocked chat.

## Mining, payments and lib rules

- Mining: 5-min parts, one multimodal Gemini call (analyzeYoutubeVideo) with timed journal; no YouTube auto-captions; only creator-uploaded subtitles take tryTranscriptMine. Times stay confined to each part's window; backwards stamps are untimed.
- Repairs re-mine flagged parts and rebuild via finalizeMiningJob; speaker fixes only rename labels; generic host labels fold into the persona; Mongolian Latin speech retries once in Cyrillic.
- Uploads (creator-videos bucket, source_kind "upload") are cut in-browser and mined via /api/native-mine; background workers skip them.
- Topic map is built after mining from saved facts on the user's key (mind_vaults kind 'topics'); it never alters mined data.
- Chat commands (chat-commands.ts) and web tasks (web-task.ts) only write/submit after a user-pressed button; pasted keys are masked and never reach prompts.
- Crypto checkout uses p2p-payments.functions and read-only p2p-crypto.server adapters; service-only allocation/confirmation RPCs serialize exact-amount fingerprints and renewals, because concurrent checkouts must never reuse payment proof.
- Squad web builds (web-build.ts) are multi-file projects zipped from all Mind replies since the last person, because one-file output forced toy results.
