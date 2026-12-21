import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
test("a same-language choice supersedes queued hydration and storage sync never echoes", async () => {
  // Isolate the singleton from other tests that already hydrated their own window.
  const modulePath = "./i18n.ts?reactivity";
  const { getLang, setGlobalLang, subscribeLang }: typeof import("./i18n") = await import(
    modulePath
  );
  const html = { lang: "", dir: "" };
  const events = new EventTarget();
  let saved = "ko",
    changes = 0,
    notifications = 0;
  events.addEventListener("evermind:lang-changed", () => changes++);
  const originals = ["window", "document"].map(
    (key) => [key, Object.getOwnPropertyDescriptor(globalThis, key)] as const,
  );
  Object.defineProperty(globalThis, "window", {
    configurable: true,
    value: Object.assign(events, {
      localStorage: {
        getItem: () => saved,
        setItem: (_: string, v: string) => {
          saved = v;
        },
      },
    }),
  });
  Object.defineProperty(globalThis, "document", {
    configurable: true,
    value: { documentElement: html },
  });
  const off = subscribeLang(() => notifications++);
  try {
    setGlobalLang("en");
    await Promise.resolve();
    assert.equal(saved, "en");
    assert.equal(getLang(), "en");
    assert.deepEqual(html, { lang: "en", dir: "ltr" });
    setGlobalLang("ar");
    assert.deepEqual(html, { lang: "ar", dir: "rtl" });
    events.dispatchEvent(
      Object.assign(new Event("storage"), { key: "evermind-lang", newValue: "mn" }),
    );
    assert.equal(saved, "ar");
    assert.deepEqual(html, { lang: "mn", dir: "ltr" });
    assert.equal(changes, 3);
    assert.equal(notifications, 3);
  } finally {
    off();
    setGlobalLang("en");
    for (const [key, desc] of originals)
      if (desc) Object.defineProperty(globalThis, key, desc);
      else Reflect.deleteProperty(globalThis, key);
  }
});
test("selector uses portaled keyboard menu and creator leaves the global language alone", () => {
  const source = (path: string) => readFileSync("src/" + path + ".tsx", "utf8");
  assert.match(source("components/language-selector"), /<DropdownMenuContent/);
  assert.match(source("components/ui/dropdown-menu"), /<DropdownMenuPrimitive.Portal>/);
  assert.doesNotMatch(source("routes/profile"), /LanguageSelector/);
  assert.match(source("routes/settings"), /<LanguageSelector/);
  assert.doesNotMatch(source("routes/settings"), /divide-border overflow-hidden rounded-xl/);
  assert.doesNotMatch(source("routes/creator"), /set(?:Global)?Lang\(prefs.lang\)/);
});
