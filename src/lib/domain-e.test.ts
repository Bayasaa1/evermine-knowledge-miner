import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import ts from "typescript";
import {
  clearTranslationCache,
  flushTranslations,
  getCachedTranslation,
  requestTranslation,
  subscribeTranslations,
} from "./dynamic-translate";
import { getLang, setGlobalLang, subscribeLang } from "./i18n";
import { deletePost } from "./community";
import { loadDiscoveryIndex } from "./search-discovery";
import { chatHeadsKey, parseChatHeads, readChatHeads } from "../components/chat-heads";

function storage() {
  const values = new Map<string, string>();
  return {
    values,
    getItem: (k: string) => values.get(k) ?? null,
    setItem: (k: string, v: string) => values.set(k, v),
    removeItem: (k: string) => values.delete(k),
  };
}

function mockGlobal(key: string, value: unknown) {
  const old = Object.getOwnPropertyDescriptor(globalThis, key);
  Object.defineProperty(globalThis, key, { configurable: true, value });
  return () => {
    if (old) Object.defineProperty(globalThis, key, old);
    else Reflect.deleteProperty(globalThis, key);
  };
}

const hasSession = async () => true;
test("A-E01 cleared batches cannot publish late results", async () => {
  const localStorage = storage();
  const restore = mockGlobal("window", { localStorage });
  let events = 0;
  const off = subscribeTranslations(() => events++);
  try {
    let finish!: (v: { texts: string[] }) => void;
    let start!: () => void;
    const started = new Promise<void>((resolve) => (start = resolve));
    requestTranslation("private", "mn");
    const job = flushTranslations({
      hasSession,
      translate: () =>
        new Promise((resolve) => {
          finish = resolve;
          start();
        }),
    });
    await started;
    clearTranslationCache();
    events = 0;
    finish({ texts: ["late"] });
    await job;
    assert.equal(events, 0);
    assert.equal(localStorage.values.size, 0);
    assert.equal(getCachedTranslation("private", "mn"), null);
  } finally {
    off();
    clearTranslationCache();
    restore();
  }
});

test("A-E02 prototype names are ordinary translation keys", async () => {
  const localStorage = storage();
  const restore = mockGlobal("window", { localStorage });
  try {
    localStorage.setItem("evermind-i18n-cache:ko", '{"constructor":42,"bad":[]}');
    const keys = ["constructor", "toString", "__proto__"];
    for (const key of keys) {
      assert.equal(getCachedTranslation(key, "ko"), null);
      requestTranslation(key, "ko");
    }
    await flushTranslations({
      hasSession,
      translate: async ({ data }) => ({ texts: data.texts.map((t) => "ok-" + t) }),
    });
    for (const key of keys) assert.equal(getCachedTranslation(key, "ko"), "ok-" + key);
    assert.deepEqual(
      JSON.parse(localStorage.getItem("evermind-i18n-cache:ko")!),
      Object.fromEntries(keys.map((k) => [k, "ok-" + k])),
    );
  } finally {
    clearTranslationCache();
    restore();
  }
});

test("A-E03 restricted storage preserves subscription and direction", () => {
  const deny = () => {
    throw new DOMException("denied", "SecurityError");
  };
  const restore = mockGlobal("window", {
    localStorage: { getItem: deny, setItem: deny },
    addEventListener() {},
  });
  const documentElement = {};
  const reset = mockGlobal("document", { documentElement });
  const old = getLang();
  let calls = 0;
  let off: (() => void) | undefined;
  try {
    off = subscribeLang(() => calls++);
    setGlobalLang("ar");
    assert.deepEqual(documentElement, { lang: "ar", dir: "rtl" });
    setGlobalLang("mn");
    assert.deepEqual(documentElement, { lang: "mn", dir: "ltr" });
    assert.equal(calls, 2);
  } finally {
    off?.();
    setGlobalLang(old);
    reset();
    restore();
  }
});

test("H-04 chat heads purge legacy data and isolate accounts", () => {
  const store = storage();
  const head = { id: "a", title: "A" };
  store.setItem("evermind.chatHeads", JSON.stringify([head]));
  store.setItem(
    chatHeadsKey("one")!,
    JSON.stringify([null, {}, head, { id: " ", title: "x" }, { id: "b", title: 1 }]),
  );
  assert.deepEqual(readChatHeads("two", store), []);
  assert.equal(store.getItem("evermind.chatHeads"), null);
  assert.deepEqual(readChatHeads("one", store), [head]);
  assert.deepEqual(readChatHeads(null, store), []);
  assert.deepEqual(parseChatHeads("{"), []);
});

