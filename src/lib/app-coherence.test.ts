import { profileSearch } from "./profile-search";
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { ACCOUNT_COPY, ACCOUNT_NAV, APP_NAV } from "./app-nav";

const source = (path: string) => readFileSync(new URL("../" + path, import.meta.url), "utf8");

test("the responsive dock and account shortcuts use unique registered routes and complete copy", () => {
  const tree = source("routeTree.gen.ts");
  assert.deepEqual(
    APP_NAV.map((item) => item.to),
    ["/", "/search", "/chats", "/creator", "/profile"],
  );
  assert.deepEqual(
    ACCOUNT_NAV.map((item) => item.to),
    ["/profile", "/keys", "/creator", "/settings"],
  );
  for (const nav of [APP_NAV, ACCOUNT_NAV]) {
    assert.equal(new Set(nav.map((item) => item.to)).size, nav.length);
    for (const item of nav) {
      assert.ok(
        tree.includes("fullPath: '" + item.to + "'") ||
          tree.includes("fullPath: '" + item.to + "/'"),
        item.to,
      );
      for (const lang of ["en", "mn", "ko"] as const) assert.ok(item.label[lang].trim());
    }
  }
  for (const lang of ["en", "mn", "ko"] as const) {
    const { menu, signIn, signOut } = ACCOUNT_COPY[lang];
    assert.ok(menu.trim() && signIn.trim() && signOut.trim());
  }
  const dock = source("components/bottom-nav.tsx");
  assert.match(dock, /APP_NAV/);
  assert.match(dock, /hidden lg:inline/);
  assert.match(dock, /<NotificationCenter/);
  assert.doesNotMatch(dock, /LanguageSelector/);
  assert.match(source("components/account-menu.tsx"), /ACCOUNT_NAV.map/);
});

test("settings delegates vault and keys, retains old bookmarks and offers one earnings row", () => {
  const page = source("routes/settings.tsx");
  assert.doesNotMatch(page, /key: "vault"/);
  assert.match(page, /key: "saved".*to: "\/profile".*tab: "saved"/);
  assert.match(page, /key: "api".*to: "\/keys"/);
  assert.equal(page.match(/open\("earnings"\)/g)?.length, 1);
  assert.doesNotMatch(
    page,
    /key: "(personas|subscriptions)"|VaultPanel|ApiPanel|AiKeysCard|VaultHub/,
  );
  assert.match(
    page,
    /panel === "vault"\) \{\s*void navigate\(\{ to: "\/profile".*create: search.create.*replace: true/,
  );
  assert.match(page, /panel === "api"\) \{\s*void navigate\(\{ to: "\/keys", replace: true/);
  assert.match(source("routes/profile.tsx"), /startCreating=\{search.create === "persona"\}/);
});

test("profile separates studio creation from persona creation and both assistant links open keys", () => {
  const profile = source("routes/profile.tsx");
  assert.match(profile, /<Link to="\/creator".*<Plus/);
  assert.match(profile, /\["minds", "personas", "saved"\]/);
  assert.match(profile, /search.tab \?\? "minds"/);
  assert.match(profile, /<SocialSavedGrid .*<SavedMinds/);
  const assistant = source("routes/chats.assistant.tsx");
  assert.equal(assistant.match(/to="\/keys"/g)?.length, 2);
  const runner = source("components/agent-runner.tsx");
  assert.match(runner, /to="\/keys"/);
  assert.match(runner, /to="\/settings"\s+search=\{\{ panel: "connectors"/);
  assert.doesNotMatch(assistant + runner, /panel: "api"/);
});

test("profile bookmarks normalize creation and discard unknown tabs", () => {
  assert.match(source("routes/vaults.tsx"), /throw redirect\(\{ to: "\/profile", search, replace: true/);
  assert.deepEqual(profileSearch({}), {});
  assert.deepEqual(profileSearch({ tab: "invalid" }), {});
  for (const tab of ["minds", "personas", "saved"]) assert.deepEqual(profileSearch({ tab }), { tab });
  assert.deepEqual(profileSearch({ create: "persona" }), { tab: "personas", create: "persona" });
});
