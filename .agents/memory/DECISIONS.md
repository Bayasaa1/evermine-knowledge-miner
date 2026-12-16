# Architectural Decisions

## ADR-001: Per-User AI Keys & Role Isolation
- All server AI calls resolve keys exclusively through `src/lib/user-ai.server.ts` (`user_ai_keys` and `user_ai_roles`).
- Live interactive roles (`chat`, `assistant`, `translate`) are isolated from background mining roles (`mine`, `mine_write`, `core_brain`) so mining cannot exhaust chat quota.

## ADR-002: Drizzle SQL Migrations Without `drizzle/schema.ts`
- Schema changes are written as numbered SQL migrations in `drizzle/migrations/XXXX_name.sql` with `meta/_journal.json` and `meta/XXXX_snapshot.json` updated.
- `drizzle/schema.ts` remains an empty placeholder; only `src/integrations/supabase/types.ts` is updated to match the database schema.

## ADR-003: Surgical Edits on Large UI & Route Surfaces
- Large files (`src/routes/index.tsx`, `src/routes/creator.tsx`, `src/routes/chats.$roomId.tsx`, `src/routes/api/mind-chat.ts`, `src/components/saved-minds.tsx`, `src/components/vault-hub.tsx`, `src/routes/settings.tsx`, `src/components/diagnostic-chat.tsx`) must never be rewritten wholesale. New features attach via lazy-loaded components and minimal diffs.

## ADR-004: Human-in-the-Loop Approval Gate for Mutating Connector Tools
- Read-only connector tools (`evermind.*`, `webhook.get`, `web.read_page`, and MCP tools advertising `annotations.readOnlyHint === true`) execute autonomously inside `evermind-agent.server.ts`.
- Any tool with `readOnly !== true` (including `webhook.post` and remote MCP tools without `readOnlyHint: true`) pauses the run in `waiting_approval` and executes only upon an explicit user `approve` action in `/api/agent-run`.

## ADR-005: Server-Only Connector Secrets & SSRF Protection
- `user_connectors.auth_secret` is stored server-side and never returned in `ConnectorView` (replaced by `hasSecret` and `secretMask`).
- `safeConnectorFetch` validates `isSafeEndpoint()` on every hop, disables automatic redirects (`redirect: "manual"`), strips `Authorization`/`Cookie` headers on cross-origin redirects, and enforces response timeouts and byte limits.

## ADR-006: Lease-Checked Agent Runs
- `agent_runs` uses an atomic Postgres RPC (`claim_agent_run_lease`) and `lease_token`-checked updates (`updateRunWithLease`) so concurrent requests cannot double-step or corrupt run state.

## ADR-007: `node:test` + `node:assert/strict` for Unit Tests
- Unit tests (`*.test.ts`) import `"node:test"` and `"node:assert/strict"` (rather than `"bun:test"`) so both `bun test` and `bunx tsc --noEmit` (with `@types/node`) pass cleanly without type errors.
