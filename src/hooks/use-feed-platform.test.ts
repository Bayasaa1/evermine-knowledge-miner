import { strict as assert } from "node:assert";
import { test } from "node:test";
import { feedPlatform, isAndroid, isIOSSafari } from "./use-feed-platform";

const iphone =
  "Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 Version/18.0 Mobile/15E148 Safari/604.1";
const mac =
  "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15) AppleWebKit/605.1.15 Version/18.0 Safari/605.1.15";

test("Safari on iPhone and iPad selects the restored player, including iPad desktop mode", () => {
  assert.equal(feedPlatform(iphone), "safari");
  assert.equal(feedPlatform(iphone.replace("iPhone;", "iPad;")), "safari");
  assert.equal(feedPlatform(mac, 5), "safari");
  assert.equal(feedPlatform(mac, 0), "desktop");
});

test("Android browsers advertising Safari cannot select the Apple player", () => {
  for (const browser of ["Chrome/134.0", "SamsungBrowser/26.0", "Firefox/132.0"]) {
    const ua = `Mozilla/5.0 (Linux; Android 14; Pixel 8) AppleWebKit/537.36 ${browser} Mobile Safari/537.36`;
    assert.ok(isAndroid(ua));
    assert.equal(isIOSSafari(ua, 5), false);
    assert.equal(feedPlatform(ua, 5), "android");
  }
});

test("other iOS browsers, webviews and unknown clients use the default player", () => {
  for (const name of ["CriOS", "EdgiOS", "FxiOS", "OPiOS"]) {
    assert.equal(feedPlatform(iphone.replace("Version", name)), "desktop");
  }
  assert.equal(feedPlatform(iphone.split(" Version")[0] ?? ""), "desktop");
  assert.equal(feedPlatform(""), "desktop");
});
