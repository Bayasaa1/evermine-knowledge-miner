# Evermind App Flow Map & Root-Cause Audit (Overhaul Phase 1)

**Date:** 2026-12-17  
**Base Commit:** `4bf3700c` (`main`)  
**Auditors:** Hydrogen (Flow Audit + Live Playwright Desktop/Mobile Verification) & Astra (`gpt-6.3-astra`)

---

## 1. Active Route Inventory (`src/routeTree.gen.ts`)

| Route | Component File | Current Purpose | Status / Issues |
| --- | --- | --- | --- |
| `/` | `src/routes/index.tsx` | Personalized vertical video feed + episode switcher + TalkToMindModal | Accepts `?video=&project=&mind=&name=`, but mixes feed discovery with modal launch via `/?mind=...` from notifications; several rail labels (`Chat`, `Share`, `More`, `Timing`) hardcoded English |
| `/search` | `src/routes/search.tsx` | Unified discovery & search across Videos, Personas, Projects, Topics | Canonical discovery page (`?q=`) |
| `/explore` | `src/routes/explore.tsx` | Legacy demo feed redirect -> `/` | Deprecated; `public/evermind-sw.js` still falls back to `/explore` |
| `/chats` | `src/routes/chats.index.tsx` | Chats directory, Stories bar, pinned Evermind Assistant row, room creation/join | Canonical chat inbox; works well, mixes inline create/join with room list |
| `/chats/assistant` | `src/routes/chats.assistant.tsx` | Evermind Assistant hub (Chat with 0–4 Minds + Autonomous Agent + Model switcher) | Back button `aria-label="Back"` hardcoded English; links to BOTH `/keys` and `/settings?panel=api` |
| `/chats/$roomId` | `src/routes/chats.$roomId.tsx` | Live DM / group chat room with Minds & humans | Back button `aria-label="Back"` / `Chats` text hardcoded English |
| `/creator` | `src/routes/creator.tsx` | Guided 5-step Studio (`GuidedStudio`) + legacy "Advanced dashboard" (`#analytics`) | **Heavy Overlap + i18n bug:** duplicates mining wizard, API key setup, analytics/earnings, and imports unused `LanguageSelector`; restores stale `prefs.lang` from IDB over global language; `+` BottomNav lands here while Profile `+` goes to `/settings?panel=vault` |
| `/mining` | `src/routes/mining.tsx` | Dedicated upload/YouTube/camera create wizard + `MiningMonitor` | **Overlaps `/creator`:** both host `ContentCreateWizard` / mining workflows; `<h1 className="sr-only">` hardcoded English |
| `/vaults` | `src/routes/vaults.tsx` | `VaultHub` + `CreatorProfileEditor` + `SavedMinds` | **Overlaps `/settings?panel=vault`:** renders the exact same 3-component stack |
| `/keys` | `src/routes/keys.tsx` | Dedicated API keys, AI roles, token usage & history | **Overlaps `/settings?panel=api`:** renders the exact same 4-component stack (`AiKeysCard`, `AiRolesCard`, `TokenUsagePanel`, `TokenHistory`) |
| `/profile` | `src/routes/profile.tsx` | Signed-in owner social profile (`Personas`, `Projects`, `Saved` tabs) | Displays hardcoded `"Guest"` when signed out; `+` goes to `/settings?panel=vault` (unlike BottomNav `+` -> `/creator`) |
| `/settings` | `src/routes/settings.tsx` | Settings hub & panels (`vault`, `api`, `connectors`, `people`, `earnings`, `security`, `about`) | **Broken i18n clip:** `overflow-hidden` clips `LanguageSelector` dropdown (`clippedOut: true`); **Duplicate rows:** `Vault` & `Manage personas` both open `?panel=vault`; `Subscriptions` & `Payout Wallets` both open `?panel=earnings`; duplicates `/vaults` & `/keys` |
| `/community` | `src/routes/community.tsx` | Public community posts + 24h stories | Canonical community feed |
| `/u/$handle` | `src/routes/u.$handle.tsx` | Public creator account profile (`SocialPageView`) | Canonical account page |
| `/persona/$id` | `src/routes/persona.$id.tsx` | Public AI Persona profile (`SocialPageView`) | Canonical persona page |
| `/project/$id` | `src/routes/project.$id.tsx` | Public Project & video list (`SocialPageView`) | Canonical project hub |
| `/auth` | `src/routes/auth.tsx` | Sign in / sign up / OAuth / interest onboarding | Clean (`?next=`) |
| `/admin/control-session` | `src/routes/admin/control-session.tsx` | Restricted super-admin metrics & user management | Internal ops route |