test("H-05 post deletion requires a returned id", async () => {
  const remove = (data: { id: string }[], error: Error | null = null) =>
    deletePost("p", {
      from(table: string) {
        assert.equal(table, "user_posts");
        return {
          delete() {
            return this;
          },
          eq(k: string, id: string) {
            assert.deepEqual([k, id], ["id", "p"]);
            return this;
          },
          select(col: string) {
            assert.equal(col, "id");
            return { data, error };
          },
        };
      },
    } as unknown as NonNullable<Parameters<typeof deletePost>[1]>);
  await assert.rejects(remove([], new Error("failed")), /failed/);
  await assert.rejects(remove([]), /Post not found/);
  await remove([{ id: "p" }]);
});

test("A-E04 H-07 discovery scopes outlines, forwards cancellation and surfaces errors", async () => {
  const signal = new AbortController().signal;
  const tables = ["projects", "project_content", "creator_personas", "project_outlines"];
  const run = async (empty: boolean, fail?: string) => {
    const seen: string[] = [];
    const data: Record<string, unknown[]> = {
      projects: [{ id: "a" }],
      project_content: ["a", "b"].map((project_id) => ({ project_id, id: project_id, tags: [] })),
      project_outlines: [{ project_id: "a", keywords: ["key"], video_keywords: { b: ["topic"] } }],
    };
    const db = {
      from(table: string) {
        if (empty) assert.notEqual(table, "project_outlines");
        return {
          select() {
            return this;
          },
          eq() {
            return this;
          },
          order() {
            return this;
          },
          range(a: number, b: number) {
            assert.deepEqual([a, b], [24, 47]);
            return this;
          },
          in(col: string, ids: string[]) {
            assert.deepEqual([col, ids], ["project_id", ["a", "b"]]);
            return this;
          },
          async abortSignal(s: AbortSignal) {
            seen.push(table);
            assert.equal(s, signal);
            return {
              data: empty ? [] : (data[table] ?? []),
              error: fail === table ? new Error(table) : null,
            };
          },
        };
      },
    };
    const result = await loadDiscoveryIndex(
      db as unknown as Parameters<typeof loadDiscoveryIndex>[0],
      24,
      signal,
    );
    assert.deepEqual(seen, empty ? tables.slice(0, 3) : tables);
    return result;
  };
  assert.deepEqual(await run(true), { hits: [], more: false });
  const { hits } = await run(false);
  assert.deepEqual(hits.find((h) => h.id === "project:a")?.tags, ["key"]);
  assert.ok(hits.some((h) => h.id === "topic:topic"));
  for (const table of tables) await assert.rejects(run(false, table), new RegExp(table));
});

const source = (file: string) =>
  readFileSync(new URL("../" + file + ".tsx", import.meta.url), "utf8");
test("H-01 H-02 H-03 EN/MN/KO copy and navigation have matching entries", () => {
  for (const file of [
    "routes/__root",
    "routes/auth",
    "routes/profile",
    "routes/community",
    "routes/chats.index",
    "routes/search",
    "components/bottom-nav",
  ]) {
    const tree = ts.createSourceFile(
      file,
      source(file),
      ts.ScriptTarget.Latest,
      true,
      ts.ScriptKind.TSX,
    );
    const locales = new Map<string, string[]>();
    function visit(node: ts.Node) {
      if (ts.isPropertyAssignment(node) && ["en", "mn", "ko"].includes(node.name.getText())) {
        const body = node.initializer;
        if (ts.isObjectLiteralExpression(body))
          locales.set(
            node.name.getText(),
            body.properties
              .map((p) => {
                if (ts.isPropertyAssignment(p))
                  assert.doesNotMatch(p.initializer.getText(), /^""$/);
                return p.name!.getText();
              })
              .sort(),
          );
        if (ts.isArrayLiteralExpression(body))
          locales.set(
            node.name.getText(),
            body.elements.map((e) => {
              assert.match(e.getText(), /label:\s*"[^"]+"/);
              return e.getText().match(/to:\s*"([^"]+)"/)![1]!;
            }),
          );
      }
      ts.forEachChild(node, visit);
    }
    visit(tree);
    assert.ok(locales.get("en")?.length, file);
    for (const lang of ["mn", "ko"])
      assert.deepEqual(locales.get(lang), locales.get("en"), file + " " + lang);
  }
});

test("H-08 search route synchronizes both inputs on URL changes", () => {
  const route = source("routes/search");
  assert.match(route, /const searchQ = Route\.useSearch\(\)\.q/);
  assert.match(
    route,
    /useEffect\(\(\) => \{\s*setQ\(searchQ\);\s*setQuery\(searchQ\.trim\(\)\);\s*\}, \[searchQ\]\)/,
  );
});
