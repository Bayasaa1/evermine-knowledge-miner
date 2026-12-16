# Skill: Fast UI/UX (`fast-ui-ux`)

1. **Localization (EN / MN / KO):**
   - Define `const COPY = { en: ..., mn: ..., ko: ... } as const` and use `pickCopy(COPY, lang)` + `useLang()` from `@/lib/i18n`.
   - Write a unit test asserting `Object.keys(COPY.mn)` and `Object.keys(COPY.ko)` match `Object.keys(COPY.en)`.
2. **Responsive & Mobile-First:**
   - Form inputs and textareas must use `text-base` (16px) to avoid mobile Safari auto-zoom.
   - Use `min-w-0`, `truncate` / `break-words`, and `flex-wrap` so cards render cleanly at `320px`, `440px`, and `1280px` with zero horizontal overflow.
3. **Surgical Integration & Performance:**
   - Keep new features in standalone components (`connectors-hub.tsx`, `agent-runner.tsx`) and lazy-load via `lazy()` + `<Suspense fallback={null}>`.
   - Make minimal, targeted edits when hooking into `src/routes/settings.tsx` or `src/components/diagnostic-chat.tsx`; never rewrite entire existing pages.
4. **Secret Hygiene in UI:**
   - Use `type="password"` `autoComplete="off"` for tokens, display only server-supplied `secretMask`, and omit blank secret fields on edit so saved server secrets stay intact.
