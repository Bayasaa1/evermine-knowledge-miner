import { branch, safe } from "./worker.mjs";

export const models = {
  fast: "nvidia/nemotron-3.5-lightning-30b-a3b",
  deep: "nvidia/nemotron-3.5-super-vl-120b-a12b",
};
export async function consult(task, deep = false) {
  const key = process.env.NVIDIA_API_KEY?.trim();
  if (!key) return "NVIDIA skipped (no key)";
  if (branch() !== "cloudflare-live" || !task.trim() || task.length > 4000) throw Error();
  const response = await fetch("https://integrate.api.nvidia.com/v1/chat/completions", {
    method: "POST",
    redirect: "error",
    signal: AbortSignal.timeout(90000),
    headers: { Authorization: "Bearer " + key, "Content-Type": "application/json" },
    body: JSON.stringify({
      model: process.env.NVIDIA_MODEL?.trim() || (deep ? models.deep : models.fast),
      max_tokens: deep ? 2048 : 1024,
      messages: [
        { role: "system", content: "Advise Astra only. No actions or secrets." },
        { role: "user", content: safe(task) },
      ],
    }),
  });
  if (!response.ok) throw Error();
  const choice = (await response.json()).choices?.[0];
  if (choice?.finish_reason !== "stop" || !choice.message?.content?.trim()) throw Error();
  return safe(choice.message.content);
}

if (import.meta.main) {
  const args = process.argv.slice(2);
  try {
    console.log(
      await consult(args.filter((a) => a !== "--deep").join(" "), args.includes("--deep")),
    );
  } catch {
    console.error("NVIDIA consultation unavailable");
    process.exitCode = 1;
  }
}
