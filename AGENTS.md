# Better Lovable v3

## Multi-Agent Delegation Protocol

Astra is the sole lead orchestrator. Automatically split large prompts into ordered subtasks via npm run agent:route -- "<sanitized prompt>" and execute sequentially, validating each result before continuing. Route UI advice to Antigravity (Helium ONLY, no model fallback), general advice to NVIDIA (agent:nvidia, --deep for complex analysis, zero calls without NVIDIA_API_KEY). Astra handles unavailable workers and all release steps. This policy overrides historical role assignments. Read the four startup documents below, DESIGN_SYSTEM for UI and PRODUCT_ROADMAP for phase work. Respect read-only modes. For [GOAL] Execute Roadmap Phase N, scope the named phase, check npm run agents:status, use evermind-supervisor-devops, assign bounded questions and independently validate results. Astra alone merges, runs the full security and QA gates, tags, pushes and deploys.

Antigravity advises on frontend craft, full repository context, Safari and Android UI, design and video. Claude advises on backend, database, security and AI agent logic. Use Claude only under the cost policy below. Resolve Critical findings before release. If unavailable, record the missing review and perform local checks. Use evermind-connectors-webmcp across roles. Follow docs/CONNECTORS_ARCHITECTURE.md. Workers return evidence and proposals only. Never push, deploy, access main or ever-mind.dev, or send secrets to workers. Keep both skill directories synchronized with npm run skills:sync.

## Claude Cost-Control Policy

Astra and Antigravity handle 90% of routine coding, UI, tests and refactors. Use npm run agent:claude only for complex backend, AI or database architecture (including security audits), independent --review of a major feature diff before release, or diagnosis after two documented local fixes failed. Never call for routine work. Prefer --dry-run and explicit --file paths. Use --mode review for staged changes and --base=<ancestor SHA> for a branch diff. Default standard output is capped at 1200 tokens. Reserve --deep (2048) exclusively for difficult architecture decisions, security audits or bugs Astra failed to solve twice.

Set one stable CLAUDE_TASK_ID per task or roadmap phase across commits. At most two Claude calls total per task or phase, including failures and pings, unless the user explicitly authorizes additional calls. Never rotate IDs to evade limits. No automated retries, parallel duplicates, fallback requests or retrying to enable caching. Review usage after every call. Stop if usage is unavailable. Check credentials with --check. Only ping when explicitly requested.

# Super-Lovable v2

This section governs every task and takes precedence over any conflicting v1 or historical instructions below. Preserve the older notes for context. A mode limits what is authorized. No slash command, handoff or completion rule overrides a read-only mode.

## Start every task

Read AGENTS.md, docs/PROJECT_MEMORY.md, docs/VERSION_LOG.md and docs/LESSONS_LEARNED.md before acting. Check branch, upstream SHA, working tree and the relevant handoff notes. Work only on cloudflare-live, Pages evermind and Supabase mkkrcfiyckjgxqfuexqu. Never touch main or ever-mind.dev. Never display, log, store or commit tokens, keys or other secrets. Use safe metadata, status codes and credential names only.

## Command modes

Use the leading mode tag. Default to [BUILD] when omitted. Honor narrower user instructions.

- [CHAT] Read-only analysis, architecture discussion and debugging. No edits, generated files, migrations, writes, tags or deployments. No memory or log changes.
- [PLAN] Inspect relevant code, schema, sanitized logs and deployed state read-only. Explain the evidenced root cause or unresolved question, exact paths, risks, rollback and verification steps. Wait for explicit user approval before making any change, including documentation. Resume in the approved scope.
- [BUILD] Confirm the cause, implement the smallest scoped change, run the gates, deploy, verify and record the release.
- [GOAL] Maintain a checklist of user acceptance criteria and all release gates. Iterate through diagnosis, scoped fixes, tests and live verification until every item passes. If an external credential, authorization or decision genuinely blocks progress, complete independent work and state the exact blocker, evidence and remaining checks. Never invent results or silently reduce coverage.

## Engineering and release gates

Inspect the actual implementation, schemas and relevant logs before changing behavior. Distinguish observations from hypotheses. Preserve existing tables, columns, user data and working flows. Avoid unrelated rewrites. For every UI change verify both Safari and Android paths and feed/player state including touch, playback, seeking, mute, captions and signed media. Give every new interactive feature typed state and a callable action/API boundary suitable for WebMCP or internal agents. Reuse the same permissions, input validation, consent requirements and failure states as the UI. Never rely exclusively on simulated DOM clicks.

For [BUILD] and [GOAL] changes, never report completion until all of these pass.

