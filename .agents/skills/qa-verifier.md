# Skill: QA Verification (`qa-verifier`)

The Cloud Lead runs these checks on the task branch after the final edit and before every push.

1. **Unit & Integration Tests:**
   - `bun test src/`
   - Confirm `0 fail` and verify every new test file passes (note any skipped `*.database.test.ts` when no live DB is attached).
2. **TypeScript Strict Check:**
   - `bunx tsc --noEmit`
   - Must exit with code `0` (`strict`, `exactOptionalPropertyTypes`, `noUncheckedIndexedAccess`, `noPropertyAccessFromIndexSignature`).
3. **Build and compatibility**
   - Run `bun run build` and require exit code 0. Preserve the default Lovable build and independent hosting. For hosting changes, also test `NITRO_PRESET=cloudflare-pages bun run build` and `NITRO_PRESET=vercel bun run build`.
   - For UI changes, verify EN/MN/KO copy parity and run [visual QA](visual-qa-loop.md) for layout changes.
4. **Formatting & Lint:**
   - `bunx prettier --check <modified files>`
   - `bunx eslint <modified files>`
5. **Static Hygiene Checks:**
   - Confirm no `*.server.ts` file is top-level imported in `src/components/*` or client route modules (only dynamic `await import(...)` inside server handlers or other `.server.ts` files).
   - Confirm `drizzle/schema.ts` is still empty and `src/routes/mcp.ts` was not hand-edited.
   - If any file under `src/routes/` was added/removed, verify `src/routeTree.gen.ts` includes it cleanly.
