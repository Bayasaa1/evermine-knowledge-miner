import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { normalizeForwarding } from "./hosting";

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
      "VITE_DIRECT_SUPABASE_AUTH",
      "SUPABASE_SERVICE_ROLE_KEY",
      "MINING_CRON_SECRET",
      "DATABASE_URL",
      "NITRO_PRESET",
      "PUBLIC_ORIGIN",
    ]
      .map((key) => key + "=")
      .sort(),
  );
});

test("host builds opt into Nitro without changing the default worker entry", () => {
  const vercel = JSON.parse(read("vercel.json"));
  assert.equal(vercel.build.env.NITRO_PRESET, "vercel");
  assert.equal(vercel.buildCommand, "bun run build");
  assert.equal(vercel.outputDirectory, undefined);
  const worker = read("wrangler.toml");
  assert.match(worker, /NITRO_PRESET=cloudflare-pages bun run build/);
  assert.match(worker, /wrangler pages deploy dist/);
  assert.match(worker, /compatibility_flags = \["nodejs_compat"\]/);
  assert.doesNotMatch(worker, /^\s*(main|pages_build_output_dir|name|route)\s*=/m);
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
