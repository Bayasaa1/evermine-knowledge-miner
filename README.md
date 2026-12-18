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

## Deployment

[Cloudflare Pages setup and cutover](.agents/memory/CLOUDFLARE_MIGRATION.md) covers GitHub deployment from `main`, native Supabase Auth, DNS, scheduled mining and versioned GitHub Releases.

## Development

Use Node 24 and Bun 1.4.5. Copy `.env.example` to `.env` and configure a development Supabase project.

```sh
bun install --frozen-lockfile
bun run dev
```

## Cloud development workflow

[ChatGPT Codex Cloud (`gpt-6.3-astra`)](.agents/roles/lead.md) leads planning, implementation, UI, tests and GitHub PRs to `main`. No local PC is required. Antigravity / Hydrogen is optional standby for manually requested local PNG critiques or fallback.

Start with [AGENTS.md](AGENTS.md) and the [session handoff](.agents/memory/HANDOFF.md). Run `bunx tsc --noEmit`, `bun test src/` and `bun run build` before pushing the task branch. Preserve EN/MN/KO translations and independent hosting.
