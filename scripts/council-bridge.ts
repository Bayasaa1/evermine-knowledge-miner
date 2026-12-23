/** Run with bun run council:bridge. Only this process receives the founder session.
 * The CLI sees an exported source snapshot. Proposed changes are checked in a
 * disposable clone and tested in a container without credentials or networking. */
import { spawnSync } from "node:child_process";
import { copyFileSync, mkdtempSync, mkdirSync, readFileSync, rmSync } from "node:fs";
import { join } from "node:path";
import { tmpdir } from "node:os";
import { fileURLToPath } from "node:url";
import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import { projectUrl } from "../src/supabase-project.ts";
import {
  COUNCIL_LOCKED_BRANCH,
  encodeCouncilMessage,
  isCouncilFounderUser,
} from "../src/lib/ai-council.ts";
import type { Database } from "../src/integrations/supabase/types.ts";

export const LOCKED_BRANCH = COUNCIL_LOCKED_BRANCH;
const root = fileURLToPath(new URL("../", import.meta.url));
type Client = SupabaseClient<Database>;
type Task = Database["public"]["Tables"]["council_tasks"]["Row"];
const refs = "refs/heads/" + LOCKED_BRANCH;

export function validateBridgeBranch(current: string, target = LOCKED_BRANCH) {
  if (current.trim() !== LOCKED_BRANCH || target !== LOCKED_BRANCH) throw Error("Branch blocked");
}

export function isForbiddenPath(path: string) {
  // No runner, workflow, auth, migration, mining or configuration edits.
  return (
    !/^src\/(?:components|routes|hooks|lib)\/[a-zA-Z0-9_.$/-]+\.(tsx?|css)$/.test(path) ||
    /(^|\/)\.|\.\.|\/api\/|council|\.server\.|\.functions\.|auth|supabase|mining|mine-|checkpoint|vault|secret|token|credential|\.test\./i.test(
      path,
    )
  );
}

export function unsafeContent(value: string) {
  return /(?:-----BEGIN [^\n]*PRIVATE KEY|(?:sbp_|sb_secret_|sb_publishable_|cfut_|cfat_|cfpt_|gh[pousr]_|github_pat_|sk-|AIza|GOCSPX-|AKIA|xox[baprs]-)[a-zA-Z0-9_-]{10,}|eyJ[\w-]{10,}\.[\w-]+\.|(?:password|secret|api[_-]?key|token|authorization)["']?\s*[:=]\s*["'][^"'\n]{6,}|[a-z]+:\/\/[^/\s]+:[^/\s]+@|ever-mind\.dev|[\w+/=-]{80,})/i.test(
    value,
  );
}

export function checkOrigin(url: string) {
  if (
    !/^(?:https:\/\/github\.com\/|git@github\.com:)Bayasaa1\/evermine-knowledge-miner(?:\.git)?$/i.test(
      url,
    )
  )
    throw Error("Unexpected Git remote");
  return url;
}

export function checkClaim(
  task: Pick<
    Task,
    "status" | "approved_at" | "target_branch" | "user_id" | "started_at" | "task_prompt"
  >,
  owner: string,
) {
  if (
    task.status !== "running" ||
    !task.approved_at ||
    !task.started_at ||
    task.user_id !== owner ||
    task.target_branch !== LOCKED_BRANCH ||
    !task.task_prompt.trim() ||
    unsafeContent(task.task_prompt)
  )
    throw Error("Invalid claim");
}

export function agentSpec(name: string) {
  if (name === "claude")
    return [
      "claude",
      "-p",
      "--tools",
      "Read,Glob,Grep",
      "--strict-mcp-config",
      "--mcp-config",
      '{"mcpServers":{}}',
      "--no-session-persistence",
      "--output-format",
      "text",
    ];
  if (!["astra", "codex"].includes(name)) throw Error("Unknown agent");
  return ["codex", "exec", "--skip-git-repo-check", "--sandbox", "read-only", "--ephemeral", "-"];
}

