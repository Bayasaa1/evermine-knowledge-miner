console.log(
  "Lead: Astra | Antigravity: Helium ONLY | NVIDIA:",
  process.env.NVIDIA_API_KEY?.trim() ? "configured" : "skipped",
);
import { branch, status, workers } from "./worker.mjs";
import { skills, skill, root } from "./skills.mjs";
import { readFileSync } from "node:fs";
console.log("Astra workspace", branch() === "cloudflare-live" ? "ready" : "blocked");
console.log("Capabilities only. Credentials and CLI logins are not tested.");
for (const name of Object.keys(workers)) console.log(name, status(name));
for (const s of skills) {
  let ok = false;
  try {
    ok = skill(s) === skill(s, true) && skill(s).includes("name: evermind-" + s);
  } catch {}
  console.log(s, ok ? "synced" : "missing or drifted");
  if (!ok) process.exitCode = 1;
}
const servers = JSON.parse(readFileSync(root + ".mcp.json", "utf8")).mcpServers;
for (const [name, cfg] of Object.entries(servers)) {
  const keys = [...JSON.stringify(cfg).matchAll(/\$\{(\w+)\}/g)].map((m) => m[1]);
  console.log(
    name,
    keys.length
      ? keys.map((k) => k + (process.env[k]?.trim() ? " present" : " absent")).join(", ")
      : "bridge installed",
  );
}
