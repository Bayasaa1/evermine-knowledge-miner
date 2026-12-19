# Evermind on Cloudflare Pages Free

## 1. Connect GitHub

1. In Cloudflare Workers & Pages choose **Create → Pages → Connect to Git**. Authorize the Cloudflare GitHub app for `Bayasaa1/evermine-knowledge-miner` only. Use a Git-integrated Pages project. Direct Upload projects cannot switch to Git integration.
2. Choose project name `evermind` to match `wrangler.toml`. If unavailable, change `name` there to the allocated slug and substitute the actual Pages hostname below. Set production branch to `main` and enable automatic production deployments. Enable previews for trusted branches, including `dev` if used.
3. Use the settings below for production and preview. Every push to `main` then builds in Pages, independently of the GitHub archive job. No Cloudflare deploy token or duplicate deploy workflow is needed.

| Setting                 | Value                                                                          |
| ----------------------- | ------------------------------------------------------------------------------ |
| Framework preset        | None                                                                           |
| Root directory          | Repository root                                                                |
| Build system            | v3                                                                             |
| Build command           | `bun install --frozen-lockfile && NITRO_PRESET=cloudflare-pages bun run build` |
| Output directory        | `dist`                                                                         |
| Build tools             | `NODE_VERSION=24`, `BUN_VERSION=1.4.5`, `SKIP_DEPENDENCY_INSTALL=true`         |
| Functions compatibility | `2025-09-01` and `nodejs_compat` in `wrangler.toml` for both environments      |

The date enables Node compatibility v2 and population of `process.env`. Nitro emits `dist/_worker.js/index.js` and its modules for SSR, API routes and MCP. Keep the **whole** directory, including `_routes.json`. Assets bypass the Worker. Avoid SPA catch-all rewrites. CI exercises the Pages runtime with no service credentials. For local checks run the build command above and `npx wrangler pages dev dist`.

## 2. Supply independent Supabase configuration

Keep the existing Supabase project if you control its dashboard, billing, Auth providers, backups and service keys independently. Otherwise migrate Postgres, Auth users, RLS, functions, Storage buckets and objects to a project you own before disconnecting. Rehearse the restore, compare counts and permissions, and freeze writes for the final sync. Never apply the migration history twice. Use `DATABASE_URL` only for separate migration jobs.

Vite reads the two public browser values from the tracked `hosting/independent.env`, which `vite.config.ts` loads only for the Pages and Vercel presets. Runtime secrets alone cannot supply them. Keep the existing Pages secret bindings and avoid duplicate `[vars]` in `wrangler.toml`. Set server values in Pages **Settings → Variables and Secrets**. For previews, override both public build values and server bindings with an isolated staging project. Never give untrusted PR code production credentials. Redeploy after changes.

| Where                          | Names                                                | Purpose                                                                                                        |
| ------------------------------ | ---------------------------------------------------- | -------------------------------------------------------------------------------------------------------------- |
| Public build variables         | `VITE_SUPABASE_URL`, `VITE_SUPABASE_PUBLISHABLE_KEY` | Project URL and browser key. MCP derives the issuer from this URL                                              |
| Server variables               | `SUPABASE_URL`, `SUPABASE_PUBLISHABLE_KEY`           | Same project and public key as the build                                                                       |
| Encrypted server secrets       | `SUPABASE_SERVICE_ROLE_KEY`, `CRON_SECRET`           | Admin client and mining authorization. Omit the mining secret on previews unless testing with a separate value |
| Optional server variables      | `SUPABASE_PROJECT_ID`, `PUBLIC_ORIGIN`               | Project ref for tooling and canonical HTTPS origin for MCP. Leave the origin unset for per-host discovery      |
| Automatic Pages build metadata | `CF_PAGES_COMMIT_SHA`                                | Git SHA embedded in health. Leave it under Pages control                                                       |

Keep secrets out of Git, build logs and all `VITE_*` names. Local `.env` and `.dev.vars` are ignored. The app uses native Supabase OAuth on every host. No bridge flag or editor credentials are required. The pinned MCP npm package runs locally against Supabase. Its generated routes and existing `/.lovable/oauth/consent` path support existing MCP clients.