// No shell, untrusted arguments, inherited application secrets or raw subprocess
// diagnostics in reports. Only fixed stage names, exit codes and compiler codes.
function command(cwd: string, bin: string, args: string[], input = "") {
  const env: NodeJS.ProcessEnv = { GIT_TERMINAL_PROMPT: "0" };
  for (const key of [
    "PATH",
    "HOME",
    "USER",
    "USERPROFILE",
    "SystemRoot",
    "TEMP",
    "TMP",
    "SSH_AUTH_SOCK",
    "LANG",
  ]) {
    const value = process.env[key];
    if (key === "SSH_AUTH_SOCK" && bin !== "git") continue;
    if (value) env[key] = value;
  }
  const r = spawnSync(bin, args, {
    cwd,
    input,
    env,
    shell: false,
    encoding: "utf8",
    timeout: 900000,
    maxBuffer: 16 * 1024 * 1024,
  });
  if (r.status !== 0) {
    const codes = [...new Set([r.stdout, r.stderr].join("\n").match(/\bTS\d{4,5}\b/g))].slice(
      0,
      10,
    );
    throw new StageFailure([bin, "exit", r.status ?? "unavailable", ...codes].join(" "));
  }
  return r.stdout;
}

class StageFailure extends Error {}
const git = (cwd: string, ...args: string[]) =>
  command(cwd, "git", ["-c", "core.hooksPath=/dev/null", ...args]).trimEnd();

function preflight() {
  validateBridgeBranch(git(root, "branch", "--show-current"));
  if (git(root, "status", "--porcelain")) throw Error("Dirty checkout");
  const origin = checkOrigin(git(root, "remote", "get-url", "origin"));
  if (git(root, "remote", "get-url", "--push", "--all", "origin") !== origin)
    throw Error("Push remote");
  return origin;
}

export function validatePatch(patch: string) {
  if (
    !patch.startsWith("diff --git ") ||
    patch.length > 160000 ||
    unsafeContent(patch) ||
    /^(?:GIT binary patch|Binary files |deleted file|old mode|new mode|rename |copy |new file mode (?!100644))/m.test(
      patch,
    )
  )
    throw Error("Rejected patch");
  const files = patch.split("\n").filter((l) => l.startsWith("diff --git "));
  if (!files.length || files.length > 15) throw Error("Patch size");
  for (const line of files) {
    const match = /^diff --git a\/(\S+) b\/\1$/.exec(line);
    if (!match || isForbiddenPath(match[1]!)) throw Error("Blocked file");
  }
}

const checks = [
  "bun x tsc --noEmit",
  "bun x tsc -p scripts --noEmit",
  "bun run lint:logic",
  "npm run security:scan",
  "bun test src/",
  "node --test scripts/*.test.*",
  "bun run build",
];