---

## 2. Overlapping & Duplicated Navigation / Features (Consolidation Plan)

| Overlap Area | Current Conflicting Doors | Canonical Owner | Safe Consolidation Plan |
| --- | --- | --- | --- |
| **Vaults & Personas** | `/vaults`, `/settings?panel=vault` (`Vault` row), `/settings?panel=vault` (`Manage personas` row), `/profile` `+` button | `/vaults` (`VaultsPage`) | Keep `/vaults` as the single canonical Vault & Personas home; remove duplicate `Manage personas` row in Settings (`settings.tsx`); link Settings `Vault & Personas` row directly to `/vaults` and preserve `?panel=vault` as a clean redirect to `/vaults` so existing bookmarks never 404 |
| **API Keys & AI Roles** | `/keys`, `/settings?panel=api`, `/creator` inline key form, `/chats/assistant` (links to both `/keys` and `/settings?panel=api`) | `/keys` (`KeysPage`) | Keep `/keys` as the single canonical API Keys / Roles / Usage manager; link Settings `API keys` row directly to `/keys` (and preserve `?panel=api` as a redirect to `/keys`); standardize `/chats/assistant` & `NotificationCenter` to link to `/keys` |
| **Create & Mining** | BottomNav `+` -> `/creator`, `/profile` `+` -> `/settings?panel=vault`, `/vaults` -> `/mining` & `/creator`, `/settings` -> `/mining` | `/mining` (Create & Live Mining) + `/creator` (Guided Mind Studio) | Keep `/mining` for video/upload creation & live job monitoring (`MiningMonitor` + `ContentCreateWizard`), and `/creator` for the studio workflow; align `/profile` `+` with `/creator` (or Vault/Create clearly labeled) and remove duplicate Settings `API` / `Vault` inlining |
| **Settings Subscriptions vs Payouts** | `My Subscriptions` & `Payout Wallets` in `settings.tsx` both open the exact same `?panel=earnings` view (`CryptoPaymentSettings`) | `/settings?panel=earnings` (one combined row or tabbed section) | Combine into a single clear row `"Subscriptions & Payout Wallets"` opening `?panel=earnings` |
| **Legacy `/explore` Route** | `/explore` redirects to `/`, `public/evermind-sw.js` still defaults to `/explore` | `/` | Update `public/evermind-sw.js` to default to `/` and navigate focused client windows cleanly to resolved notification targets |
| **Desktop & Mobile Navigation** | Only floating `BottomNav` (6 icon buttons with zero text labels on desktop, zero language selector outside Settings) | Unified responsive chrome (`Desktop` + `Mobile`) | Expose clean Desktop header/nav bar + Mobile `BottomNav` with identical top-level routes (`/`, `/search`, `/chats`, `/creator`, Alerts, `/profile`), plus localized labels, `/settings` / `/keys` / `/vaults` quick access in `AccountMenu`, and visible global `LanguageSelector` |

---

## 3. Desktop & Mobile Language Switcher Root Causes

Verified in source code and live Playwright Chrome (`1440x900` against `bun run dev`):

1. **`overflow-hidden` clips `LanguageSelector` inside `/settings` (`src/routes/settings.tsx:147`):**
   - Settings wraps rows in `<div className="divide-y divide-border overflow-hidden rounded-xl bg-card">`.
   - `<LanguageSelector variant="inline" />` renders `<div className="absolute right-0 top-11 ...">`.
   - Live Playwright measurement confirmed: `cardBottom: 244`, `optionTop: 245`, `clippedOut: true` — opening the Language menu in Settings clips every option out of sight on both Desktop and Mobile!
