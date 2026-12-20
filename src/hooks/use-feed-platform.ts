import { useSyncExternalStore } from "react";

export type FeedPlatform = "safari" | "android" | "desktop";

export function isAndroid(ua: string) {
  return /\bAndroid\b/i.test(ua);
}

export function isIOSSafari(ua: string, touchPoints = 0) {
  const appleMobile = /iPhone|iPad|iPod/i.test(ua) || (/Macintosh/i.test(ua) && touchPoints > 1);
  return appleMobile && /Safari\//i.test(ua) && !/CriOS|FxiOS|EdgiOS|OPiOS/i.test(ua);
}

export function feedPlatform(ua: string, touchPoints = 0): FeedPlatform {
  if (isAndroid(ua)) return "android";
  if (isIOSSafari(ua, touchPoints)) return "safari";
  return "desktop";
}

// The device does not change on rotation or when the address bar retracts.
// Keep the same player mounted and let its platform stylesheet resize it.
const subscribe = () => () => {};
const browser = () => feedPlatform(navigator.userAgent, navigator.maxTouchPoints);
const server = (): FeedPlatform => "desktop";

export function useFeedPlatform() {
  return useSyncExternalStore(subscribe, browser, server);
}
