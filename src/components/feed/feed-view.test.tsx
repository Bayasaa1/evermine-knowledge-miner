import { strict as assert } from "node:assert";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { renderToStaticMarkup } from "react-dom/server";
import { MessageSquare } from "lucide-react";
import { FeedAndroid, AndroidViewport } from "./FeedAndroid";
import { FeedSafari, SafariViewport } from "./FeedSafari";
import type { FeedViewProps } from "./feed-view";

const props: FeedViewProps = {
  card: { id: "feed-card-0" },
  stageRef: null,
  infoRef: null,
  series: false,
  wide: false,
  chrome: true,
  media: <video data-feed-video muted />,
  subtitle: "Caption",
  subtitlePosition: 38,
  subtitleSize: 18,
  markers: null,
  episodes: null,
  seek: null,
  info: "Creator",
  actions: [{ id: "comment", icon: MessageSquare, name: "Comment", label: "Comment" }],
};

for (const [platform, Viewport, Card] of [
  ["safari", SafariViewport, FeedSafari],
  ["android", AndroidViewport, FeedAndroid],
] as const) {
  test(`${platform} renders one player and exposes the full Comment label`, () => {
    const html = renderToStaticMarkup(
      <Viewport>
        <Card {...props} />
      </Viewport>,
    );
    assert.match(html, new RegExp(`data-feed-platform="${platform}"`));
    assert.equal(html.match(/<video\b/g)?.length, 1);
    assert.match(html, /data-feed-rail/);
    assert.match(html, /data-rail-glyph/);
    assert.match(html, /aria-label="Comment"/);
    assert.match(html, /<span>Comment<\/span>/);
    assert.doesNotMatch(html, /truncate|rounded-full|bg-black/);
  });

  test(`${platform} hides controls without unmounting playback or captions`, () => {
    const html = renderToStaticMarkup(
      <Card {...props} wide backdrop="/poster.jpg" chrome={false} />,
    );
    assert.match(html, /src="\/poster.jpg"/);
    assert.match(html, /data-wide="true"/);
    assert.match(html, /data-feed-rail[^>]* inert=""/);
    assert.match(html, /<video\b/);
    assert.match(html, /Caption<\/p>/);
    const stageIdx = html.indexOf("data-feed-stage");
    const subIdx = html.indexOf("data-feed-subtitle");
    const infoIdx = html.indexOf("data-feed-info");
    assert.ok(infoIdx >= 0 && stageIdx > infoIdx && subIdx > stageIdx);
  });
}

test("mobile dock leaves language selection to settings", () => {
  const dock = readFileSync(new URL("../bottom-nav.tsx", import.meta.url), "utf8");
  const navMatch = dock.match(/<nav[\s\S]*?<\/nav>/);
  assert.ok(navMatch);
  assert.doesNotMatch(navMatch[0], /<LanguageSelector/);
  assert.doesNotMatch(dock, /<LanguageSelector/);
});

import { EpisodeIndicatorDots } from "../episode-indicator-dots";

test("episode window keeps absolute numbers and scales only continuation edges", () => {
  function dots(current: number, total: number) {
    return renderToStaticMarkup(
      <EpisodeIndicatorDots current={current} total={total} lang="en" onSelect={() => {}} />,
    );
  }
  assert.equal(dots(1, 1), "");
  assert.equal(dots(4, 7).includes("scale-"), false);
  for (const [current, first, edges] of [
    [1, 1, 1],
    [9, 6, 2],
    [20, 14, 1],
  ] as const) {
    const html = dots(current, 20);
    assert.equal(html.match(/<button/g)?.length, 7);
    assert.equal(html.match(/scale-\[0\.6\]/g)?.length, edges);
    assert.match(
      html,
      new RegExp('aria-label="Episode ' + current + ' of 20" aria-current="true"'),
    );
    assert.equal(Number(html.match(/Episode (\d+)/)?.[1]), first);
  }
});

import { FeedDesktop, DesktopViewport } from "./FeedDesktop";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";

test("desktop separates the player, controls and metadata, with an accessible next clip", () => {
  const html = renderToStaticMarkup(
    <QueryClientProvider client={new QueryClient()}>
      <DesktopViewport>
        <FeedDesktop
          {...props}
          desktop={{
            index: 0,
            total: 2,
            active: true,
            lang: "en",
            time: "00:00 / 01:25",
            nativeControls: <button>Pause</button>,
            goTo() {},
            upcoming: [{ id: "next", title: "Next lesson", poster: "", creator: "Teacher" }],
          }}
          actions={[...props.actions, { id: "mute", name: "Mute", icon: MessageSquare }]}
        />
      </DesktopViewport>
    </QueryClientProvider>,
  );
  assert.equal(html.match(/<video\b/g)?.length, 1);
  assert.match(html, /data-feed-platform="desktop"/);
  assert.match(html, /aria-label="Previous video"[^>]*disabled/);
  assert.match(html, /aria-label="Next video"/);
  assert.match(html, /Next lesson/);
  assert.ok(html.indexOf("data-feed-stage") < html.indexOf("data-player-controls"));
  assert.ok(html.indexOf('aria-label="Mute"') < html.indexOf("<aside"));
  assert.ok(html.indexOf('aria-label="Comment"') > html.indexOf("<aside"));
  assert.doesNotMatch(html, /feed-bottom-scrim/);
});

test("desktop focus mode keeps the same media and captions with inactive controls", () => {
  const html = renderToStaticMarkup(<FeedDesktop {...props} chrome={false} />);
  assert.match(html, /data-focus="true"/);
  assert.match(html, /<aside inert=""/);
  assert.match(html, /<video\b/);
  assert.match(html, /Caption<\/p>/);
});

test("Safari, Android and Desktop render the Add to Team action cleanly", () => {
  const teamProps: FeedViewProps = {
    ...props,
    actions: [
      { id: "team", icon: MessageSquare, name: "Add to Team", label: "Team", pressed: true },
    ],
  };
  for (const Card of [FeedSafari, FeedAndroid, FeedDesktop] as const) {
    const html = renderToStaticMarkup(<Card {...teamProps} />);
    assert.match(html, /data-action="team"/);
    assert.match(html, /aria-label="Add to Team"/);
    assert.match(html, /aria-pressed="true"/);
  }
  const css = readFileSync(new URL("./FeedDesktop.css", import.meta.url), "utf8");
  assert.doesNotMatch(css, /@media\s*\(\s*width\s*</);
  assert.match(css, /env\(safe-area-inset-bottom/);
});
