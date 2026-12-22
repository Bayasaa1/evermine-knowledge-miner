import { chromium, devices, webkit } from "playwright-core";
import { existsSync } from "node:fs";
const site = "https://evermind.pages.dev";
const db = "https://mkkrcfiyckjgxqfuexqu.supabase.co";
const failures = new Set();
const browserOnly = process.argv[2] === "--browser-only";
const expected = browserOnly ? undefined : process.argv[2];
const check = (ok, label) => {
  if (!ok) failures.add(label);
};
async function request(url, options = {}) {
  return fetch(url, { ...options, redirect: "manual", signal: AbortSignal.timeout(25000) });
}
async function api(path, status, method = "GET") {
  try {
    const r = await request(site + path, { method, headers: { Origin: site } });
    check(r.status === status, path + " HTTP " + r.status);
    if (path === "/api/public/health") {
      const json = await r.json();
      check(json.dbReachable === true && json.status === "ok", "database");
      check(
        /^[a-f0-9]{40}$/.test(json.commitSha) && (!expected || json.commitSha === expected),
        "deployment SHA",
      );
    } else await r.body?.cancel();
  } catch {
    failures.add(path);
  }
}
async function view(browser, device, platform) {
  const ctx = await browser.newContext({ ...devices[device], serviceWorkers: "block" });
  // Anonymous HTTP smoke test. Never open authenticated realtime channels.
  await ctx.routeWebSocket("**/*", (socket) => socket.close());
  console.log(platform, "anonymous HTTP only, realtime and third-party resources excluded");
  const page = await ctx.newPage();
  let errors = 0,
    serverErrors = 0;
  const blocked = new Set();
  const isWebKit = browser.browserType().name() === "webkit";
  page.on("console", (msg) => {
    if (msg.type() !== "error") return;
    if (
      blocked.has(msg.location().url) &&
      (msg.text().startsWith("Failed to load resource: net::ERR_FAILED") ||
        (isWebKit && msg.text().startsWith("Failed to load resource")))
    )
      return;
    errors++;
    console.error(
      platform,
      "console",
      msg.location().lineNumber,
      /hydrat/i.test(msg.text()) ? "hydration" : "error",
    );
    failures.add(platform + " console error");
  });
  page.on("response", (r) => {
    if (r.status() >= 500) {
      serverErrors++;
      failures.add(platform + " HTTP 5xx");
    }
  });
  let scriptBytes = 0,
    scripts = 0,
    styles = 0;
  page.on("pageerror", (error) => {
    console.error(
      platform,
      "runtime",
      error.name,
      /hydrat/i.test(error.message) ? "hydration" : "exception",
    );
    errors++;
    failures.add(platform + " runtime error");
  });
  // Anonymous GETs only. Keep proxy TLS verification and avoid third-party writes or tracking.
  await ctx.route("**/*", async (route) => {
    const req = route.request(),
      url = new URL(req.url());
    if (![site, db].includes(url.origin) || !["GET", "HEAD", "OPTIONS"].includes(req.method())) {
      blocked.add(req.url());
      return route.abort();
    }
    const start = performance.now();
    const order = url.searchParams.get("order")?.split(".")[0];
    const label =
      url.origin !== db
        ? req.resourceType()
        : url.pathname === "/rest/v1/project_content" &&
            ["created_at", "view_count"].includes(order)
          ? "project_content." + order
          : "supabase";
    try {
      const headers = {};
      for (const [k, v] of Object.entries(req.headers()))
        if (
          [
            "accept",
            "user-agent",
            "origin",
            "access-control-request-headers",
            "access-control-request-method",
            "range",
            "prefer",
            "accept-profile",
          ].includes(k) ||
          (url.origin === db && k === "apikey")
        )
          headers[k] = v;
      const r = await request(url, { headers, method: req.method() });
      if (url.origin === db || r.status >= 400)
        console.log(platform, label, r.status, Math.round(performance.now() - start), "ms");
      if (r.status >= 400) failures.add(platform + " " + req.resourceType() + " HTTP " + r.status);
      const h = Object.fromEntries(r.headers);
      for (const k of [
        "content-length",
        "content-encoding",
        "transfer-encoding",
        "set-cookie",
        "connection",
      ])
        delete h[k];
      const body = Buffer.from(await r.arrayBuffer());
      if (r.ok && url.origin === site) {
        if (
          ["script", "stylesheet"].includes(req.resourceType()) &&
          (!body.length ||
            !h["content-type"]?.includes(
              req.resourceType() === "script" ? "javascript" : "text/css",
            ))
        ) {
          failures.add(platform + " invalid static asset");
        }
        if (req.resourceType() === "script" && h["content-type"]?.includes("javascript")) {
          scripts++;
          scriptBytes += body.length;
        }
        if (req.resourceType() === "stylesheet" && h["content-type"]?.includes("text/css"))
          styles++;
      }
      await route.fulfill({ status: r.status, headers: h, body });
    } catch (error) {
      if (!page.isClosed()) {
        console.error(platform, label, error.name, Math.round(performance.now() - start), "ms");
        failures.add(platform + " network");
        await route.abort().catch(() => {});
      }
    }
  });
  for (const [path, selector] of [
    ["/", '[data-feed-platform="' + platform + '"]'],
    ["/auth", "form:has(input[type=email]) button[type=submit]:enabled"],
  ]) {
    try {
      const started = performance.now();
      const response = await page.goto(site + path, {
        waitUntil: "domcontentloaded",
        timeout: 45000,
      });
      check(response?.status() === 200, platform + path);
      await page.locator(selector).first().waitFor({ state: "visible", timeout: 35000 });
      if (path === "/") {
        const card = page.locator(selector).first();
        await card.locator("[data-feed-stage]").waitFor({ state: "visible" });
        await card.locator("[data-feed-rail]").waitFor({ state: "attached" });
      }
      await page.waitForLoadState("load", { timeout: 25000 });
      const readyMs = Math.round(performance.now() - started);

      const layout = await page.evaluate(
        async (excluded) => {
          await document.fonts.ready;
          const visible = [...document.images].filter((img) => {
            const r = img.getBoundingClientRect();
            return (
              r.width > 0 &&
              r.height > 0 &&
              r.bottom > 0 &&
              r.top < innerHeight &&
              r.right > 0 &&
              r.left < innerWidth
            );
          });
          const checked = visible.filter((img) => !excluded.includes(img.currentSrc || img.src));
          const results = await Promise.allSettled(
            checked.map((img) =>
              Promise.race([img.decode(), new Promise((_, reject) => setTimeout(reject, 5000))]),
            ),
          );
          return {
            excludedImages: visible.length - checked.length,
            overflow: document.documentElement.scrollWidth - document.documentElement.clientWidth,
            broken: results.filter((r) => r.status === "rejected").length,
          };
        },
        [...blocked].filter((url) => ![site, db].includes(new URL(url).origin)),
      );
      console.log(platform, path, { readyMs, ...layout });
      if (path === "/") {
        const feed = await page.evaluate(() => {
          const cards = [...document.querySelectorAll("[data-feed-platform]")];
          const rail = [...document.querySelectorAll("[data-feed-rail] > button")];
          return {
            cards: cards.length,
            media: document.querySelectorAll("[data-feed-stage] video, [data-feed-stage] iframe")
              .length,
            playing: [...document.querySelectorAll("[data-feed-stage] video")].filter(
              (v) => !v.paused,
            ).length,
            targets:
              rail.length > 0 && rail.every((el) => el.offsetHeight >= 44 && el.offsetWidth >= 44),
            readable: [...document.querySelectorAll("[data-feed-rail] > button span")].every(
              (el) => parseFloat(getComputedStyle(el).fontSize) >= 12,
            ),
          };
        });
        console.log(platform, feed);
        check(
          feed.cards > 0 && feed.cards <= 7 && feed.media <= 3 && feed.playing <= 1,
          platform + " player window",
        );
        check(feed.targets && feed.readable, platform + " rail accessibility");
      }
      check(layout.overflow <= 1, platform + path + " overflow");
      check(layout.broken === 0, platform + path + " broken image");
      check(readyMs <= 20000, platform + path + " slow readiness");
      check(scripts > 0 && styles > 0, platform + " JS/CSS");
    } catch (error) {
      console.error(
        platform,
        path,
        error.name,
        "selector",
        selector,
        "matches",
        await page.locator(selector).count(),
      );
      failures.add(platform + " rendering " + path);
    }
  }
  await ctx.close();
  console.log(platform, { scripts, scriptBytes, styles, errors, serverErrors });
}
async function main() {
  if (expected && !/^[a-f0-9]{40}$/.test(expected)) throw Error();
  if (!browserOnly)
    await Promise.all([
      api("/api/public/health", 200),
      api("/api/public/ping", 204),
      api("/oauth/consent", 404),
      api("/oauth/consent?authorization_id=", 404),
      api("/api/public/cron/resume-mining", 401, "POST"),
      api("/api/mind-level", 200),
      api("/api/mind-face", 200),
      api("/api/agent-run", 401),
      api("/api/connectors", 401),
      api("/api/assistant-chat", 401),
      api("/api/mind-chat", 401, "POST"),
    ]);
  const executablePath =
    process.env.CHROMIUM_PATH || ["/usr/bin/chromium", "/usr/bin/google-chrome"].find(existsSync);
  for (const [device, platform] of [
    ["iPhone 13", "safari"],
    ["Pixel 7", "android"],
  ]) {
    const nativeEngine = platform === "safari" && process.env.VERIFY_WEBKIT === "1";
    const browser = nativeEngine
      ? await webkit.launch()
      : await chromium.launch({ executablePath });
    try {
      console.log(platform, browser.browserType().name());
      await view(browser, device, platform);
    } finally {
      await browser.close();
    }
  }
}
try {
  await main();
} catch {
  failures.add("Browser or verifier setup (check Chromium and optional SHA)");
}
if (failures.size) {
  console.error([...failures].join("\n"));
  process.exitCode = 1;
} else
  console.log(
    browserOnly
      ? "PASS: mobile feed, controls, email forms and static assets"
      : "PASS: Pages health, APIs, JS/CSS, Safari and Android feed layouts, email forms",
  );
