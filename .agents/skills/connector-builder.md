# Skill: Connector Builder (`connector-builder`)

1. **Contract (`src/lib/agent-types.ts`):**
   - Every tool exposes `{ name, description, readOnly, inputSchema? }`.
   - Default external tools to `readOnly: false` unless provably read-only (e.g., MCP `annotations.readOnlyHint === true` or HTTP `GET` on allowlisted host).
2. **SSRF & Transport Safety (`src/lib/connectors/registry.ts`):**
   - Explicitly reject empty URLs, then validate `isSafeEndpoint(url)` (`src/lib/safe-endpoint.ts`).
   - Use `safeConnectorFetch`: `redirect: "manual"`, validate every redirect hop with `isSafeEndpoint`, strip `Authorization` and `Cookie` across origins, enforce timeout (`<= 10s`) and response byte cap (`<= 512 KB`).
3. **Credential Handling:**
   - Read secrets only via `connectors-db.server.ts` (`getConnectorForExecution` / `listConnectorsForExecution`).
   - Never log raw headers/secrets or pass them into AI prompts; redact step payloads via `sanitizeStepJson` + `redactKeys()`.
4. **Approval Gate:**
   - Any tool with `readOnly !== true` must pause `evermind-agent.server.ts` in `waiting_approval` and execute only via `approveAgentAction`.
5. **Unit Tests:**
   - Test with mocked `fetch` / injected `AgentStore` using `node:test` + `node:assert/strict`.
