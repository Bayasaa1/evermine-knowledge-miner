# Founder Council runner

Open /chats/council using the verified founder account. Select Debate, review the final proposal and open its full task text before confirming **Approve & Run**. The plan is stored as pending until confirmation. Cancel pending or queued work in the tasks panel. A running job cannot be cancelled from the panel.

## PC setup

Use a dedicated clean cloudflare-live checkout on Linux or WSL2 with Git, Bun, Docker and an authenticated Codex CLI. Use the GitHub origin for Bayasaa1/evermine-knowledge-miner, with SSH agent access or a Git credential manager. Git must have a configured author. Run `git pull --ff-only origin cloudflare-live` and `bun install --frozen-lockfile` before starting. The first job builds a cached QA image from the pinned lockfile and requires registry access.

Supply a current founder Supabase user access JWT as `COUNCIL_ACCESS_TOKEN` through a local secret manager in the runner environment. Do not put it on the command line or in the repository. The script reads the public project key from the existing production configuration. No service role or project management credential is needed. Use a fresh session before expiry. The bridge exits if authentication or polling fails. Default executor priority is `claude` (`claude -p` with `claude-opus-5-6`) -> `antigravity` (`agy -p`) -> `claude-api` (`ANTHROPIC_API_KEY` from env or `.env.local` in memory only). `codex` / `astra` is strictly optional when `COUNCIL_AGENT` is set explicitly. After every task finishes (succeeded or failed), the bridge updates `council_tasks` and posts a structured closed-loop report back to `chat_messages` (`council:hub`) so Claude Opus 5.6 can plan the next step.

```sh
bun run council:bridge
```

Use `bun run council:bridge --once` for one poll. The runner claims an approved job atomically and sends the approved prompt and access to an exported source snapshot to the selected local CLI. Its provider may process this code remotely. Use trusted CLI settings without external plugins or hooks. Keep tokens and private user data out of prompts. The agent returns a patch. The runner accepts only scoped app source files, rejects protected paths and credential patterns, and runs the gates in disposable offline containers. It pushes a single commit and annotated tag atomically. A successful push starts Pages deployment. Check Pages health separately for live deployment status.

The task card records safe stage names, exit status, compiler codes and the release reference. Raw terminal output stays out of the report. A process crash or expired session can strand a running task. Inspect the remote branch and tags before creating another proposal. There is no automatic replay.

## Claude

The founder-only `council-claude` function checks JWTs, email confirmation, account and session through Supabase Auth and RLS. Set `ANTHROPIC_API_KEY` in Supabase Edge Functions → Secrets. Optionally set `CLAUDE_COUNCIL_MODEL` to a supported Claude ID such as `claude-opus-4-6`. The default and one-time model-not-found fallback are `claude-sonnet-4-6`. If the Edge credential is unavailable, Council checks the founder's existing BYOK and Pages configuration. Local Claude CLI execution is separate from direct chat.

Database setup uses migrations 0083 and 0084 in order, once per project. The bridge requires the 0084 claim RPC. Deploy the Edge function with JWT verification enabled.
