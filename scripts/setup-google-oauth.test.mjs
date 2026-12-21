import test from "node:test";
import assert from "node:assert/strict";
import { enableGoogle } from "./setup-google-oauth.mjs";

const env = {
  SUPABASE_ACCESS_TOKEN: "test-token",
  GOOGLE_CLIENT_ID: "test-id",
  GOOGLE_CLIENT_SECRET: "test-secret",
};
const pages = "https://evermind.pages.dev/**";
test("Google setup preserves redirects, only patches Google and adds Pages once", async () => {
  for (const previous of ["https://example.org/**", null, pages]) {
    const calls = [];
    await enableGoogle(env, async (url, init) => {
      assert.equal(url, "https://api.supabase.com/v1/projects/mkkrcfiyckjgxqfuexqu/config/auth");
      assert.equal(init.headers.Authorization, "Bearer test-token");
      assert.equal(init.redirect, "error");
      calls.push(init);
      return Response.json({ uri_allow_list: previous, site_url: "unchanged" });
    });
    assert.deepEqual(
      calls.map((c) => c.method),
      ["GET", "PATCH"],
    );
    assert.equal(calls[0].body, undefined);
    assert.deepEqual(JSON.parse(calls[1].body), {
      external_google_enabled: true,
      external_google_client_id: "test-id",
      external_google_secret: "test-secret",
      ...(previous === pages ? {} : { uri_allow_list: previous ? previous + "," + pages : pages }),
    });
  }
});
test("missing credentials and unexpected config cannot overwrite redirects", async () => {
  for (const name of Object.keys(env)) {
    let called = false;
    await assert.rejects(
      enableGoogle({ ...env, [name]: " " }, async () => {
        called = true;
      }),
      /Missing environment/,
    );
    assert.equal(called, false);
  }
  await assert.rejects(
    enableGoogle(env, async () => Response.json({})),
    /allowlist/,
  );
});
test("response bodies and network failure details stay private", async () => {
  await assert.rejects(
    enableGoogle(env, async () => {
      throw Error(env.GOOGLE_CLIENT_SECRET);
    }),
    { message: "Supabase GET request failed" },
  );
  await assert.rejects(
    enableGoogle(env, async (_, init) =>
      init.method === "GET"
        ? Response.json({ uri_allow_list: "" })
        : new Response(env.GOOGLE_CLIENT_SECRET, { status: 403 }),
    ),
    { message: "Supabase PATCH HTTP 403" },
  );
});
