# Evermind mobile design contract

Use src/styles.css as source of truth. Change both this contract and the CSS together. Use semantic background, foreground, primary, muted and border utilities. Light background and primary are neutral OKLCH L 0.97 and 0.22. Dark uses 0 and 0.98. Base radius is 0.75rem. Use Noto Sans and Noto Sans Mongolian for content, JetBrains Mono for code. Preserve long Cyrillic labels and line height. Use text-sm for supporting copy and text-base for body.

FeedAndroid.module.css and FeedSafari.module.css use 4px and 6px internal gaps with platform-specific rail spacing. Prefer 4/8/12/16/24/32px for new layouts. Use 0.75rem rail labels with two lines on 3.5rem tall controls. Require 44px targets, visible focus, 4.5:1 normal text contrast and no clipped controls.

Safari uses dynamic height, a 3.75rem rail and safe bottom plus 7.75rem or 10.75rem. Test compact mode at height <=40rem. Android uses vh/svh/dvh fallbacks, 3.75rem rail and 72px dock plus safe bottom. Keep separate components and common player state. Never globally hide overflow to mask broken layout.

Skeleton shimmer uses 1.4s ease-in-out. Prefer opacity and transform, respect reduced motion, reserve image geometry and pause offscreen video. Verify the two Chromium mobile profiles, then use real devices for platform-specific playback changes.

Keep the feed action rail visible and interactive even when secondary controls are hidden. Use transparent glyphs with the existing button shadow. Center episode dots between equal rail clearances with 24 × 44 px targets. Profile owns language selection on all breakpoints.
