import { execFileSync } from "node:child_process";
import { readFileSync } from "node:fs";
const git = (...args) =>
  execFileSync("git", args, { encoding: "utf8", stdio: ["ignore", "pipe", "ignore"] }).trim();
const pattern = /^v-\d{8}-\d{4}-[a-z0-9-]+$/;
const branch = git("branch", "--show-current");
console.log("Branch", branch === "cloudflare-live" ? branch : "outside cloudflare-live");
const tags = git(
  "tag",
  "--merged",
  "HEAD",
  "--sort=-creatordate",
  "--list",
  "v-*",
  "--format=%(objecttype) %(refname:short)",
)
  .split("\n")
  .map((line) => line.split(" "))
  .filter(([type, name]) => type === "tag" && pattern.test(name));
console.log("Latest annotated release", tags[0]?.[1] ?? "none");
const entries = readFileSync("docs/VERSION_LOG.md", "utf8")
  .split(/^## /m)
  .slice(1)
  .filter((e) => pattern.test(e.split("\n")[0]))
  .slice(-5)
  .reverse();
console.log("Recorded releases (latest five)");
for (const entry of entries) {
  const sha = entry.match(/^- Commit ([a-f0-9]{40})$/m)?.[1];
  console.log(entry.split("\n")[0], sha?.slice(0, 12) ?? "pending");
}
try {
  const r = await fetch("https://evermind.pages.dev/api/public/health", {
    redirect: "error",
    cache: "no-store",
    signal: AbortSignal.timeout(15000),
  });
  const health = await r.json();
  const sha = /^[a-f0-9]{40}$/.test(health.commitSha) ? health.commitSha.slice(0, 12) : "unknown";
  console.log(
    "Production HTTP",
    r.status,
    "dbReachable",
    health.dbReachable === true,
    "commit",
    sha,
  );
  if (r.status !== 200 || health.dbReachable !== true || health.status !== "ok")
    process.exitCode = 1;
} catch {
  console.error("Production health unavailable");
  process.exitCode = 1;
}
