# Evermine: Your Mind's Vault

Build a clean, modern, single-page web app named "Evermine". 

Tagline: "A life becomes a mind."

DESIGN & LAYOUT REQUIREMENTS:

- Style: Sleek dark-mode dashboard with subtle border lines, rounded cards (12px radius), and clean typography. Include "Noto Sans Mongolian" in the font stack.

- Navigation: Left sidebar containing the app title ("Evermine"), tagline, a language selector (English / Mongolian), and quick links to sections.

- Main Workspace:

  1. Header: Page title and tagline.

  2. Top Bar / Status Banner: State indicator showing app readiness.

  3. Main Grid:

     - API Key Card: Provider selector dropdown (Google Gemini as default) and an API Key input field with a "Save Key" button.

     - Video Upload Card: Modern drag-and-drop file upload area with a primary action button ("Mine Video").

     - Results Area: Tabs for "Structured Knowledge" (bullet points), "Transcript", and "App Log".

- Primary Accent Color: Muted terracotta/clay (#e8734a). Status colors: Green for complete, Amber for processing, Red for errors.

Keep the UI responsive, spacious, and free of clutter. Focus on getting the layout completely rendered first.

## Cloudflare Pages migration

Only `cloudflare-live` serves `https://evermind.pages.dev`. Keep `main`, the Lovable project, custom domains and DNS unchanged. Start with a separate checkout on the computer holding the backup. Use Bun and Node.js 24 LTS.

```sh
git clone --single-branch --branch cloudflare-live https://github.com/Bayasaa1/evermine-knowledge-miner.git evermind-pages
cd evermind-pages
bun install --frozen-lockfile
```

### Prepare the independent project

1. Use **only** `mkkrcfiyckjgxqfuexqu`. Snapshot any existing data. Check database space including indexes, Storage quota and per-file upload limits. A 1.5 GB export can exceed Supabase Free capacity even when the Pages site fits Cloudflare Free.
2. In a fresh Supabase database apply `supabase/migrations/*.sql` in filename order, then `drizzle/migrations/*.sql` in filename order through 0082. Use the Supabase postgres role. On an existing project reconcile migration history and apply only missing files. The two histories are separate. Do not reset the destination.
3. Run [after-drizzle.sql](supabase/cloudflare/after-drizzle.sql) last in the target SQL editor. This installs the published-video read policies and column grants, checks the project relationship, enables legacy private video reads by the owner and requests a schema reload. Keep private media private.
4. Set Supabase Auth Site URL to `https://evermind.pages.dev`. Add `https://evermind.pages.dev/auth**` to Redirect URLs for the app's `/auth?next=…` callback. Enable Email and the Google and Apple providers used by your deployment. Register `https://mkkrcfiyckjgxqfuexqu.supabase.co/auth/v1/callback` with each OAuth provider. If using the Supabase OAuth server for MCP, the consent route is `/oauth/consent`.
5. Use the original Auth UUID and email. Check the owner with the dry run before signing up on the new site. A new account with the same email and a **different UUID** conflicts with this restore. Export v1 contains no Auth records, passwords or provider identities.

### Google sign-in on Cloudflare Pages

1. Create a Google OAuth web client. Register `https://mkkrcfiyckjgxqfuexqu.supabase.co/auth/v1/callback` as its authorized redirect URI. Configure the consent screen and permitted testers if the Google app is in testing.
2. On `cloudflare-live`, inject `SUPABASE_ACCESS_TOKEN`, `GOOGLE_CLIENT_ID` and `GOOGLE_CLIENT_SECRET` through a trusted operator environment. Never put these values in Pages, browser variables, command arguments, source files or logs.
3. Run `npm run auth:enable-google` with Node 24. This reads the existing redirect list before updating only the Google provider and adding `https://evermind.pages.dev/**` if missing. A Supabase management token with permission to read and update Auth configuration is required.
4. Reload `https://evermind.pages.dev/auth` and choose Continue with Google. Supabase redirects the browser to `/auth/callback`. Use the same browser to complete PKCE. A successful session opens `/`. Cancellation or an expired code offers a fresh sign-in. Email links and Apple continue through `/auth?next=…`.

### Restore one account

Keep the JSON outside the checkout. It contains private data and signed URLs that expire after seven days. Use a local, writable disk with space for a temporary SQLite copy plus indexes. Pause mining and other writes during restore. Only use your own trusted v1 file.

```powershell
node scripts/import-backup.ts "C:\Backups\evermind.backup.json" --dry-run
```

Dry run parses the entire stream and validates IDs, owners, counts, paths and self-references without contacting either project. In the checkout create a private, ignored `.env.import` using the following names. Never commit it or set the database password in Pages.

- `DATABASE_URL` is the destination **Session pooler** URI from Connect, on port 5432. Use `postgresql://postgres.mkkrcfiyckjgxqfuexqu:<encoded-password>@<session-host>.pooler.supabase.com:5432/postgres`. URL-encode the password. Direct `db.mkkrcfiyckjgxqfuexqu.supabase.co` with username `postgres` also works with the correct CA and IPv6 connectivity. Use `NODE_EXTRA_CA_CERTS` for a local CA file if needed. TLS verification is mandatory.
- `SUPABASE_SERVICE_ROLE_KEY` is the **destination** server key beginning with `sb_secret_`. The CLI uses it only with the destination Auth and Storage APIs.
- `IMPORT_OWNER_EMAIL` is optional. Set it only to provision a missing owner using the exact email in the exported profile. The importer requests an unconfirmed account using the original UUID and verifies it. If no matching profile email exists, provision the original UUID separately. After restore sign in via an email link.

```powershell
node --env-file=.env.import scripts/import-backup.ts "C:\Backups\evermind.backup.json"
```

- Resume by repeating the command. Every run revalidates the file. Objects in `creator-videos`, `user-media`, `room-media` and `user_media` retain their paths. Missing private buckets are created as needed. Existing objects are skipped after a size check when available. Size differences halt the run. Renew expired links by exporting again. No source credentials are required.
- Restore follows foreign keys in transactions of up to 200 rows or approximately 4 MiB, plus single oversized rows. Memory scales with the largest individual row and batch. Existing IDs for this owner are skipped, except that the profile merges into the signup placeholder. Use a quiet destination. Four historical insert triggers for comments, chat, reviews and sequence numbers are suspended only inside locked batch transactions. Foreign keys stay enforced. On abrupt process termination remove any leftover private `.evermind-import-*` directory beside the file after the process stops.
- V1 covers one account. It excludes other owners, API credentials, wallets and payment records. Restore required external parents such as rooms or posts before retrying. Paid content may require a configured creator wallet. If you explicitly accept dropping **only** unavailable nullable key or payment references, append `--detach-excluded`. Strict mode preserves links and stops on missing dependencies. Reconnect excluded providers separately.
- Compare the final verified counts and the uploaded plus existing object count with the export summary. Check owner playback, signed-out public video loading and a fresh login. Keep the original until these checks pass. Uploads and committed transactions survive a later failure.

### Pages cutover

- Select the GitHub project `evermind` with production branch `cloudflare-live`, automatic production deployments enabled and previews disabled. Use repository root, build command `NITRO_PRESET=cloudflare-pages bun run build`, output `dist`, and Node 24. The root `wrangler.toml` enables `nodejs_compat`. Never attach the Lovable domain.
- `.env.production` supplies only `VITE_SUPABASE_URL` and `VITE_SUPABASE_PUBLISHABLE_KEY`. Remove stale build overrides. Configure Pages runtime bindings `SUPABASE_URL`, `SUPABASE_PUBLISHABLE_KEY`, `SUPABASE_SERVICE_ROLE_KEY` and `CRON_SECRET` for this project. Keep secrets server-only. No duplicate Wrangler variables are needed.
- To automate the one-time Git configuration, set `CLOUDFLARE_ACCOUNT_ID` and a Pages Edit `CLOUDFLARE_API_TOKEN` as GitHub Actions secrets before a push to this branch, or put them in ignored `.env.cloudflare` and run `node --env-file=.env.cloudflare scripts/pages-cutover.mjs`. The script checks the project, repository and domains, updates the production branch and build, reads back settings and requests a deployment when needed. A push alone cannot switch a Pages project without credentials.
- Confirm `https://evermind.pages.dev/api/public/health` returns HTTP 200, `dbReachable` true and the deployed commit SHA. A local preview without runtime credentials returns 503. Preview a clean build with `npx wrangler pages dev dist`. If Wrangler points to a missing `dist/server/wrangler.json`, move the obsolete generated `.wrangler/deploy/config.json` outside this checkout.
