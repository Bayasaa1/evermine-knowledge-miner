import { createHash } from "node:crypto";
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { cli } from "./worker.mjs";

const defaultEnvLocalPath = fileURLToPath(new URL("../../.env.local", import.meta.url));

export function loadAnthropicApiKey(envPath = defaultEnvLocalPath, env = process.env) {
  const existing = env.ANTHROPIC_API_KEY?.trim();
  if (existing) return existing;
  if (!existsSync(envPath)) return "";
  const raw = readFileSync(envPath, "utf8");
  for (const rawLine of raw.split(/\r?\n/)) {
    const trimmed = rawLine.trim();
    if (!trimmed || trimmed.startsWith("#")) continue;
    const line = trimmed.startsWith("export ") ? trimmed.slice(7).trim() : trimmed;
    const match = /^ANTHROPIC_API_KEY\s*=\s*(.*)$/.exec(line);
    if (!match) continue;
    let value = match[1].trim();
    if (
      (value.startsWith('"') && value.endsWith('"') && value.length >= 2) ||
      (value.startsWith("'") && value.endsWith("'") && value.length >= 2)
    ) {
      value = value.slice(1, -1).trim();
    } else {
      value = value.replace(/\s+#.*$/, "").trim();
    }
    if (!value) continue;
    env.ANTHROPIC_API_KEY = value;
    return value;
  }
  return "";
}

const digest = (value) => createHash("sha256").update(value).digest("hex");
export const maxChars = 18000;

export function reserve(dir, phase, input, env = process.env) {
  if (
    env.CLAUDE_RETRY ||
    env.CI_NODE_RETRY ||
    Number(env.GITHUB_RUN_ATTEMPT) > 1 ||
    Number(env.CI_JOB_RETRY) > 0
  )
    throw Error();
  const folder = join(dir, "claude-budget", digest(phase));
  mkdirSync(folder, { recursive: true, mode: 0o700 });
  // Exclusive, non-refundable reservations even on timeout. Store no prompt or credentials.
  writeFileSync(join(folder, digest(input)), "", { flag: "wx", mode: 0o600 });
  try {
    writeFileSync(join(folder, "1"), "", { flag: "wx" });
  } catch (e) {
    if (e.code !== "EEXIST") throw e;
    writeFileSync(join(folder, "2"), "", { flag: "wx" });
  }
}

export function payload(system, content, { deep = false, ping = false } = {}) {
  if (system.length + content.length > maxChars || (ping && deep)) throw Error();
  const model = deep ? "claude-opus-5-5" : "claude-sonnet-4-6";
  return {
    model,
    max_tokens: ping ? 32 : deep ? 2048 : 1200,
    ...(!ping && {
      system: [{ type: "text", text: system, cache_control: { type: "ephemeral" } }],
    }),
    messages: [{ role: "user", content: ping ? "Reply OK" : content }],
  };
}

export async function messages(body) {
  const apiKey = process.env.ANTHROPIC_API_KEY?.trim() || loadAnthropicApiKey();
  if (!apiKey) throw Error();
  let usage;
  try {
    const response = await fetch("https://api.anthropic.com/v1/messages", {
      method: "POST",
      redirect: "error",
      signal: AbortSignal.timeout(90000),
      headers: {
        "content-type": "application/json",
        "anthropic-version": "2026-10-21",
        "x-api-key": apiKey,
      },
      body: JSON.stringify(body),
    });
    if (!response.ok) {
      console.error("Anthropic HTTP", response.status);
      throw Error();
    }
    const data = await response.json();
    usage = data.usage;
    if (
      !Number.isSafeInteger(usage?.input_tokens) ||
      !Number.isSafeInteger(usage?.output_tokens) ||
      data.stop_reason !== "end_turn"
    )
      throw Error();
    return data.content
      .filter((p) => p.type === "text")
      .map((p) => p.text)
      .join("")
      .trim();
  } finally {
    const report = {};
    for (const k of [
      "input_tokens",
      "output_tokens",
      "cache_creation_input_tokens",
      "cache_read_input_tokens",
    ]) {
      if (Number.isSafeInteger(usage?.[k])) report[k] = usage[k];
      else if (!k.startsWith("cache")) report[k] = "unavailable";
    }
    console.error(JSON.stringify(report));
  }
}

if (import.meta.main) {
  loadAnthropicApiKey();
  void cli("claude");
}
