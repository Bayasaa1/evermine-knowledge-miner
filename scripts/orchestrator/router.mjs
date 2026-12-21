import { branch, run, safe, status } from "./worker.mjs";
import { consult } from "./nvidia.mjs";

export function plan(prompt) {
  if (!prompt.trim() || prompt.length > 64000) throw Error();
  const steps = [];
  for (let part of safe(prompt).split(/\n\s*(?:\d+[.)]|[-*])\s+|^\d+[.)]\s+/m)) {
    part = part.trim();
    while (part) {
      let end = Math.min(part.length, 4000);
      if (part.length > end) end = part.lastIndexOf(" ", end) || end;
      if (end < 1) end = 4000;
      const task = part.slice(0, end);
      const worker = /\b(push|deploy|release|commit|secrets?)\b/i.test(task)
        ? "astra"
        : /\b(ui|css|safari|android|design)\b/i.test(task)
          ? "antigravity"
          : "nvidia";
      steps.push({ task, worker, deep: /architecture|audit|security/i.test(task) });
      part = part.slice(end).trim();
    }
  }
  return steps;
}

export async function route(prompt, dry = false) {
  if (branch() !== "cloudflare-live") throw Error();
  const steps = plan(prompt);
  for (const step of steps) {
    if (step.worker === "antigravity") {
      const { cloud, local } = status(step.worker);
      if (!cloud && !local) step.worker = "astra";
    }
    if (step.worker === "nvidia" && !process.env.NVIDIA_API_KEY?.trim()) step.worker = "astra";
    if (dry || step.worker === "astra") continue;
    try {
      step.advice =
        step.worker === "nvidia"
          ? await consult(step.task, step.deep)
          : await run(step.worker, { task: step.task });
    } catch {
      step.worker = "astra";
      step.unavailable = true;
    }
  }
  return steps;
}
if (import.meta.main) {
  const args = process.argv.slice(2);
  try {
    console.log(
      JSON.stringify(
        await route(args.filter((a) => a !== "--dry-run").join(" "), args.includes("--dry-run")),
      ),
    );
  } catch {
    console.error("Routing blocked");
    process.exitCode = 1;
  }
}