1. Run npm run typecheck, bun test src/, node --test scripts/*.test.*, relevant lint and npm run build using the Pages preset. Diagnose failures and rerun affected gates.
2. Run npm run security:scan on the reviewed release tree, require zero critical issues and investigate RLS warnings. Extend guard tests when an authenticated handler pattern changes. Keep the public method allowlist explicit.
3. Commit only reviewed changes on cloudflare-live. Create an annotated UTC tag v-YYYYMMDD-HHMM-short-slug and push the branch and that exact tag. Preserve release history. Never force push or retarget an existing tag.
4. Confirm successful canonical production deployment of the tagged SHA at https://evermind.pages.dev. Run npm run verify:live -- FULL_SHA and npm run verify:browser. Confirm both mobile profiles, feed controls, assets, no uncaught errors and no 5xx responses. Distinguish emulation from native device testing.
5. After live verification update docs/PROJECT_MEMORY.md and docs/VERSION_LOG.md with the actual tag, SHA, deployment URL and bullet summary. Append cause, evidence and prevention to docs/LESSONS_LEARNED.md for each non-trivial bug fixed. Update the handoff and publish the documentation receipt per the protocol below. Confirm npm run version:status. A receipt does not create another release.

# Super-Lovable operating rules

These rules take precedence over historical notes in this repository.

1. Start every task by reading docs/PROJECT_MEMORY.md and docs/VERSION_LOG.md. Check the working tree, current branch, upstream SHA and any user edits. Work exclusively on cloudflare-live. Stop on another branch and use a separate cloudflare-live checkout. Never modify main or ever-mind.dev. Only anonymous public read-only reference checks are permitted there when requested. The sole writable services are Pages evermind and Supabase mkkrcfiyckjgxqfuexqu. Never print, log, persist or commit credentials. Use injected variables in memory.
2. Before finishing every task update docs/PROJECT_MEMORY.md with decisions, architecture, variable names, known limitations and preferences. Update docs/VERSION_LOG.md for each release. For an inspection without a release record the observation without inventing a deployment. Never claim unverified success.
3. For each meaningful change stage only reviewed files, create a clean commit and annotated UTC tag v-YYYYMMDD-HHMM-short-slug. Push only cloudflare-live:cloudflare-live and the explicit release tag. Never force push. Use the release process in PROJECT_MEMORY. A documentation receipt for a tagged release belongs to that release and needs no recursive tag. Restore with npm run version:rollback -- <tag> on a clean branch. Review, test and publish the restore like any other release.
4. Run npm run typecheck, bun test src/, node --test scripts/*.test.*, and npm run build with the Pages preset. Fix failures and repeat. Keep both Safari and Android views, touch controls, seek, mute, captions, private signed media and single-active-player behavior covered when editing UI. Test real playback with authorized media as well as layout fixtures. Never weaken access checks or silently skip failing tests.
5. Verify the Pages production deployment, canonical SHA and npm run verify:live -- <full-release-sha>. Diagnose and repair failures within scope. Report blockers and actual coverage until all gates pass. Private flows need authorized fixtures. A successful public health check alone does not establish parity.

## Cloudflare production isolation

Work exclusively on `cloudflare-live`. Before any commit or push, verify the current branch.
The only allowed branch push target here is `origin cloudflare-live:cloudflare-live`. Never modify
`main`, deploy to the Lovable site, change its DNS, or use its database credentials.
Historical instructions for other branches do not apply here. See README.md for setup.

## Multi-Agent & Cross-Tool Handoff (Antigravity, OpenAI Codex, Lovable)
- Before taking any action, read `.agents/memory/HANDOFF.md` and `.agents/memory/CURRENT_SPRINT.md` (along with `ARCHITECTURE.md`, `DECISIONS.md`, `BUG_LOG.md`).
- Follow your assigned role in `.agents/roles/` and playbooks in `.agents/skills/`.
- Before ending a session, run `bun test src/` + `bunx tsc --noEmit` and update `.agents/memory/HANDOFF.md` (and `BUG_LOG.md` if needed) so the next agent resumes with zero context loss.

## `/auto` Continuous Orchestrator Loop (triggered by `/auto` or `ажлаа хий`)
When the user types `/auto` (or `ажлаа хий`), loop continuously through all unchecked `[astra]` and `[hydrogen]` tasks in `.agents/memory/TASK_QUEUE.md` without artificial batch limits:
1. Run `git pull --ff-only origin cloudflare-live`.
2. Read `.agents/memory/TASK_QUEUE.md` and pick the next unchecked `- [ ]` task.
3. If tagged `[human]`: do **NOT** halt the whole pipeline — skip it and continue executing any downstream `[astra]`/`[hydrogen]` tasks that do not strictly depend on it.
4. If tagged `[astra]`: delegate implementation to `codex exec --approve-for-me` (do NOT write the code yourself).
5. If tagged `[hydrogen]`: execute directly (UI/i18n/docs/Supabase MCP/QA/git).
6. Run QA (`bunx tsc --noEmit`, `bun test src/`, `bun run build`). If QA fails **3 consecutive times** on the same task, log the failure in `.agents/memory/BUG_LOG.md` and **STOP**.
7. If QA passes: mark the task `- [x]` in `.agents/memory/TASK_QUEUE.md`, update `.agents/memory/HANDOFF.md`, commit, and `git push origin cloudflare-live:cloudflare-live`.
8. Only valid stop conditions: (a) all remaining unchecked items in the queue are `[human]`-only (or everything is `[x]`), (b) `codex exec` returns a usage/rate-limit error, or (c) 3 consecutive QA failures on the same task. Report a concise summary in Mongolian when done.

## `/audit` Continuous Deep Audit, Debate & Auto-Fix Loop (triggered by `/audit` or `шалгаад зас`)
When the user writes `/audit` (or `шалгаад зас`), loop automatically through **every unchecked `- [ ]` domain** in `.agents/memory/AUDIT_QUEUE.md` back-to-back without stopping between domains:
1. Run `git pull --ff-only origin cloudflare-live`.
2. Pick the next unchecked `- [ ]` domain in `.agents/memory/AUDIT_QUEUE.md`.
3. Execute `.agents/skills/deep-audit-debate.md` end-to-end for that domain (Phase 1 independent scan & experiment by Hydrogen + Astra `codex exec` -> Phase 2 debate & `P0`/`P1`/`P2`/`REJECTED` consensus -> Phase 3 surgical fixes & proof tests -> Phase 4 `bunx tsc --noEmit`, `bun test src/`, `bun run build` verification -> `AUDIT_REPORT.md`, `BUG_LOG.md`, `AUDIT_QUEUE.md`, `HANDOFF.md` updates -> commit & `git push origin cloudflare-live:cloudflare-live`).
4. Immediately continue to the next unchecked domain until all domains are `[x]` (or a valid stop condition above is reached), then give a concise Mongolian summary of what both models debated, fixed, and proved.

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
