/**
 * Local Founder Council -> Astra/Codex/Claude execution bridge.
 *
 * Strictly locked to branch `cloudflare-live`. NEVER touches `main` or `ever-mind.dev`,
 * never commits secrets, and posts pass/fail execution reports back into Council Room.
 *
 * Usage:
 *   bun run council:bridge          # continuous poll (every 15s)
 *   bun run council:bridge -- --once
 */
import { execFileSync, spawnSync } from "node:child_process";
import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { createClient, type SupabaseClient } from "@supabase/supabase-js";

function hasSecretPattern(text: string): boolean {
  if (/\b(?:sbp_|sb_secret_|cfut_|cfat_|cfpt_|ghp_|github_pat_)[a-zA-Z0-9_-]{16,}/.test(text)) {
    return true;
  }
  if (/\bsk-[\w-]{20,}/.test(text)) return true;
  if (
    /(?:cloudflare_api_token|cf_api_token|cloudflare_api_key|supabase_service_role_key)["']?\s*[:=]\s*["']?[\w-]{30,}/i.test(
      text,
    )
  ) {
    return true;
  }
  return false;
}

export const LOCKED_BRANCH = "cloudflare-live";
const COUNCIL_THREAD_ID = "council:hub";
const DEFAULT_POLL_MS = 15_000;
const ROOT = fileURLToPath(new URL("../", import.meta.url));