2. **Zero language switcher outside `/settings` (`switchers=0` on 10/10 other routes):**
   - Neither `__root.tsx`, `BottomNav`, `AccountMenu`, `HomeFeed`, `Chats`, `Vaults`, `Mining`, nor `Profile` renders `<LanguageSelector />`.
   - `src/routes/creator.tsx:17` imports `LanguageSelector` as dead code and never renders it.
3. **`/creator` overwrites global language with stale IndexedDB `prefs.lang` (`src/routes/creator.tsx:1114`):**
   - `if (prefs.lang) setLang(prefs.lang)` silently overrides the global `evermind-lang` store whenever a user visits `/creator`.
4. **Hydration race in `src/lib/i18n.ts:334-384`:**
   - `hydrate()` queues a microtask (`queueMicrotask`) to apply `localStorage.getItem("evermind-lang")`. If `setGlobalLang` runs before that microtask executes, the microtask does not track a mutation generation/flag and can overwrite the newly chosen language if another value was stored.
   - `setGlobalLang` also guards `if (l === current) return;` without ensuring `<html lang>` / `<html dir>` stay synchronized when DOM diverges.
5. **Hardcoded English UI strings bypassing `useLang()`:**
   - `src/components/account-menu.tsx` (`"Sign in"`, `"Creator Studio"`, `"Sign out"`, `"Account menu"`) never calls `useLang()`.
   - `src/routes/profile.tsx:73` renders `"Guest"` instead of localized fallback.
   - `src/routes/index.tsx` lines 1335, 1338, 1417 (`"Chat"`, `"Share"`, `"More"`), `src/routes/mining.tsx:33` (`"Live mining progress"`), `src/routes/chats.assistant.tsx:228` (`aria-label="Back"`), `src/routes/chats.$roomId.tsx:705,737` (`"Chats"`, `aria-label="Back"`).

---

## 4. Notification Types, Payloads & Destination Bugs

### Current Notification Sources
1. **`NotificationCenter` (`src/components/notification-center.tsx`):**
   - **Missing Gemini Key (`gemini-key`):** Hardcoded `href: "/keys"`. Works, but uses ad-hoc `<Link to={n.href}>`.
   - **Mining Jobs (`mining_jobs`):**
     - `running`, `queued`, `paused_quota`, `paused_user`, `error` -> currently `"href": "/mining"`.
     - `done` -> currently `"href": "/vaults"` regardless of `job.projectId`! If `job.projectId` exists, users expect the project hub (`/project/${job.projectId}`) or `/vaults` fallback; if `abandoned` needs retry, should go to `/mining`.
   - **Creator Updates (`creator_updates` via `listUnreadUpdates` in `src/lib/creator-updates.functions.ts`):**
     - **Backend query gap:** `listUnreadUpdates` queries ONLY `mind_purchases` (`lines 64-67`), completely missing `subscriptions` (paid & free subscriptions created via P2P crypto or subscribe flows)!
     - **Wrong target URL:** Sets `href: \`/?mind=${update.mind_id}\`` and passes raw string `to="/?mind=..."` to TanStack Router `<Link to={n.href}>`!
     - **Destination mismatch:** Sends creator update notifications to the vertical video feed `/` with query `?mind=...` instead of opening the actual Project (`/project/${update.project_id}`) or Persona (`/persona/...`)! Also does not handle missing/deleted target safely, and marks read via fire-and-forget without invalidating `["unread-creator-updates", userId]`.
2. **Legacy Push / Local Notifications (`src/lib/social.ts` + `public/evermind-sw.js`):**
   - `pushNotification` sets `data: { url: "/", mindId: n.mindId }`.
   - `public/evermind-sw.js:19-22` falls back to `/explore` (deprecated redirect!) and calls `c.focus()` without navigating an existing window to `event.notification.data.url`.