async function runTask(db: Client, owner: string, task: Task) {
  const log: string[] = [];
  let stage = "Validate approved task";
  let temp: string | undefined;
  let release: { commit_sha: string; release_tag: string } | undefined;
  try {
    checkClaim(task, owner);
    const origin = preflight();
    temp = mkdtempSync(join(tmpdir(), "evermind-council-"));
    const repo = join(temp, "repo");
    const source = join(temp, "source");
    mkdirSync(source);
    stage = "Clone cloudflare-live";
    git(temp, "clone", "--single-branch", "--no-tags", "--branch", LOCKED_BRANCH, origin, repo);
    validateBridgeBranch(git(repo, "branch", "--show-current"));
    const base = git(repo, "rev-parse", "HEAD");
    if (base !== git(root, "rev-parse", "HEAD")) throw Error("Pull latest release first");
    git(repo, "checkout-index", "-a", "--prefix=" + source + "/");
    // The repository contains public settings only. Do not expose env files to the CLI.
    for (const file of [".env.production", ".env.example"])
      rmSync(join(source, file), { force: true });
    stage = "Generate source patch";
    const [agent, ...args] = agentSpec(process.env["COUNCIL_AGENT"] || "astra");
    const prompt = [
      "Read this exported snapshot only. No commands that change files, no Git, network or deployment.",
      "Return only a complete unified Git diff (diff --git a/path b/path) without fences.",
      "Only TypeScript, TSX or CSS in src/components, src/routes, src/hooks or src/lib.",
      "Do not touch authentication, server endpoints, Council, mining, vaults or credentials.",
      "Approved cloudflare-live task:",
      task.task_prompt,
    ].join("\n");
    const patch = command(source, agent!, args, prompt).trimEnd() + "\n";
    stage = "Validate patch and scan staged changes";
    validatePatch(patch);
    command(repo, "git", ["apply", "--index", "--whitespace=error", "-"], patch);
    const files = git(repo, "diff", "--cached", "--name-only", "-z").split("\0").filter(Boolean);
    if (!files.length || files.some(isForbiddenPath)) throw Error("Blocked path");
    for (const file of files) {
      if (
        !git(repo, "ls-files", "-s", "--", file).startsWith("100644 ") ||
        unsafeContent(git(repo, "show", ":" + file))
      )
        throw Error("Unsafe content");
    }
    const tree = git(repo, "write-tree");
    stage = "Build isolated QA image";
    const deps = join(temp, "deps");
    mkdirSync(deps);
    for (const file of ["package.json", "bun.lock"])
      copyFileSync(join(repo, file), join(deps, file));
    const image = command(
      deps,
      "docker",
      ["build", "--quiet", "-f", "-", "."],
      [
        "FROM node:24-bookworm",
        "RUN npm install -g bun@1.4.5",
        "WORKDIR /work",
        "COPY package.json bun.lock ./",
        "RUN bun install --frozen-lockfile",
        "ENV NITRO_PRESET=cloudflare-pages",
        "ENV CI=true",
      ].join("\n"),
    ).trim();
    if (!/^sha256:[a-f0-9]{64}$/.test(image)) throw Error("Invalid image");
    const snapshot = join(temp, "snapshot");
    mkdirSync(snapshot);
    git(repo, "checkout-index", "-a", "--prefix=" + snapshot + "/");
    for (const gate of checks) {
      stage = gate;
      // The command is selected from fixed literals, never the task or CLI output.
      command(temp, "docker", [
        "run",
        "--rm",
        "--network=none",
        "--cap-drop=ALL",
        "--security-opt=no-new-privileges",
        "--pids-limit=512",
        "--log-driver=none",
        "--mount",
        "type=bind,src=" + snapshot + ",dst=/snapshot,readonly",
        image,
        "sh",
        "-ec",
        "cp -R /snapshot/. /work/ && git init -q -b cloudflare-live && " + gate,
      ]);
      log.push("PASS " + gate);
    }
    stage = "Recheck approval and publish";
    if (
      preflight() !== origin ||
      git(root, "rev-parse", "HEAD") !== base ||
      git(repo, "rev-parse", "HEAD") !== base ||
      git(repo, "write-tree") !== tree ||
      git(repo, "remote", "get-url", "--push", "--all", "origin") !== origin
    )
      throw Error("Checkout changed");
    validateBridgeBranch(git(repo, "branch", "--show-current"));
    const { data: current } = await db
      .from("council_tasks")
      .select("*")
      .eq("id", task.id)
      .eq("user_id", owner)
      .eq("status", "running")
      .eq("started_at", task.started_at!)
      .maybeSingle()
      .throwOnError();
    if (
      !current ||
      current.task_prompt !== task.task_prompt ||
      current.approved_at !== task.approved_at
    )
      throw Error("Stale approval");
    checkClaim(current, owner);
    const slug = task.id.slice(0, 8);
    git(repo, "commit", "-m", "Apply approved Council task " + slug);
    const sha = git(repo, "rev-parse", "HEAD");
    if (git(repo, "rev-parse", "HEAD^{tree}") !== tree) throw Error("Unverified commit");
    const tag =
      "v-" +
      new Date().toISOString().replace(/[-:]/g, "").slice(0, 13).replace("T", "-") +
      "-council-" +
      slug;
    git(repo, "tag", "-a", tag, "-m", "Approved Council release " + slug);
    validateBridgeBranch(git(repo, "branch", "--show-current"));
    git(
      repo,
      "push",
      "--atomic",
      "--no-follow-tags",
      "origin",
      refs + ":" + refs,
      "refs/tags/" + tag + ":refs/tags/" + tag,
    );
    release = { commit_sha: sha, release_tag: tag };
    log.push("PASS atomic push " + sha + " " + tag);
  } catch (err) {
    log.push("FAIL " + stage + (err instanceof StageFailure ? " (" + err.message + ")" : ""));
  } finally {
    if (temp)
      try {
        rmSync(temp, { recursive: true, force: true });
      } catch {
        log.push("Local cleanup failed");
      }
  }
  const logs = log.join("\n");
  const summary = release
    ? "All checks passed. Pushed " + release.release_tag
    : "Stopped during " + stage + ". Check the local runner.";
  const { data } = await db
    .from("council_tasks")
    .update({ ...release, logs, result_summary: summary, status: release ? "succeeded" : "failed" })
    .eq("id", task.id)
    .eq("user_id", owner)
    .eq("status", "running")
    .eq("started_at", task.started_at!)
    .select("id")
    .maybeSingle()
    .throwOnError();
  if (!data) throw Error("Stale task");
  const body = encodeCouncilMessage(
    {
      member: "chatgpt",
      mode: "debate",
      model: "local-bridge",
      status: release ? "ok" : "error",
      ...(!release ? { error: summary + " " + log.at(-1) } : {}),
    },
    summary + "\n\n" + logs,
  );
  await db
    .from("chat_messages")
    .insert({ user_id: owner, mind_id: "council:hub", role: "agent", lang: "en", body })
    .throwOnError();
  if (release) {
    preflight();
    git(root, "pull", "--ff-only", "--no-tags", "origin", LOCKED_BRANCH);
  }
}

