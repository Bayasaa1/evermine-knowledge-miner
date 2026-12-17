import { existsSync, readdirSync, mkdirSync, writeFileSync } from "node:fs";
import { tmpdir, homedir } from "node:os";
import { join, resolve } from "node:path";
import { pathToFileURL, fileURLToPath } from "node:url";
import { spawn, spawnSync } from "node:child_process";
import { createServer } from "node:net";
import { setTimeout as sleep } from "node:timers/promises";
import { parseArgs } from "node:util";

const { values } = parseArgs({ options: {
  out: { type: "string" }, url: { type: "string" }, routes: { type: "string" },
  help: { type: "boolean", short: "h" },
}});
if (values.help) {
  console.log("bun|node scripts/visual-audit.mjs [--url=http://localhost:5173] [--routes=/,/search] [--out=DIR]");
  process.exit(0);
}
const out = resolve(values.out || join(tmpdir(), "evermine-visual-audit"));
const routes = (values.routes ?? "/,/search,/chats,/chats/assistant,/creator,/mining,/settings,/keys,/profile,/profile?tab=minds,/profile?tab=personas,/profile?tab=saved,/profile?create=persona,/community").split(",").map(s => s.trim());
const windows = process.platform === "win32";
const profiles = {
  android: { viewport: { width: 360, height: 800 }, hasTouch: true, isMobile: true, deviceScaleFactor: 2 },
  desktop: { viewport: { width: 1440, height: 900 }, deviceScaleFactor: 1 },
};

async function playwright() {
  try { return await import("playwright"); } catch (error) {
    const roots = readdirSync(tmpdir()).filter(n => /^bunx-.*-playwright@latest$/.test(n))
      .map(n => join(tmpdir(), n, "node_modules"));
    for (const args of [null, ["root"], ["root", "-g"]]) {
      if (args) {
        const result = spawnSync("npm", args, { shell: windows, encoding: "utf8", timeout: 5000 });
        if (result.status !== 0) continue;
        roots.push(result.stdout.trim());
      }
      for (const root of roots.splice(0)) {
        const path = join(root, "playwright", "index.mjs");
        if (existsSync(path)) return import(pathToFileURL(path).href);
      }
    }
    throw new Error("Install playwright or run bunx playwright@latest --version", { cause: error });
  }
}

async function launch() {
  const { chromium } = await playwright();
  const options = { handleSIGINT: false, handleSIGTERM: false, handleSIGHUP: false };
  try { return await chromium.launch(options); } catch (error) {
    const executablePath = [
      process.env.CHROME_PATH, "C:/Program Files/Google/Chrome/Application/chrome.exe",
      join(homedir(), "AppData/Local/Google/Chrome/Application/chrome.exe"),
      "/usr/bin/chromium", "/usr/bin/chromium-browser", "/usr/bin/google-chrome",
      "/snap/bin/chromium", "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome",
      "/Applications/Chromium.app/Contents/MacOS/Chromium",
    ].find(path => path && existsSync(path));
    if (!executablePath) throw error;
    return chromium.launch({ ...options, executablePath });
  }
}

let server, browser;
function stop() {
  if (!server?.pid) return;
  if (windows) {
    const result = spawnSync("taskkill", ["/pid", String(server.pid), "/t", "/f"], { encoding: "utf8" });
    if (result.status !== 0 && server.exitCode === null) {
      console.warn(result.error || result.stderr);
      server.stdin?.end();
      process.exitCode = 1;
    }
  } else {
    try { process.kill(-server.pid, "SIGKILL"); } catch (e) { if (e.code !== "ESRCH") throw e; }
  }
  server = undefined;
}
process.on("exit", stop);
for (const signal of ["SIGINT","SIGTERM","SIGHUP"]) process.once(signal, async () => {
  stop();
  await browser?.close();
  process.exit(1);
});

async function start() {
  const socket = createServer();
  await new Promise((ok, fail) => socket.once("error", fail).listen(0, "127.0.0.1", ok));
  const { port } = socket.address();
  await new Promise(ok => socket.close(ok));
  const url = "http://127.0.0.1:" + port;
  console.log("Starting Vite", url);
  server = spawn("bunx", ["vite","dev","--port",String(port),"--strictPort","--host","127.0.0.1"], {
    cwd: fileURLToPath(new URL("../", import.meta.url)), detached: !windows,
    stdio: ["pipe", "inherit", "inherit"],
  });
  let failure;
  server.on("error", e => failure = e);
  for (const end = Date.now()+60000; Date.now()<end;) {
    if (failure) throw failure;
    if (server.exitCode != null) throw new Error("Vite exited before readiness");
    try {
      const response = await fetch(url, { signal: AbortSignal.timeout(6000) });
      await response.body?.cancel();
      if (response.status === 200) return url;
    } catch {}
    await sleep(300);
  }
  throw new Error("Vite did not return HTTP 200 within 60s");
}