## 3. Configure Supabase Auth

In **Authentication → URL Configuration**, set the production Site URL to `https://ever-mind.dev`. Use the staging origin for the staging project. Add only the relevant Redirect URLs to each project. The app returns OAuth, magic links and email confirmations to `/auth?next=…` for onboarding and validated local navigation.

```text
https://ever-mind.dev/auth**
https://dev.ever-mind.dev/auth**
https://evermind.pages.dev/auth**
https://*.evermind.pages.dev/auth**
```

Prefer exact trusted branch hosts where possible. Limit the wildcard to your own project and staging data. Never allow all of `*.pages.dev`. Enable Google and Apple in Supabase and register `https://<project-ref>.supabase.co/auth/v1/callback` as the redirect URI / return URL at each provider. Configure credentials in Supabase. For MCP OAuth server use the existing consent path above. Test both providers, email links, onboarding, session refresh and sign-out on each trusted origin.

## 4. Verify, switch DNS and schedule mining

1. Before touching DNS, record the current DNS values and TTLs, back up data and verify the Pages deployment URL. Verify `/auth` renders, assets load, and `/.well-known/oauth-protected-resource` advertises the intended origin. An anonymous `/mcp` request should return 401.
2. Check `/api/public/health` for 200, `authMode=direct`, `dbReachable=true`, and `commitSha` matching the Pages deployment. A missing or unreachable database returns 503. `version` is the first 12 SHA characters. Builds without a valid SHA report `unknown` and a null commit. Check authenticated API calls and a representative mining job in staging.
3. Use Cloudflare authoritative DNS for the apex. If moving nameservers, copy existing records including MX, TXT and CAA, coordinate DNSSEC with the registrar and wait for zone activation. In **Pages → Custom domains** attach `dev.ever-mind.dev` first. Replace conflicting web records only. Use a proxied CNAME to `dev.evermind.pages.dev` for the deployed `dev` branch or `evermind.pages.dev` for production. Verify TLS and redirects.
4. Pause the old scheduler. Attach `ever-mind.dev` through Pages and accept the flattened apex CNAME to `evermind.pages.dev`. Wait for domain activation and TLS. Repeat the health, sign-in, SSR and API checks. Keep the previous host available until acceptance. For rollback pause Actions mining, restore the previous web records and scheduler, and reconcile writes before switching databases.
5. After DNS verification set GitHub **Settings → Secrets and variables → Actions → CRON_SECRET** to the same strong random token as the Pages production secret. Run **Resume mining** manually on `main` once. The workflow sends a bearer-authenticated POST to `https://ever-mind.dev/api/public/cron/resume-mining` every five minutes. Check that a missing token returns 401 when configured. Keep only one scheduler active. Remove old hosting integrations and credentials after the rollback window.
6. Monitor [Workers limits](https://developers.cloudflare.com/workers/platform/limits/) and [Pages limits](https://developers.cloudflare.com/pages/platform/limits/). Free includes a 3 MiB compressed Worker limit and a 10 ms CPU budget per invocation. Network waits are separate. Check actual CPU and subrequests for SSR and mining before cutover. Standard GitHub-hosted runners are free for this public repository. Scheduled runs can be delayed and GitHub disables them after 60 days of repository inactivity.

## 5. Recover a version

`.github/workflows/release-version.yml` creates `v1.0.1`, `v1.0.2` and subsequent tags from the workflow run number, one per push to `main`. Keep this workflow identity and tag namespace. Allow Actions to write contents and create those tags. Rerun a failed run to reuse its number. Published releases contain generated notes, the exact SHA and a source ZIP without local secrets. They persist independently of Actions artifact retention. Enable GitHub immutable releases for deletion and tag protection.

Match the health SHA to a release even when Pages finishes before GitHub. Roll back a bad deployment via Pages deployment history or restore the tagged code through a new PR. Source archives exclude database data, Storage objects, provider settings and secrets. Maintain separate backups.