export async function pollOnce(db: Client, owner: string) {
  preflight();
  const { data: id } = await db.rpc("claim_council_task").throwOnError();
  if (!id) return;
  const { data: task } = await db
    .from("council_tasks")
    .select("*")
    .eq("user_id", owner)
    .eq("id", id)
    .eq("status", "running")
    .eq("target_branch", LOCKED_BRANCH)
    .not("approved_at", "is", null)
    .single()
    .throwOnError();
  if (task) await runTask(db, owner, task);
}

async function main() {
  preflight();
  const token = process.env["COUNCIL_ACCESS_TOKEN"];
  const key =
    process.env["VITE_SUPABASE_PUBLISHABLE_KEY"] ??
    readFileSync(join(root, ".env.production"), "utf8").match(
      /^VITE_SUPABASE_PUBLISHABLE_KEY=["']?([\w-]+)/m,
    )?.[1];
  if (!key?.startsWith("sb_publishable_") || !token) throw Error("Founder session required");
  const db = createClient<Database>(projectUrl, key, {
    auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
    global: { headers: { Authorization: "Bearer " + token } },
  });
  const {
    data: { user },
  } = await db.auth.getUser(token);
  if (!user || !isCouncilFounderUser(user) || (await db.rpc("is_council_founder")).data !== true)
    throw Error("Forbidden");
  console.log("Council bridge active on cloudflare-live.");
  do {
    await pollOnce(db, user.id);
    if (process.argv.includes("--once")) return;
    await new Promise((resolve) => setTimeout(resolve, 15000));
  } while (true);
}

if (import.meta.main)
  void main().catch(() => {
    console.error(
      "Council bridge stopped. Check the clean cloudflare-live checkout, founder session and task status.",
    );
    process.exitCode = 1;
  });
