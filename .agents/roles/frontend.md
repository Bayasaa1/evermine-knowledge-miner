# Cloud Lead guide — Frontend UI

The [Codex Cloud Lead](lead.md) implements and tests this area directly on the task branch. Follow the Lead startup and PR checks and read [fast-ui-ux](../skills/fast-ui-ux.md) before editing.

Maintain routes, components and UI tests, including ConnectorsHub and AgentRunner. Keep changes to existing routes and components surgical. Keep server code and database access behind server handlers. Follow the [visual QA loop](../skills/visual-qa-loop.md) for layout changes.

## Core Standards

- Support `en`, `mn`, and `ko` via `pickCopy` / `useLang` (`@/lib/i18n`) with matching copy keys verified by unit tests.
- Never store or display raw connector secrets in browser `localStorage` or DOM after save.
- Keep inputs at `16px` (`text-base`), layouts responsive at `320px`, `440px`, and `1280px`, and lazy-load heavy panels via `React.lazy` + `Suspense`.