// Runs in the page. Keep raw bounds for clipping and painted bounds for collisions.
function geometry(bottom) {
  const issues = [];
  const w = innerWidth, h = innerHeight, root = document.documentElement;
  const selector = 'button,a[href],input:not([type=hidden]),select,textarea,[role=button],[role=tab]';
  const all = [...document.querySelectorAll("body *")];
  const styles = new Map();
  function css(e) {
    if (!styles.has(e)) styles.set(e, getComputedStyle(e));
    return styles.get(e);
  }
  const label = e => e.localName + (e.id ? "#" + e.id : "") + " " +
    (e.getAttribute("aria-label") || e.innerText || e.className || "").toString().trim().slice(0,70);
  function box(e) {
    const r = e.getBoundingClientRect();
    if (r.width <= 2 || (r.height > 0 && r.height <= 2) || !e.getClientRects().length) return;
    let { left, right, top, bottom } = r, scroller = false, fixed;
    for (let p=e; p; p=p.parentElement) {
      const s = css(p);
      if (+s.opacity === 0 || s.visibility !== "visible" || s.display === "none" ||
          p.getAttribute("aria-hidden") === "true" || s.contentVisibility === "hidden") return;
      if (s.position === "fixed") fixed = p;
      if (p === e || p === root || p === document.body) continue;
      if (s.overflowX === "visible" && s.overflowY === "visible") continue;
      const a = p.getBoundingClientRect();
      if (/auto|scroll/.test(s.overflowX)) scroller = true;
      if (s.overflowX !== "visible") {
        left = Math.max(left,a.left); right = Math.min(right,a.right);
      }
      if (s.overflowY !== "visible") {
        top = Math.max(top,a.top); bottom = Math.min(bottom,a.bottom);
      }
      if (right <= left || bottom < top || (r.height && bottom === top)) return;
    }
    return { e,r,left,right,top,bottom,scroller,fixed };
  }
  const controls = [...document.querySelectorAll(selector)].map(box).filter(Boolean);
  if (!bottom) {
    if (root.scrollWidth > w+1) issues.push({type:"overflow", width:root.scrollWidth, viewport:w,
      offenders:all.map(e => ({e,right:e.getBoundingClientRect().right})).filter(x => x.right>w+1)
        .sort((a,b)=>b.right-a.right).slice(0,6).map(x=>({element:label(x.e),right:x.right}))});
    for (const {e,r,scroller} of controls) {
      if (!r.height || (!scroller && (r.left < -1 || r.right > w+1)))
        issues.push({type:"clipped",element:label(e),rect:r.toJSON()});
    }
  }
  const semantic = 'header,nav,[role=banner],[role=navigation]';
  const bars = all.filter(e=>css(e).position==="fixed" || e.matches(semantic)).map(box).filter(b=>b && b.fixed &&
    b.right>0 && b.left<w && b.bottom>0 && b.top<h &&
    (b.e.matches(semantic) ||
      (!b.e.querySelector(semantic) && b.r.width>=w*.5 && b.r.height<h*.45 && (b.top<=24 || b.bottom>=h-24))));
  const related = (a,b)=>a.contains(b)||b.contains(a);
  function collision(a,b) {
    if (related(a.e,b.e)) return;
    const l=Math.max(a.left,b.left,0), t=Math.max(a.top,b.top);
    const dx=Math.min(a.right,b.right,w)-l, dy=Math.min(a.bottom,b.bottom)-t;
    if (dx<=2 || dy<=2) return;
    if (a.fixed !== b.fixed || (t>=0 && t+dy<=h)) {
      const hit = [0.5,0.15,0.85].some(f=>{
        const stack=document.elementsFromPoint(l+dx*f,t+dy*f);
        return [a,b].every(x=>stack.some(el=>x.e.contains(el)));
      });
      if (!hit) return;
    }
    return {elements:[label(a.e),label(b.e)],dx,dy};
  }
  const visible = controls.filter(a=>a.bottom>0 && a.top<h);
  const list = bottom ? visible : controls;
  for (const [i,a] of list.entries()) {
    for (const b of list.slice(i+1)) {
      if (bottom && !a.fixed && !b.fixed) continue;
      // Report cross-bar collisions once, against the bar instead of each icon.
      if (bars.some(bar=>(!bottom || bar.bottom>=h/2) && bar.e.contains(a.e)!==bar.e.contains(b.e))) continue;
      const overlap=collision(a,b);
      if (overlap) issues.push({type:"overlap",...overlap});
    }
  }
  if (bottom) {
    const main=document.querySelector("main,[role=main]") || document.body;
    const last=[...main.querySelectorAll("p,li,h1,h2,h3,h4,img,video,article,footer,div,span")]
      .filter(e=>!e.closest(selector) && (!e.children.length || e.matches("p,li,article,footer")) &&
        (e.textContent.trim() || e.matches("img,video")))
      .map(box).filter(a=>a && !a.fixed && a.bottom>0 && a.top<h)
      .sort((a,b)=>b.bottom-a.bottom)[0];
    if (last) visible.push(last);
  }
  for (const bar of bars) {
    if (bottom && bar.bottom<h/2) continue;
    for (const a of visible) {
      const overlap=collision(a,bar);
      if (overlap) issues.push({type:"occlusion",...overlap});
    }
  }
  return issues.map(issue=>({...issue,position:bottom?"bottom":"top"}));
}

