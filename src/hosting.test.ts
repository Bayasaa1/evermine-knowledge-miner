import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { targetUrl } from "./supabase-project";
import { invalidConsentRequest, normalizeForwarding } from "./hosting";

const read = (name: string) => readFileSync(new URL("../" + name, import.meta.url), "utf8");

test("independent environment documents only blank values and public browser keys", () => {
  const entries = read(".env.example")
    .split(/\r?\n/)
    .filter((line) => line && !line.startsWith("#"));
  const publicKeys = ["SUPABASE_PROJECT_ID", "SUPABASE_URL", "SUPABASE_PUBLISHABLE_KEY"];
  assert.deepEqual(
    entries.sort(),
    [
      ...publicKeys,
      ...publicKeys.map((key) => "VITE_" + key),
      "SUPABASE_SERVICE_ROLE_KEY",
      "CRON_SECRET",
      "DATABASE_URL",
      "NITRO_PRESET",
      "PUBLIC_ORIGIN",
    ]
      .map((key) => key + "=")
      .sort(),
  );
});

test("production ships only the public Supabase URL and publishable key", () => {
  const lines = read(".env.production").trim().split(/\r?\n/);
  const project = /^project_id = "([a-z0-9]+)"/m.exec(read("supabase/config.toml"))?.[1];
  assert.ok(project);
  assert.equal(lines.length, 2);
  assert.ok(lines.includes(`VITE_SUPABASE_URL=https://${project}.supabase.co`));
  assert.ok(
    lines.some((line) => /^VITE_SUPABASE_PUBLISHABLE_KEY=sb_publishable_[\w-]+$/.test(line)),
  );
  assert.doesNotMatch(read("wrangler.toml"), /^\s*(VITE_)?SUPABASE_\w+\s*=/m);
});

test("the application rejects stale project overrides", () => {
  assert.equal(targetUrl(), "https://mkkrcfiyckjgxqfuexqu.supabase.co");
  assert.throws(() => targetUrl("https://example.supabase.co"), /Unexpected Supabase/);
});

test("Pages builds only the dedicated branch", () => {
  assert.match(read("vite.config.ts"), /branch !== "cloudflare-live"/);
  const worker = read("wrangler.toml");
  assert.match(worker, /NITRO_PRESET=cloudflare-pages bun run build/);
  assert.match(worker, /pages_build_output_dir = "\.\/dist"/);
  assert.match(worker, /compatibility_flags = \["nodejs_compat"\]/);
  assert.doesNotMatch(worker, /^\s*(main|route)\s*=/m);
  assert.match(read("vite.config.ts"), /NITRO_PRESET.*"cloudflare-pages"/);
  assert.match(read("vite.config.ts"), /server: \{ entry: "server" \}/);
});

test("proxy normalization preserves body and uses only the configured origin", async () => {
  const request = new Request("https://internal.test/mcp", {
    method: "POST",
    body: "payload",
    headers: {
      forwarded: "host=other.test",
      "x-forwarded-host": "other.test",
      "x-forwarded-proto": "http",
    },
  });
  const result = normalizeForwarding(request, "https://preview.test:8443/");
  assert.equal(result.headers.get("x-forwarded-host"), "preview.test:8443");
  assert.equal(result.headers.get("x-forwarded-proto"), "https");
  assert.equal(result.headers.has("forwarded"), false);
  assert.equal(await result.text(), "payload");
});

test("discovery falls back to request URL and rejects invalid explicit origins", () => {
  const request = new Request("https://preview.test/.well-known/oauth-protected-resource");
  assert.equal(normalizeForwarding(request).headers.get("x-forwarded-host"), "preview.test");
  for (const value of [
    "http://preview.test",
    "https://preview.test/path",
    "https://user@preview.test",
  ]) {
    assert.throws(() => normalizeForwarding(request, value));
  }
});

test("consent requires exactly one nonblank authorization ID before routing", () => {
  const invalid = (path: string) => invalidConsentRequest(new URL(path, "https://example.org"));
  for (const query of [
    "",
    "?authorization_id=",
    "?authorization_id=%20",
    "?authorization_id=a&authorization_id=b",
  ]) {
    assert.equal(invalid("/oauth/consent" + query), true);
  }
  assert.equal(invalid("/oauth/consent?authorization_id=example"), false);
  assert.equal(invalid("/auth"), false);
});
