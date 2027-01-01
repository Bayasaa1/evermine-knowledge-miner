# Evermind mobile design contract

Use src/styles.css as source of truth. Change both this contract and the CSS together. Use semantic background, foreground, primary, muted and border utilities. Light background and primary are neutral OKLCH L 0.97 and 0.22. Dark uses 0 and 0.98. Base radius is 0.75rem. Use Noto Sans and Noto Sans Mongolian for content, JetBrains Mono for code. Preserve long Cyrillic labels and line height. Use text-sm for supporting copy and text-base for body.

FeedAndroid.module.css and FeedSafari.module.css use 4px and 6px internal gaps with platform-specific rail spacing. Prefer 4/8/12/16/24/32px for new layouts. Use 0.75rem rail labels with two lines on 3.5rem tall controls. Require 44px targets, visible focus, 4.5:1 normal text contrast and no clipped controls.

Safari uses dynamic height, a 3.75rem rail and safe bottom plus 7.75rem or 10.75rem. Test compact mode at height <=40rem. Android uses vh/svh/dvh fallbacks, 3.75rem rail and 72px dock plus safe bottom. Keep separate components and common player state. Never globally hide overflow to mask broken layout.

Skeleton shimmer uses 1.4s ease-in-out. Prefer opacity and transform, respect reduced motion, reserve image geometry and pause offscreen video. Verify the two Chromium mobile profiles, then use real devices for platform-specific playback changes.

A tap toggles all feed controls together. Keep captions and playback visible. Use a metadata header, unobstructed 16:9 frame and captions below, followed by transport controls. Center up to seven 6px episode dots with 5px gaps and scale continuation edges. Keep rail glyphs transparent. Settings & activity owns the full-width language row. Show the current language in its native spelling. Profile keeps the creation and menu actions.

## Desktop

At 64rem and wider, use a fixed workspace rail sized by --workspace-rail and reserve the same space in the route outlet. Keep mobile navigation below this breakpoint. The desktop feed uses a dark player with a separate transport bar and a scrollable details column. The cyan highlight comes from the Evermind icon. Feed navigation changes vertical slots. Project episode controls stay inside the current slot. Keep one media stage per card and leave the mobile players independent.

Use .workspace-page with --workspace-gap for desktop sections. Use adaptive grids for discovery, social collections and settings. Pair related tools on wide screens (Studio steps with the active form, mining sources with progress, conversation controls with messages). Keep sign-in prompts and password forms readable. The Search layout toggle affects video results on desktop. Mobile retains its thumbnail grid, topic strip, carousels, sheets and dock. Check both sides of the 64rem breakpoint, long translated labels and empty or single-item collections.

## Shared Council workspace

Use the Council rail across desktop routes with a 216px expanded and 64px compact state owned by the root. The mobile dock stays independent of the Council drawer. Use .workspace-bar for compact safe-area headers, 16px semibold titles, a thin separator and 12px/20px gutters. Keep contextual controls on muted side panels and primary content on the background.

### Connectors
Keep app discovery separate from saved connections. Show localized task descriptions and launch scoped setup from each row. Catalog listings are transport templates, not an assertion of provider authorization. Brand SVGs under public/connectors come from Gil Barbara's SVG Logos via Iconify (CC0, https://github.com/gilbarbara/logos). Trademarks belong to their owners.
