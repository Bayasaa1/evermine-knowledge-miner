# Skill: QA Verification (`qa-verifier`)

Run these checks on `main` (or before merging any agent branch) after your final edit:

1. **Unit & Integration Tests:**
   - `bun test src/`
   - Confirm `0 fail` and verify every new test file passes (note any skipped `*.database.test.ts` when no live DB is attached).
2. **TypeScript Strict Check:**
   - `bunx tsc --noEmit`
   - Must exit with code `0` (`strict`, `exactOptionalPropertyTypes`, `noUncheckedIndexedAccess`, `noPropertyAccessFromIndexSignature`).
3. **Formatting & Lint:**
   - `bunx prettier --check <modified files>`
   - `bunx eslint <modified files>`
4. **Static Hygiene Checks:**
   - Confirm no `*.server.ts` file is top-level imported in `src/components/*` or client route modules (only dynamic `await import(...)` inside server handlers or other `.server.ts` files).
   - Confirm `drizzle/schema.ts` is still empty and `src/routes/mcp.ts` was not hand-edited.
   - If any file under `src/routes/` was added/removed, verify `src/routeTree.gen.ts` includes it cleanly.
