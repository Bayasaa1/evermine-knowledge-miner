// Operator-only, single-release integration check. Never register this as an HTTP handler.
import { randomBytes, randomUUID } from "node:crypto";
import { readFileSync } from "node:fs";
import { chromium } from "playwright-core";

const site = "https://evermind.pages.dev";
const db = "https://mkkrcfiyckjgxqfuexqu.supabase.co";
const {
  CF_PAGES_BRANCH,
  CF_PAGES_COMMIT_SHA,
  SUPABASE_URL,
  SUPABASE_PUBLISHABLE_KEY: pub,
  SUPABASE_SERVICE_ROLE_KEY: admin,
} = process.env;
const report = (label, status) => console.log("PRIVATE_QA", label, status);
function check(ok) {
  if (!ok) throw Error("QA check failed");
}
async function call(path, method = "GET", payload, access = pub, jwt) {
  const headers = { apikey: access };
  if (jwt) headers.authorization = "Bearer " + jwt;
  const binary = Buffer.isBuffer(payload);
  if (payload) headers["content-type"] = binary ? "video/webm" : "application/json";
  return fetch(db + path, {
    method,
    redirect: "error",
    headers,
    body: binary ? payload : JSON.stringify(payload),
    signal: AbortSignal.timeout(15000),
  });
}
async function json(...args) {
  const r = await call(...args);
  if (!r.ok) {
    report("API status", r.status);
    throw Error();
  }
  return r.json();
}
async function cleanup(label, operation) {
  for (let i = 0; i < 3; i++) {
    try {
      await operation();
      report(label, true);
      return true;
    } catch {
      await new Promise((r) => setTimeout(r, 1000));
    }
  }
  report(label, false);
  return false;
}
async function run() {
  check(
    CF_PAGES_BRANCH === "cloudflare-live" &&
      /^[a-f0-9]{40}$/.test(CF_PAGES_COMMIT_SHA) &&
      process.argv[2] === CF_PAGES_COMMIT_SHA,
  );
  check(
    SUPABASE_URL === db && admin?.startsWith("sb_secret_") && pub?.startsWith("sb_publishable_"),
  );
  const media = readFileSync(new URL("./fixtures/qa-video.webm", import.meta.url));
  const types = readFileSync("src/integrations/supabase/types.ts", "utf8");
  const fields = [...types.matchAll(/^      (\w+): \{\n        Row: \{\n([\s\S]*?)^        \}/gm)];
  const failures = [];
  for (const [, table, body] of fields) {
    const cols = [...body.matchAll(/^          (\w+):/gm)].map((m) => m[1]);
    check(cols.length);
    const r = await call(
      "/rest/v1/" + table + "?limit=0&select=" + cols.join(","),
      "GET",
      undefined,
      admin,
    );
    if (!r.ok) failures.push(table);
    await r.body?.cancel();
  }
  report("verified table projections", fields.length - failures.length);
  for (const table of failures) report("projection failed", table);
  const bucket = await json("/storage/v1/bucket/user_media", "GET", undefined, admin);
  check(bucket.id === "user_media" && bucket.public === false);
  report("private bucket", true);
  const email = "evermind-qa-" + randomUUID() + "@example.com";
  const password = randomBytes(32).toString("base64url") + "aA1!";
  let uid,
    path,
    browser,
    step = "create",
    clean = true;
  try {
    const user = await json(
      "/auth/v1/admin/users",
      "POST",
      { email, password, email_confirm: true },
      admin,
    );
    check(user.email === email && /^[\da-f-]{36}$/.test(user.id));
    uid = user.id;
    step = "email login";
    const session = await json("/auth/v1/token?grant_type=password", "POST", { email, password });
    const jwt = session.access_token;
    check(jwt && (await json("/auth/v1/user", "GET", undefined, pub, jwt)).id === uid);
    report(step, true);
    for (const route of ["agent-run", "assistant-chat", "connectors"]) {
      step = route;
      const r = await fetch(site + "/api/" + route, {
        redirect: "error",
        headers: { Authorization: "Bearer " + jwt },
        signal: AbortSignal.timeout(12000),
      });
      report(step, r.status);
      check(r.status === 200 && r.headers.get("content-type")?.includes("application/json"));
      await r.body.cancel();
    }
    // Legacy RLS allows owner reads only. Use the import role for upload, session for signing.
    path = uid + "/" + randomUUID() + ".webm";
    step = "upload";
    await json("/storage/v1/object/user_media/" + path, "POST", media, admin);
    step = "private read";
    check(
      [400, 401, 403, 404].includes((await call("/storage/v1/object/user_media/" + path)).status),
    );
    step = "owner sign";
    const signed = await json(
      "/storage/v1/object/sign/user_media/" + path,
      "POST",
      { expiresIn: 90 },
      pub,
      jwt,
    );
    const address = new URL("/storage/v1" + signed.signedURL, db);
    check(
      address.origin === db && address.pathname === "/storage/v1/object/sign/user_media/" + path,
    );
    const video = await fetch(address, { redirect: "error", signal: AbortSignal.timeout(15000) });
    check(video.ok && Buffer.from(await video.arrayBuffer()).equals(media));
    report("signed bytes", true);
    step = "browser launch";
    browser = await chromium.launch({
      env: { PATH: process.env.PATH, HOME: process.env.HOME },
      timeout: 15000,
    });
    const page = await browser.newPage();
    await page.route("**/*", (route) =>
      [site, db].includes(new URL(route.request().url()).origin) ? route.continue() : route.abort(),
    );
    step = "browser form";
    page.setDefaultTimeout(35000);
    await page.goto(site + "/auth", { waitUntil: "domcontentloaded" });
    const submit = page.locator("form button[type=submit]").first();
    await page.locator("form button[type=submit]:enabled").first().waitFor();
    step = "signed playback";
    check(
      await page.evaluate(async (src) => {
        const el = document.createElement("video");
        el.muted = true;
        el.playsInline = true;
        document.body.append(el);
        el.src = src;
        return Promise.race([
          new Promise((resolve) => {
            el.ontimeupdate = () => {
              if (el.currentTime > 0 && el.videoWidth > 0) resolve(true);
            };
            el.play().catch(() => resolve(false));
          }),
          new Promise((resolve) => setTimeout(() => resolve(false), 10000)),
        ]);
      }, address.href),
    );
    report(step, true);
    step = "browser login";
    await page.locator("input[type=email]").fill(email);
    await page.locator("input[type=password]").fill(password);
    const [logged] = await Promise.all([
      page.waitForResponse(
        (r) => r.url().startsWith(db + "/auth/v1/token?") && r.request().method() === "POST",
      ),
      submit.click(),
    ]);
    report("browser status", logged.status());
    check(logged.ok() && (await logged.json()).user?.id === uid);
    // New accounts may remain on /auth for optional interest selection.
    await page.waitForLoadState("domcontentloaded");
    report(step, true);
  } catch {
    report(step, false);
    process.exitCode = 1;
  } finally {
    if (path)
      clean = await cleanup("object removed", async () => {
        await json("/storage/v1/object/user_media", "DELETE", { prefixes: [path] }, admin);
        const list = await json(
          "/storage/v1/object/list/user_media",
          "POST",
          { prefix: uid + "/", limit: 1 },
          admin,
        );
        check(Array.isArray(list) && list.length === 0);
      });
    if (uid && clean)
      clean = await cleanup("user removed", async () => {
        const endpoint = "/auth/v1/admin/users/" + uid;
        const del = await call(endpoint, "DELETE", undefined, admin);
        check(del.ok || del.status === 404);
        check((await call(endpoint, "GET", undefined, admin)).status === 404);
      });
    await browser?.close();
    check(clean && fields.length === 51 && !failures.length);
  }
}
run().catch(() => {
  report("incomplete", true);
  process.exitCode = 1;
});
