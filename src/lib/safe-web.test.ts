import { test } from "node:test";
import assert from "node:assert/strict";
import { fetchWebPage, WEB_FETCH_TIMEOUT_MS } from "./safe-web.server";
test("website fetching has the requested four-second timeout", () => assert.equal(WEB_FETCH_TIMEOUT_MS, 4000));
test("private destinations and redirect targets are not fetched", async () => {
  const original = globalThis.fetch;
  const visited: string[] = [];
  globalThis.fetch = (async (input: string | URL | Request) => {
    visited.push(String(input));
    return new Response(null, { status: 302, headers: { location: "https://127.0.0.1/private" } });
  }) as typeof fetch;
  try {
    assert.equal(await fetchWebPage("https://127.0.0.1"), null);
    assert.equal(await fetchWebPage("https://en.wikipedia.org/wiki/A"), null);
    assert.deepEqual(visited, ["https://en.wikipedia.org/wiki/A"]);
  } finally { globalThis.fetch = original; }
});
test("only server-listed sites are fetched, including after a redirect", async () => {
  const original = globalThis.fetch;
  const visited: string[] = [];
  globalThis.fetch = (async (input: string | URL | Request) => {
    visited.push(String(input));
    return new Response(null, { status: 302, headers: { location: "https://attacker.example/landing" } });
  }) as typeof fetch;
  try {
    for (const url of ["https://attacker.example/x", "https://wikipedia.org.attacker.example/x", "https://notgithub.com/x", "http://github.com/x", ""]) {
      assert.equal(await fetchWebPage(url), null);
    }
    assert.deepEqual(visited, []);
    assert.equal(await fetchWebPage("https://github.com/a/b"), null);
    assert.deepEqual(visited, ["https://github.com/a/b"]);
  } finally { globalThis.fetch = original; }
});
test("a listed site's page is read", async () => {
  const original = globalThis.fetch;
  globalThis.fetch = (async () => new Response("<html><title>Mind</title><body>Hello world</body></html>", { headers: { "content-type": "text/html" } })) as typeof fetch;
  try {
    assert.deepEqual(await fetchWebPage("https://developer.mozilla.org/en-US/docs/Web"), { title: "Mind", body: "Mind Hello world" });
  } finally { globalThis.fetch = original; }
});