export function loadEnvLocal(envPath = join(ROOT, ".env.local"), env = process.env): void {
  if (!existsSync(envPath)) return;
  const raw = readFileSync(envPath, "utf8");
  for (const rawLine of raw.split(/\r?\n/)) {
    const trimmed = rawLine.trim();
    if (!trimmed || trimmed.startsWith("#")) continue;
    const line = trimmed.startsWith("export ") ? trimmed.slice(7).trim() : trimmed;
    const idx = line.indexOf("=");
    if (idx <= 0) continue;
    const key = line.slice(0, idx).trim();
    if (env[key]?.trim()) continue;
    let value = line.slice(idx + 1).trim();
    if (
      (value.startsWith('"') && value.endsWith('"') && value.length >= 2) ||
      (value.startsWith("'") && value.endsWith("'") && value.length >= 2)
    ) {
      value = value.slice(1, -1).trim();
    } else {
      value = value.replace(/\s+#.*$/, "").trim();
    }
    if (value) env[key] = value;
  }
}

export function validateBridgeBranch(currentBranch: string, targetBranch?: string): void {
  if (currentBranch.trim() !== LOCKED_BRANCH) {
    throw new Error(
      `Bridge aborted: current branch is "${currentBranch.trim()}", expected "${LOCKED_BRANCH}".`,
    );
  }
  if (targetBranch !== undefined && targetBranch !== LOCKED_BRANCH) {
    throw new Error(
      `Bridge aborted: task target_branch "${targetBranch}" is forbidden (locked to "${LOCKED_BRANCH}").`,
    );
  }
}

export function isForbiddenPath(filePath: string): boolean {
  const norm = filePath.replace(/\\/g, "/").trim();
  return /(^|\/)(\.env[^/]*|.*\.(key|pem|p12)|\.dev\.vars.*)$/i.test(norm);
}

function git(...args: string[]): string {
  return execFileSync("git", args, {
    cwd: ROOT,
    encoding: "utf8",
    stdio: ["ignore", "pipe", "pipe"],
  }).trim();
}

function runCommand(cmd: string, args: string[]): { ok: boolean; output: string } {
  const res = spawnSync(cmd, args, {
    cwd: ROOT,
    encoding: "utf8",
    timeout: 10 * 60 * 1000,
    maxBuffer: 8 * 1024 * 1024,
    shell: process.platform === "win32",
  });
  const combined = `${res.stdout ?? ""}\n${res.stderr ?? ""}`.trim();
  return { ok: res.status === 0, output: combined.slice(-3500) };
}

function redact(text: string): string {
  return text
    .replace(/\b(?:sbp_|sb_secret_|cfut_|ghp_|sk-|AIza)[\w.-]{10,}/g, "[redacted]")
    .slice(-3500);
}

function resolveAgentCommand(taskPrompt: string): { cmd: string; args: string[] } {
  const custom = process.env["COUNCIL_AGENT_CMD"]?.trim();
  if (custom) {
    const parts = custom.split(/\s+/);
    return { cmd: parts[0]!, args: [...parts.slice(1), taskPrompt] };
  }
  const agent = (process.env["COUNCIL_AGENT"] || "astra").toLowerCase();
  if (agent === "claude") {
    return { cmd: "claude", args: ["-p", taskPrompt] };
  }
  // Default: Astra / OpenAI Codex CLI
  return { cmd: "codex", args: ["exec", "--approve-for-me", taskPrompt] };
}

type TaskRow = {
  id: string;
  user_id: string;
  title: string;
  task_prompt: string;
  debate_summary: string;
  target_branch: string;
  status: string;
};

async function postCouncilReport(
  sb: SupabaseClient,
  userId: string,
  title: string,
  ok: boolean,
  bodyText: string,
) {
  const meta = {
    member: "chatgpt",
    mode: "debate",
    status: ok ? "ok" : "error",
    model: "local-bridge",
    ...(ok ? {} : { error: `${title}: verification failed` }),
  };
  await sb.from("chat_messages").insert({
    user_id: userId,
    mind_id: COUNCIL_THREAD_ID,
    role: "agent",
    lang: "en",
    body: `[[ev-council:${JSON.stringify(meta)}]]\n${redact(bodyText)}`,
  } as never);
}

async function processTask(sb: SupabaseClient, task: TaskRow): Promise<void> {
  const startedAt = new Date().toISOString();
  const branch = git("branch", "--show-current");
  validateBridgeBranch(branch, task.target_branch);

  const logs: string[] = [`[${startedAt}] Claimed task ${task.id} (${task.title}) on ${branch}`];

  const { cmd, args } = resolveAgentCommand(
    `Work ONLY on branch cloudflare-live. Never touch main, ever-mind.dev, or secrets.\n\nTask: ${task.title}\n\n${task.task_prompt}`,
  );
  logs.push(`Running agent: ${cmd} ${args[0] ?? ""}`);
  const agentRes = runCommand(cmd, args);
  logs.push(redact(agentRes.output));
  if (!agentRes.ok) {
    const summary = `Local coding agent failed for "${task.title}". Push aborted.`;
    await sb
      .from("council_tasks")
      .update({
        status: "failed",
        logs: redact(logs.join("\n\n")),
        result_summary: summary,
        finished_at: new Date().toISOString(),
        updated_at: new Date().toISOString(),
      } as never)
      .eq("id", task.id);
    await postCouncilReport(sb, task.user_id, task.title, false, `${summary}\n\n${logs.join("\n")}`);
    return;
  }

  // Mandatory verification gates before any commit/push.
  const gates: [string, string[]][] = [
    ["bun", ["x", "tsc", "--noEmit"]],
    ["bun", ["run", "lint:logic"]],
    ["bun", ["test", "src/"]],
    ["bun", ["run", "build"]],
  ];
  for (const [gateCmd, gateArgs] of gates) {
    logs.push(`Gate: ${gateCmd} ${gateArgs.join(" ")}`);
    const gateRes = runCommand(gateCmd, gateArgs);
    if (!gateRes.ok) {
      logs.push(redact(gateRes.output));
      const summary = `Gate failed (${gateCmd} ${gateArgs.join(" ")}). Deploy aborted.`;
      await sb
        .from("council_tasks")
        .update({
          status: "failed",
          logs: redact(logs.join("\n\n")),
          result_summary: summary,
          finished_at: new Date().toISOString(),
          updated_at: new Date().toISOString(),
        } as never)
        .eq("id", task.id);
      await postCouncilReport(
        sb,
        task.user_id,
        task.title,
        false,
        `${summary}\n\n${redact(gateRes.output)}`,
      );
      return;
    }
  }

  // Safety check before staging/committing.
  validateBridgeBranch(git("branch", "--show-current"), LOCKED_BRANCH);
  const changed = git("status", "--porcelain")
    .split(/\r?\n/)
    .map((line) => line.slice(3).trim())
    .filter(Boolean);
  const forbidden = changed.filter(isForbiddenPath);
  if (forbidden.length > 0) {
    const summary = `Refused to commit forbidden secret paths: ${forbidden.join(", ")}`;
    await sb
      .from("council_tasks")
      .update({
        status: "failed",
        logs: redact(logs.join("\n\n") + "\n" + summary),
        result_summary: summary,
        finished_at: new Date().toISOString(),
        updated_at: new Date().toISOString(),
      } as never)
      .eq("id", task.id);
    await postCouncilReport(sb, task.user_id, task.title, false, summary);
    return;
  }

  if (changed.length > 0) {
    const diff = git("diff");
    if (hasSecretPattern(diff)) {
      const summary = "Secret pattern detected in git diff. Commit and push aborted.";
      await sb
        .from("council_tasks")
        .update({
          status: "failed",
          logs: redact(logs.join("\n\n") + "\n" + summary),
          result_summary: summary,
          finished_at: new Date().toISOString(),
          updated_at: new Date().toISOString(),
        } as never)
        .eq("id", task.id);
      await postCouncilReport(sb, task.user_id, task.title, false, summary);
      return;
    }
    git("add", "--", ...changed);
    git("commit", "-m", `feat(council): ${task.title.slice(0, 72)}`);
  }

  const sha = git("rev-parse", "HEAD");
  const stamp = new Date().toISOString().replace(/[-:]/g, "").slice(0, 13).replace("T", "-");
  const tag = `v-${stamp}-council-${task.id.slice(0, 8)}`;
  git("tag", "-a", tag, "-m", `Council task: ${task.title}`);
  git("push", "origin", `${LOCKED_BRANCH}:${LOCKED_BRANCH}`);
  git("push", "origin", tag);

  const summary = `Succeeded on ${LOCKED_BRANCH} (${sha.slice(0, 12)}, tag ${tag}). All gates passed.`;
  await sb
    .from("council_tasks")
    .update({
      status: "succeeded",
      commit_sha: sha,
      release_tag: tag,
      logs: redact(logs.join("\n\n")),
      result_summary: summary,
      finished_at: new Date().toISOString(),
      updated_at: new Date().toISOString(),
    } as never)
    .eq("id", task.id);
  await postCouncilReport(sb, task.user_id, task.title, true, summary);
}

async function pollOnce(sb: SupabaseClient): Promise<boolean> {
  validateBridgeBranch(git("branch", "--show-current"));
  const { data } = await sb
    .from("council_tasks")
    .select("id,user_id,title,task_prompt,debate_summary,target_branch,status")
    .eq("status", "queued")
    .eq("target_branch", LOCKED_BRANCH)
    .order("created_at", { ascending: true })
    .limit(1);
  const candidate = (data as TaskRow[] | null)?.[0];
  if (!candidate) return false;

  const { data: claimed } = await sb
    .from("council_tasks")
    .update({
      status: "running",
      started_at: new Date().toISOString(),
      updated_at: new Date().toISOString(),
    } as never)
    .eq("id", candidate.id)
    .eq("status", "queued")
    .select("id,user_id,title,task_prompt,debate_summary,target_branch,status")
    .maybeSingle();

  if (!claimed) return false;
  await processTask(sb, claimed as TaskRow);
  return true;
}

async function main() {
  loadEnvLocal();
  const once = process.argv.includes("--once");
  const supabaseUrl = process.env["SUPABASE_URL"] || process.env["VITE_SUPABASE_URL"];
  const serviceKey = process.env["SUPABASE_SERVICE_ROLE_KEY"];
  if (!supabaseUrl || !serviceKey) {
    console.error("Missing SUPABASE_URL or SUPABASE_SERVICE_ROLE_KEY in environment / .env.local.");
    process.exit(1);
  }
  validateBridgeBranch(git("branch", "--show-current"));
  const sb = createClient(supabaseUrl, serviceKey, { auth: { persistSession: false } });
  console.log(`Council bridge active on ${LOCKED_BRANCH} (${once ? "once" : "polling 15s"}).`);
  do {
    try {
      await pollOnce(sb);
    } catch (err) {
      console.error(redact(err instanceof Error ? err.message : String(err)));
    }
    if (once) break;
    await new Promise((r) => setTimeout(r, DEFAULT_POLL_MS));
  } while (true);
}

if (import.meta.main) {
  void main();
}
