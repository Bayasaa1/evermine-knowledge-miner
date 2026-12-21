import { readFileSync, mkdirSync, writeFileSync } from "node:fs";
import { resolve } from "node:path";
import { fileURLToPath } from "node:url";
export const root = fileURLToPath(new URL("../../", import.meta.url));
export const skills = [
  "supervisor-devops",
  "frontend-craft",
  "backend-security-review",
  "connectors-webmcp",
];
export function skill(name, mirror = false) {
  if (!skills.includes(name)) throw Error();
  return readFileSync(
    resolve(root, mirror ? ".claude" : ".agents", "skills", "evermind-" + name, "SKILL.md"),
    "utf8",
  );
}
if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  for (const name of skills) {
    const dir = resolve(root, ".claude/skills/evermind-" + name);
    mkdirSync(dir, { recursive: true });
    writeFileSync(resolve(dir, "SKILL.md"), skill(name));
  }
}