3. **Database & Future Notification Coverage (`resolveNotificationHref`):**
   - No canonical pure resolver exists yet. Phase 2 introduces `src/lib/notification-links.ts` (`resolveNotificationHref`) with strict typed targets matching `routeTree.gen.ts` (`{ to, params?, search? }`) covering all notification kinds (`chat`/`dm`/`room_message`, `post`/`comment`/`like`/`reply`, `follower`/`friend`, `creator_update`/`mind`/`persona`/`project`, `mining_*`, `missing_key`/`setup`, `purchase`/`subscription`/`payout`, `system`) + safe fallbacks when IDs/entities are missing or deleted.

---

## 5. Broken / Mismatched Links & Search Params Audit

- **TanStack `<Link to={n.href}>` raw query strings (`notification-center.tsx:252`):** Passing `"/?mind=..."` inside `to` mixes pathname and query string instead of `{ to: "/", search: { ... } }` or canonical `{ to: "/project/$id", params: { id } }`.
- **`Settings` `LanguageSelector` clipping (`settings.tsx:147`):** Dropdown clipped invisibly inside `overflow-hidden`.
- **`public/evermind-sw.js:22`:** Hardcoded legacy `/explore` fallback.
- **Inconsistent Create `+` / Keys / Vaults links:**
  - `profile.tsx:93` `+` -> `/settings?panel=vault` vs `bottom-nav.tsx:16` `+` -> `/creator`.
  - `chats.assistant.tsx:321` -> `/keys` vs `chats.assistant.tsx:503` -> `/settings?panel=api`.
  - `settings.tsx:104,114` -> two rows (`Vault` and `Manage personas`) pointing to the exact same `?panel=vault`.
  - `settings.tsx:118,119` -> two rows (`My Subscriptions` and `Payout Wallets`) pointing to the exact same `?panel=earnings`.

---

## 6. Overhaul Resolution & Phase 4 Verification (2026-12-17)

- **Phase 2 (`16b89a9e`, `gpt-6.3-astra`):**
  - Fixed `i18n.ts` hydration-generation race & custom event propagation; rewrote `LanguageSelector` with Radix Portal (`DropdownMenu`) + localized `aria-label`; removed `overflow-hidden` clipping in `settings.tsx`; mounted `<LanguageSelector variant="inline" compact />` globally inside `BottomNav`; removed `creator.tsx` stale IndexedDB `prefs.lang` overwrite; localized hardcoded English UI across `account-menu.tsx`, `profile.tsx`, `mining.tsx`, `chats.assistant.tsx`, `chats.$roomId.tsx`, and `index.tsx`.
  - Added canonical `src/lib/notification-links.ts` (`resolveNotificationHref`), updated `creator-updates.functions.ts` (`subscriptions` + `mind_purchases` + target existence check), wired structured TanStack navigation + immediate cache invalidation in `NotificationCenter`, and fixed `public/evermind-sw.js` + `social.ts`.
- **Phase 3 (`562e6c40`, `gpt-6.3-astra`):**
  - Unified Desktop & Mobile navigation in `src/lib/app-nav.ts` (`APP_NAV`, `ACCOUNT_NAV`, `ACCOUNT_COPY`), added Desktop labels (`hidden lg:inline`) in `BottomNav` and canonical account shortcuts in `AccountMenu`.
  - Consolidated Settings (`Vault & Personas` -> `/vaults`, `API keys` -> `/keys`, single `Subscriptions & Payout Wallets` -> `?panel=earnings`), preserved `/settings?panel=vault|api` bookmark redirects (`vaults.tsx` `?create=persona`), aligned `/profile` `+` -> `/creator`, and unified `/chats/assistant` + `agent-runner.tsx` API key links to `/keys`.
- **Phase 4 Browser E2E Verification (`Playwright Chrome`):**
  - **Desktop (`1440x900`) & Mobile (`390x844`)** verified against live `vite dev`: 0 `pageerror`s, 0 error boundaries, 0 404s across all 12 core routes + 3 legacy redirects (`/explore` -> `/`, `/settings?panel=vault&create=persona` -> `/vaults`, `/settings?panel=api` -> `/keys`), unclipped Settings & global dock `EN -> MN -> KO -> EN` live switching, `/creator` MN persistence, dock SPA routing, consolidated Settings labels, and `NotificationCenter` dialog open.
