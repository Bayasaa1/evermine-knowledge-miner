# Complete Evermind account profiles

## User-facing changes
- Add tappable Projects, Followers and Following counters. Followers/Following open a searchable two-tab bottom sheet with shared account photos, profile navigation and optimistic Follow/Following controls.
- Complete visitor and owner action bars, including Follow, paid Subscribe, mutual-follow Chat, sharing, settings and a Story Archive entry. Add Report/Block through the existing block flow.
- Add an owner-only account editor for display name, bio, handle and the existing confirmed photo uploader.
- Polish the horizontal Persona strip with an owner-only New Persona action; keep explicit creation and existing persona destinations.
- Add project cards with video counts and Mind badges, a uniform three-column video grid with play/view overlays, and owner-only Saved/Reviews access. Keep all content clear of bottom navigation.
- Localize every new label in English, Mongolian and Korean.

## Data and privacy
- Add an optional public profile bio and return it only through the existing safe social-page lookup.
- Add a bounded, read-only follower/following lookup returning only public identity fields and the signed-in viewer's follow state. Do not expose emails, private projects, mined payloads or other accounts' private relationship data.
- Keep existing user-controlled follow/unfollow, mutual-follow DM, paid-access, block, photo and RLS behavior unchanged. No AI calls or mined-data writes.

## Technical details
- Make surgical additions around `SocialPageView`, the `/profile` route and small reusable social components/helpers.
- Reuse `EntityImage`, `PhotoPicker`, `ShareModal`, existing follow/block/chat functions and current routes.
- Apply one additive migration for `profiles.bio` and the safe connection-list function; regenerate only generated database types and leave `drizzle/schema.ts` untouched.
- Add focused pure-helper tests for connection filtering/optimistic state and content-tab/grid behavior where useful.

## Verification
- Run the full unit-test suite and inspect the automatic build result.
- Exercise signed-in owner and visitor profiles in the browser: edit/readback, both connection tabs and search, follow/unfollow persistence and counts, Chat gating, menus, Persona/project/video navigation, owner-only tabs, and mobile/desktop layout.
