# Evermine / Evermind System Architecture

## Regular chat and Autonomous Agent

The floating robot launcher is retired. The room route and signed-in TalkToMindModal text chat share src/components/chat/chat-modes.tsx. Chat stays mounted during mode changes. Autonomous Agent lazy-loads AgentRunner with the selected operator. Runs and approvals remain account-private and never enter the room transcript. DiagnosticChatHost only opens Co-Pilot on explicit requests.

## 1. Tech Stack
- **Framework:** TanStack Start (`@tanstack/react-start`) + TanStack Router (`@tanstack/react-router`) + React 19 + Vite 8 + Nitro
- **Styling & UI:** Tailwind CSS v4, Radix UI primitives (`src/components/ui/`), `lucide-react`, `sonner`
- **Language & Runtime:** TypeScript 5.8 (strict mode + `exactOptionalPropertyTypes` + `noUncheckedIndexedAccess`), Bun (test runner & package manager)
- **Database & Auth:** Supabase Postgres + Supabase Auth + Storage (`src/integrations/supabase/`)
- **Migrations:** Raw SQL migrations in `drizzle/migrations/` (`0000`–`0079+`) with `drizzle/schema.ts` intentionally kept empty; generated types live in `src/integrations/supabase/types.ts`

## 2. Repository Layout
- `src/routes/` — TanStack Router pages (`index.tsx`, `settings.tsx`, `chats.$roomId.tsx`, `mining.tsx`, `vaults.tsx`, etc.)
- `src/routes/api/` — Server API endpoints (`/api/mind-chat`, `/api/diagnose-chat`, `/api/connectors`, `/api/agent-run`, `/api/native-mine`, `/api/public/cron/*`)
- `src/routes/mcp.ts` — Auto-generated outward MCP endpoint (`@lovable.dev/mcp-js`); never hand-edit (rate limit lives in `src/server.ts`)
- `src/components/` — Feature UI components (`connectors-hub.tsx`, `agent-runner.tsx`, `diagnostic-chat.tsx`, `vault-hub.tsx`, `saved-minds.tsx`, `cloud-storage-hub.tsx`)
- `src/lib/` — Shared logic, server modules (`*.server.ts`), TanStack server functions (`*.functions.ts`), and unit tests (`*.test.ts`)
- `src/lib/connectors/` — Autonomous Agent connector adapters (`registry.ts`, `evermind-internal.ts`, `mcp-client.ts`, `webhook.ts`)
- `src/lib/mcp/` — Outward MCP server tools (`list-personas`, `list-projects`, `list-content`, `list-minds`, `get-mind`, `search-feed`)

## 3. Single Sources of Truth & Security Boundaries
- **User AI Keys (`src/lib/user-ai.server.ts`, `src/lib/ai-roles.functions.ts`):** All LLM calls use the caller's own keys in `user_ai_keys` / `user_ai_roles`. Live jobs (`chat`, `assistant`, `translate`) never borrow keys from background roles (`mine`, `mine_write`, `core_brain`).
- **API Auth & Ban Guard (`src/lib/api-guard.server.ts`):** API routes call `guardApi(request, scope, limit)` to verify Supabase JWT claims, enforce `is_banned`, and apply per-user rate limits.
- **Endpoint & SSRF Safety (`src/lib/safe-endpoint.ts`, `src/lib/safe-web.server.ts`):** Outbound connector URLs must pass `isSafeEndpoint()` (HTTPS only, public hosts, no localhost/private IPs/credentials in URL).
- **Video Mining (`src/lib/mining-jobs.functions.ts`, `src/lib/youtube-mine.server.ts`):** Lease/claim-guarded 5-minute parts; milestone saves via `shouldSaveMind`.
- **Autonomous Agent & Connectors (Sprint 1):**
  - Persistence: `user_connectors`, `agent_runs`, `agent_run_steps` + `claim_agent_run_lease` RPC (`0079_connectors_and_agent_runs.sql`).
  - DB layer: `connectors-db.server.ts` (masks `auth_secret` in `ConnectorView`), `agent-runs-db.server.ts` (lease-token-checked updates, `redactKeys` + secret key redaction).
  - Execution: `evermind-agent.server.ts` runs bounded ReAct steps on `role: "assistant"`. Read-only tools run automatically; any non-read-only external tool pauses in `waiting_approval` until confirmed via `/api/agent-run`.
