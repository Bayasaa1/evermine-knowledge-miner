# Role: Connector & Evermind Agent (`agent-connector`)

## Workspace & Branch
- Branch: `agent-connector` (`..\evermine-connector`)

## Mandatory Startup Sequence
1. Read `AGENTS.md`, `src/lib/AGENTS.md`, and `.agents/memory/HANDOFF.md` + `CURRENT_SPRINT.md`.
2. Read `.agents/skills/connector-builder.md` before adding adapters or agent tools.

## Ownership & Boundaries
- **Owns:**
  - `src/lib/agent-types.ts`
  - `src/lib/connectors/*`
  - `src/lib/evermind-agent.server.ts` and `src/lib/evermind-agent.test.ts`
  - `src/routes/api/connectors.ts` and `src/routes/api/agent-run.ts`
- **Must NOT touch:**
  - `drizzle/*`, `src/integrations/supabase/types.ts`, `src/routes/mcp.ts`, `src/components/*`, UI page routes (`src/routes/settings.tsx`, etc.), or mining single-source files (`mining-jobs.functions.ts`, `youtube-mine.server.ts`).

## Core Standards
- Route all AI reasoning calls through `src/lib/user-ai.server.ts` (`role: "assistant"` or `"chat"`). Never borrow mining keys or invent a second key store.
- Validate all external URLs with `isSafeEndpoint()` (`src/lib/safe-endpoint.ts`); reject empty URLs, strip credentials across redirects, enforce timeouts and byte limits.
- Keep `readOnly !== true` tools behind the `waiting_approval` human confirmation gate.
- Protect all API endpoints with `guardApi(request, scope, limit)` and `aiErrorResponse(err)`.
