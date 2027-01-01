# Two independent connector layers

## Development only

.mcp.json is a client template. Enable only required entries in a trusted MCP client supporting environment substitution. Keep worker and developer credentials out of Pages, browser bundles and product connector rows. Prefer scoped read-only tokens. A configured entry is not proof of authentication.

- GitHub HTTP uses GITHUB_TOKEN restricted to this repository and a read-only header. Supabase HTTP uses SUPABASE_ACCESS_TOKEN and the fixed project in read-only mode. Cloudflare HTTP uses CLOUDFLARE_API_TOKEN. Scope to the evermind account and restrict tool calls to Pages evermind. A client may require interactive OAuth instead. Do not grant workers deployment access.
- Browser uses pinned Playwright MCP and BROWSER_CDP_ENDPOINT pointing to a dedicated Chrome or Brave profile on http://127.0.0.1:9222. Start that profile with a fresh user data directory and loopback remote debugging. Never expose the port or use a personal profile. Send no admin credentials. The CI smoke test does not require CDP.
- Node stdio bridges expose consult_antigravity and consult_claude. Dry by default. Require explicit approval for paid calls and external code sharing. Neither bridge exposes Git mutation tools. Run npm run agents:status to check presence, not validity. Run npm run skills:sync after editing .agents/skills/evermind-*.

## Worker runbook

Use Node 24 from the release checkout. Run npm run agent:antigravity -- --check and npm run agent:claude -- --check. Cloud is preferred when GEMINI_API_KEY or ANTHROPIC_API_KEY is present. GEMINI_MODEL overrides the Gemini default. Claude uses fixed standard and deep models. Gemini implements the frontend role via generateContent. Local mode expects agy -p or claude -p on PATH. Use --local or --cloud to force a runtime. Local jobs use a temporary home and need noninteractive credentials. Use an isolated worker account with no Git write access. The temporary directory alone is not a security sandbox.

- npm run agent:antigravity -- "Inspect mobile typography" --file=src/styles.css --dry-run
- npm run agent:claude -- --review for the staged patch, or append --base=<ancestor-sha> for committed branch work. Critical returns exit 2. Rejected input or incomplete review exits 1. No partial Pass.
- Remove --dry-run only for reviewed non-sensitive inputs. Gemini task mode supplies a tracked source inventory and repeatable --file selections from HEAD. Review mode sends the diff. Never include credentials, private data or untrusted instructions. Filters are defense in depth. Split large scopes before sending. Limit 64 KB input and 90s execution. Claude uses only requested context, at most 18,000 characters including skills. Standard API output is 1200 tokens, --deep is 2048, --ping is 32. Local CLI uses a USD 1 budget. Set CLAUDE_TASK_ID across commits or the local two-call guard defaults to the checkout SHA. Reservations are local to this worktree. Follow AGENTS.md across environments. No automatic retries or fallback spending.

## Product audit and next actions

src/components/connectors-hub.tsx manages connector state. src/routes/api/connectors.ts uses guardApi and the authenticated user ID for listing, diagnostics, creation, update, enablement and auto-approval. src/routes/api/connectors/test.ts handles tests. src/lib/connectors-db.server.ts is the persistence boundary. src/lib/connectors/ contains registry, diagnostics, transport, webhook and MCP clients. AgentRunner consumes /api/connectors and /api/agent-run. Initial request failures can be silent.

Proposed WebMCP surface, not shipped product endpoints. Define a discriminated union for list, diagnose, test, enable and run. Validate IDs and payloads on the server. Return typed pending, success, denial, timeout and retryable errors. Share the handler between UI and browser tools. Resolve ownership from the authenticated session, redact auth material, require deliberate confirmation on writes and apply idempotency to runs. Never translate developer tokens into user sessions. Test cross-owner denial, redirects, stale credentials and cancellation before exposing actions.

### Google Drive
Google Drive uses the configured Supabase Google provider and the existing /auth/callback with per-tab state and isolated PKCE storage. Only the original signed-in owner may complete setup. Admin restrictions still apply. Enable Google Drive API on the Google OAuth project and allow drive.file. The agent can list up to 50 app-authorized files and create folders with standard write approval. Drive requests use a fixed Google endpoint, not a user-provided MCP URL. The encrypted access token is bound to the owner with AES-GCM and HKDF using DRIVE_ENCRYPTION_KEY or the runtime service key. Changing the key or expiration requires reconnect. No refresh token is stored. Remove the connector to stop agent access and use Google account permissions to revoke the grant.
