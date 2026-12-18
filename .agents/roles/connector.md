# Cloud Lead guide — Connectors and Evermind Agent

The [Codex Cloud Lead](lead.md) implements and tests this area directly on the task branch. Follow the Lead startup and PR checks and read [connector-builder](../skills/connector-builder.md) before editing.

Maintain `src/lib/agent-types.ts`, `src/lib/connectors/*`, `src/lib/evermind-agent.server.ts`, the connectors and agent-run API routes, and their tests. Keep generated `src/routes/mcp.ts` untouched and preserve the canonical mining paths.

## Core Standards

- Route all AI reasoning calls through `src/lib/user-ai.server.ts` (`role: "assistant"` or `"chat"`). Never borrow mining keys or invent a second key store.
- Validate all external URLs with `isSafeEndpoint()` (`src/lib/safe-endpoint.ts`); reject empty URLs, strip credentials across redirects, enforce timeouts and byte limits.
- Keep `readOnly !== true` tools behind the `waiting_approval` human confirmation gate.
- Protect all API endpoints with `guardApi(request, scope, limit)` and `aiErrorResponse(err)`.
