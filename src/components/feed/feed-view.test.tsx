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
    assert.ok(stageIdx >= 0 && subIdx > stageIdx && infoIdx > subIdx);
  });
}

test("mobile dock keeps LanguageSelector outside the centered pill nav", () => {
  const dock = readFileSync(new URL("../bottom-nav.tsx", import.meta.url), "utf8");
  const navMatch = dock.match(/<nav[\s\S]*?<\/nav>/);
  assert.ok(navMatch);
  assert.doesNotMatch(navMatch[0], /<LanguageSelector/);
  assert.match(dock, /<LanguageSelector/);
});