async function audit(base,route,name,profile) {
  const violations=[];
  const screenshot=name+"-"+(route.replace(/^\//,"").replace(/[^\w-]+/g,"-") || "home")+".png";
  const result={route,viewport:name,screenshot,violations};
  const page=await browser.newPage(profile);
  page.on("pageerror",e=>violations.push({type:"pageerror",message:e.message}));
  page.on("console",m=>{
    if (m.type()==="error" && !/^Failed to load resource: the server responded with a status of (401|403)\b/.test(m.text()))
      violations.push({type:"console.error",message:m.text(),location:m.location()});
  });
  try {
    const response=await page.goto(new URL(route,base).href,{waitUntil:"domcontentloaded",timeout:30000});
    if (!response?.ok()) violations.push({type:"http",status:response?.status()});
    await page.waitForLoadState("networkidle",{timeout:4000}).catch(()=>{});
    await page.waitForFunction(()=>document.body.innerText.trim() &&
      ![...document.querySelectorAll('[aria-busy=true],[data-slot=skeleton],.skeleton')].some(e=>e.offsetHeight),
      null,{timeout:3000}).catch(()=>{});
    await page.waitForTimeout(350);
    result.url=page.url();
    const boundary=await page.locator("body").innerText({timeout:2000});
    if (/This page didn't load|Хуудас ачаалж чадсангүй|페이지를 불러오지 못했습니다|Something went wrong|Unexpected Application Error|Minified React error/i.test(boundary))
      violations.push({type:"error-boundary"});
    for (const bottom of [false,true]) {
      await page.evaluate(end=>window.scrollTo({top:end?document.documentElement.scrollHeight:0,behavior:"instant"}),bottom);
      await page.waitForTimeout(200);
      if (!bottom) await page.screenshot({path:join(out,screenshot),timeout:10000});
      violations.push(...await page.evaluate(geometry,bottom));
    }
    const language = 'button[aria-haspopup="menu"]:has(svg.lucide-languages)';
    if (await page.locator(`aside ${language}, nav ${language}`).count())
      violations.push({type:"language-in-navigation"});
    if (route === "/settings") {
      await page.locator(language).click({timeout:3000});
      const options = page.getByRole("menuitem");
      await options.first().waitFor({state:"visible",timeout:3000});
      result.languageScreenshot = screenshot.replace(/\.png$/, "-language.png");
      await page.screenshot({path:join(out,result.languageScreenshot),animations:"disabled",timeout:10000});
      const clipped = await options.evaluateAll(items => items.filter(item => {
        item.scrollIntoView({block:"nearest",behavior:"instant"});
        const {left,right,top,bottom} = item.getBoundingClientRect();
        return [top+2,bottom-2].some(y => !item.contains(document.elementFromPoint((left+right)/2,y)));
      }).map(item => item.textContent));
      if (clipped.length) violations.push({type:"language-options-clipped",clipped});
    }
  } catch(e) {
    violations.push({type:"audit",message:e.message});
    await page.screenshot({path:join(out,screenshot),timeout:3000}).catch(()=>{});
  } finally { await page.close(); }
  console.log(name,route,violations.length,"violations");
  return result;
}

try {
  mkdirSync(out,{recursive:true});
  browser=await launch();
  const base=values.url || await start();
  const results=[];
  for (const route of routes) for (const [name,profile] of Object.entries(profiles)) {
    results.push(await audit(base,route,name,profile));
    const total=results.reduce((n,r)=>n+r.violations.length,0);
    writeFileSync(join(out,"report.json"),JSON.stringify({base,total,results},null,2));
    if (total) process.exitCode=1;
  }
  console.log("Report:",join(out,"report.json"));
} finally {
  stop();
  await browser?.close();
}

