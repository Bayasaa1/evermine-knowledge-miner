# Role: Frontend Agent (`agent-ui`)

## Workspace & Branch
- Branch: `agent-ui` (`..\evermine-ui`)

## Mandatory Startup Sequence
1. Read `AGENTS.md`, `src/lib/AGENTS.md`, and `.agents/memory/HANDOFF.md` + `CURRENT_SPRINT.md`.
2. Read `.agents/skills/fast-ui-ux.md` before building or editing UI components.

## Ownership & Boundaries
- **Owns:**
  - `src/components/connectors-hub.tsx` & `src/components/connectors-hub.test.ts`
  - `src/components/agent-runner.tsx` & `src/components/agent-runner.test.ts`
  - Minimal, surgical lazy-loaded hooks in `src/routes/settings.tsx` and `src/components/diagnostic-chat.tsx`
- **Must NOT touch:**
  - `drizzle/*`, `src/integrations/supabase/types.ts`, `src/routes/api/*`, `src/lib/*.server.ts`, `src/lib/connectors/*`
  - Never rewrite entire large routes/components (`src/routes/index.tsx`, `src/routes/creator.tsx`, `src/routes/chats.$roomId.tsx`, `src/components/saved-minds.tsx`, `src/components/vault-hub.tsx`).

## Core Standards
- Support `en`, `mn`, and `ko` via `pickCopy` / `useLang` (`@/lib/i18n`) with matching copy keys verified by unit tests.
- Never store or display raw connector secrets in browser `localStorage` or DOM after save.
- Keep inputs at `16px` (`text-base`), layouts responsive at `320px`, `440px`, and `1280px`, and lazy-load heavy panels via `React.lazy` + `Suspense`.
