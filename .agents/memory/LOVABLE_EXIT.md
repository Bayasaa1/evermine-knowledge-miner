> Historical inventory. Use [Cloudflare migration](CLOUDFLARE_MIGRATION.md) for current configuration, OAuth and deployment.

# Independent hosting inventory

Audited 2026-12-16 against main d43ca2c and the installed Bun lockfile. Keep origin/main connected to Lovable. Use a separate preview domain and Supabase project before any DNS or scheduler cutover. Never rewrite published history.

## Verified Windows builds

Run `bun install` then `bun run build`. Set NITRO_PRESET in the independent host's build environment only.

| Target | NITRO_PRESET | Output observed |
| --- | --- | --- |
| Local default | unset | cloudflare-module, .output/server/wrangler.json and .output/public |
| Cloudflare Pages | cloudflare-pages | dist/ including the worker |
| Vercel | vercel | .vercel/output/ including functions |

All three compiled locally. Vercel file tracing required access to parent paths outside the Windows sandbox. Deploy the server output with assets since TanStack Start handles SSR, API routes and MCP. Check provider bundle limits, streaming, timeouts and runtime bindings in previews. CI builds the default target on pushes and PRs to main (all push branches enabled). No deployment or database writes in the build step.

## Build and editor inventory

- package.json and bun.lock pin @lovable.dev/vite-tanstack-config 2.28.0 and @lovable.dev/mcp-js 3.6.0. @lovable.dev/cloud-auth-js ^1.0.0 resolves to 1.3.0. bunfig.toml exempts the first two plus unused @lovable.dev/email-js and @lovable.dev/webhooks-js from minimumReleaseAge. No separate email or webhook SDK installation.
- vite.config.ts keeps the wrapper for TanStack Start (src/server.ts), React, Tailwind, tsconfig paths, aliases, deduplication, devtools, VITE_* injection, editor diagnostics, preview proxy, tagging, manifests and Nitro 3.0.260603-beta. Avoid duplicate plugins. The Windows adapter normalizes only the MCP configResolved root. Retest after MCP upgrades.
- Wrapper controls include LOVABLE_SANDBOX, DEV_SERVER__PROJECT_PATH, LOVABLE_PREVIEW_HOST, LOVABLE_PREVIEW_TOKEN, LOVABLE_NITRO_PRESET, LOVABLE_PRERENDER_EXIT_WATCHDOG and LOVABLE_PRERENDER_EXIT_GRACE_MS. Leave these unset independently. Lovable can select cloudflare-module or lovable-fetch-bundle. NODE_ENV and TSS_PRERENDERING are framework controls.
- .lovable/plan contains editor history. README.md links to the editor and lovable.app deployment. AGENTS.md, src/lib/AGENTS.md, roadmap.md and .agents record workflow or historical references. No Lovable-specific SQL found under drizzle. CI uses GitHub Actions and Bun.

## Runtime and migration inventory

- Tracked .env has SUPABASE_PROJECT_ID, SUPABASE_URL, SUPABASE_PUBLISHABLE_KEY and their VITE_ equivalents. Override all six consistently before building and set server values at runtime. Keep SUPABASE_SERVICE_ROLE_KEY server-only. See src/integrations/supabase/{client,client.server,auth-middleware}.ts for initialization and Lovable setup messages. Never put secrets in VITE_* or tracked files.
- drizzle.config.ts uses DATABASE_URL then LOVABLE_DB_MIGRATION_URL then an empty string. An empty DATABASE_URL masks the fallback. Set a Postgres connection string only in migration jobs. Keep drizzle/schema.ts empty and use drizzle/migrations plus its journal. Database tests can consume SUPABASE_DB_URL or DATABASE_URL, so isolate test credentials. Verify migrations, auth, RLS, storage buckets and data transfer in staging.
- src/routes/auth.tsx calls generated src/integrations/lovable/index.ts for OAuth via cloud-auth-js and hands sessions to Supabase. Verify provider callbacks on the preview domain or replace that bridge with direct Supabase OAuth before retiring Lovable.
- src/lib/mcp/index.ts, supabase.ts and tools/{get-mind,list-content,list-minds,list-personas,list-projects,search-feed}.ts use mcp-js. Its Vite plugin supplies VITE_SUPABASE_PROJECT_ID and generates src/routes/mcp.ts and src/routes/[.well-known]/oauth-protected-resource.ts. Keep generation enabled. Verify /.lovable/oauth/consent, routeTree.gen.ts, OAuth discovery and /mcp. Both generated handlers trust forwarded host and protocol. Require the ingress to overwrite those headers before exposure.
- src/integrations/supabase/cron-auth.ts accepts LOVABLE_CRON_SECRET and LOVABLE_CRON_SECRET_PREVIOUS. src/routes/api/public/cron/resume-mining.ts also accepts MINING_CRON_SECRET. Configure one scheduler for /api/public/cron/resume-mining at cutover and keep secrets server-side.
- src/routes/__root.tsx uses src/lib/lovable-error-reporting.ts for optional window.__lovableEvents and window.__lovableReportRuntimeError hooks. Provide independent error monitoring. No Lovable AI gateway dependency found in application code. Preserve user-owned key resolution.
