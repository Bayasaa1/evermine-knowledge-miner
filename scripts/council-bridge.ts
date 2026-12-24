/** Run with bun run council:bridge. Only this process receives the founder session.
 * The CLI sees an exported source snapshot. Proposed changes are checked in a
 * disposable clone and tested in a container without credentials or networking. */
import { spawnSync } from "node:child_process";
import {
  copyFileSync,
  existsSync,
  mkdtempSync,
  mkdirSync,
  readdirSync,
  readFileSync,
  rmSync,
} from "node:fs";
import { join } from "node:path";
import { tmpdir } from "node:os";
import { fileURLToPath } from "node:url";
import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import { projectUrl } from "../src/supabase-project.ts";
import {
  COUNCIL_ANTHROPIC_VERSION,
  COUNCIL_AUDIT_TITLE_PREFIX,
  COUNCIL_DEFAULT_CLAUDE_MODEL,
  COUNCIL_LOCKED_BRANCH,
  COUNCIL_THREAD_ID,
  encodeCouncilMessage,
  isCouncilFounderUser,
  type CouncilMemberId,
} from "../src/lib/ai-council.ts";
import type { Database } from "../src/integrations/supabase/types.ts";

export const LOCKED_BRANCH = COUNCIL_LOCKED_BRANCH;
export const BRIDGE_DEFAULT_CLAUDE_MODEL = COUNCIL_DEFAULT_CLAUDE_MODEL;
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

export type BridgeAgentName =
  | "claude"
  | "antigravity"
  | "agy"
  | "claude-api"
  | "codex"
  | "astra";

export function agentSpec(name: string): string[] {
  if (name === "claude")
    return [
      "claude",
      "-p",
      "--model",
      BRIDGE_DEFAULT_CLAUDE_MODEL,
      "--tools",
      "Read,Glob,Grep",
      "--strict-mcp-config",
      "--mcp-config",
      '{"mcpServers":{}}',
      "--no-session-persistence",
      "--output-format",
      "text",
    ];
  if (name === "antigravity" || name === "agy") return ["agy", "-p"];
  if (name === "claude-api") return ["claude-api"];
  // ChatGPT/Codex is strictly optional and only runs when explicitly requested via COUNCIL_AGENT.
  if (name === "astra" || name === "codex")
    return ["codex", "exec", "--skip-git-repo-check", "--sandbox", "read-only", "--ephemeral", "-"];
  throw Error("Unknown agent");
}

function defaultHasCli(bin: string): boolean {
  const probe = spawnSync(bin, ["--version"], {
    stdio: "ignore",
    shell: false,
    timeout: 4000,
  });
  return probe.status === 0;
}

function readLocalEnvValue(name: string): string | undefined {
  const fromEnv = process.env[name]?.trim();
  if (fromEnv) return fromEnv;
  const envLocalPath = join(root, ".env.local");
  if (!existsSync(envLocalPath)) return undefined;
  for (const rawLine of readFileSync(envLocalPath, "utf8").split(/\r?\n/)) {
    const trimmed = rawLine.trim();
    if (!trimmed || trimmed.startsWith("#")) continue;
    const match = new RegExp(`^(?:export\\s+)?${name}\\s*=\\s*(.*)$`).exec(trimmed);
    if (!match) continue;
    const value = match[1]!
      .trim()
      .replace(/^["']|["']$/g, "")
      .trim();
    if (value) return value;
  }
  return undefined;
}

/**
 * Resolves the bridge executor without defaulting to expired ChatGPT/codex:
 * explicit `COUNCIL_AGENT` wins; otherwise Claude CLI -> Antigravity (`agy`) -> Anthropic API (`claude-opus-5-6`).
 */
export function resolveBridgeAgent(
  requested?: string,
  hasCli: (bin: string) => boolean = defaultHasCli,
  hasAnthropicKey = Boolean(readLocalEnvValue("ANTHROPIC_API_KEY")),
): BridgeAgentName {
  const clean = requested?.trim().toLowerCase();
  if (clean) {
    agentSpec(clean); // Validate allowlist
    return clean as BridgeAgentName;
  }
  if (hasCli("claude")) return "claude";
  if (hasCli("agy")) return "antigravity";
  if (hasAnthropicKey) return "claude-api";
  throw Error(
    "No Claude/Antigravity executor available. Install claude/agy CLI, configure ANTHROPIC_API_KEY, or explicitly set COUNCIL_AGENT=codex.",
  );
}

export function bridgeReportIdentity(agent: BridgeAgentName): {
  member: CouncilMemberId;
  model: string;
} {
  if (agent === "antigravity" || agent === "agy") {
    return { member: "antigravity", model: "agy-local" };
  }
  if (agent === "codex" || agent === "astra") {
    return { member: "chatgpt", model: "local-bridge-codex" };
  }
  return { member: "claude", model: BRIDGE_DEFAULT_CLAUDE_MODEL };
}

function sanitizeReportText(raw: string): string {
  return raw
    .replace(
      /\b(?:sk-[\w-]{8,}|AIza[\w-]{8,}|nvapi-[\w-]{8,}|sbp_[\w-]{8,}|sb_secret_[\w-]{8,}|sb_publishable_[\w-]{8,}|gh[pousr]_[\w-]{8,}|github_pat_[\w-]{8,}|cf[a-z]{2}_[\w-]{8,}|eyJ[\w-]{10,}\.[\w-]+\.[\w-]*)\b/g,
      "[redacted]",
    )
    .replace(/Bearer\s+[\w.-]{8,}/gi, "Bearer [redacted]")
    .trim();
}

export function formatBridgeReport(opts: {
  taskTitle: string;
  agent: BridgeAgentName;
  changedFiles: string[];
  logs: string;
  release?: { commit_sha: string; release_tag: string } | undefined;
  stage: string;
  errorLine?: string | undefined;
}): { summary: string; reportBody: string } {
  const identity = bridgeReportIdentity(opts.agent);
  const statusLabel = opts.release ? "SUCCEEDED" : "FAILED";
  const summary = opts.release
    ? `[${statusLabel}] ${opts.taskTitle} · ${identity.model} · ${opts.release.release_tag} (${opts.release.commit_sha.slice(0, 8)})`
    : `[${statusLabel}] ${opts.taskTitle} · Stopped during ${opts.stage}`;
  const filesBlock =
    opts.changedFiles.length > 0
      ? `Changed files (${opts.changedFiles.length}):\n` +
        opts.changedFiles
          .slice(0, 20)
          .map((f) => `- ${f}`)
          .join("\n")
      : "Changed files: none";
  const lines = [
    `**Bridge Task ${statusLabel}** · Branch: \`${LOCKED_BRANCH}\` · Runner: \`${opts.agent}\` (\`${identity.model}\`)`,
    `Task: ${sanitizeReportText(opts.taskTitle).slice(0, 140)}`,
    opts.release
      ? `Commit: \`${opts.release.commit_sha.slice(0, 12)}\` · Tag: \`${opts.release.release_tag}\``
      : `Error: ${sanitizeReportText(opts.errorLine || `Stopped during ${opts.stage}`).slice(0, 240)}`,
    filesBlock,
    "Checks / Logs:",
    "```",
    sanitizeReportText(opts.logs).slice(0, 1800) || "(no log lines)",
    "```",
  ];
  return {
    summary: sanitizeReportText(summary).slice(0, 240),
    reportBody: lines.join("\n\n"),
  };
}

function listScopedSrcFiles(sourceDir: string): string[] {
  const out: string[] = [];
  const walk = (rel: string, depth: number) => {
    if (depth > 4 || out.length >= 200) return;
    const abs = join(sourceDir, rel);
    if (!existsSync(abs)) return;
    for (const entry of readdirSync(abs, { withFileTypes: true })) {
      const next = rel ? `${rel}/${entry.name}` : entry.name;
      if (entry.isDirectory()) {
        walk(next, depth + 1);
      } else if (entry.isFile() && /\.(?:tsx?|css)$/.test(entry.name)) {
        out.push(next);
        if (out.length >= 200) return;
      }
    }
  };
  for (const sub of ["src/components", "src/routes", "src/hooks", "src/lib"]) {
    walk(sub, 1);
  }
  return out;
}

async function generatePatchViaClaudeApi(prompt: string, sourceDir: string): Promise<string> {
  const apiKey = readLocalEnvValue("ANTHROPIC_API_KEY");
  if (!apiKey) throw new StageFailure("claude-api missing ANTHROPIC_API_KEY");
  const listing = listScopedSrcFiles(sourceDir).join("\n") || "(file listing unavailable)";
  const res = await fetch("https://api.anthropic.com/v1/messages", {
    method: "POST",
    redirect: "error",
    signal: AbortSignal.timeout(120_000),
    headers: {
      "content-type": "application/json",
      "anthropic-version": COUNCIL_ANTHROPIC_VERSION,
      "x-api-key": apiKey,
    },
    body: JSON.stringify({
      model: BRIDGE_DEFAULT_CLAUDE_MODEL,
      max_tokens: 8192,
      system:
        "You are Claude Opus generating a minimal scoped unified Git diff for branch cloudflare-live. Output ONLY a raw `diff --git a/... b/...` patch without markdown fences. Never touch secrets, auth, migrations, server endpoints, council, mining, or vaults.",
      messages: [
        {
          role: "user",
          content: `${prompt}\n\nAvailable src files:\n${listing}`,
        },
      ],
    }),
  });
  if (!res.ok) throw new StageFailure(`claude-api HTTP ${res.status}`);
  const data = (await res.json()) as { content?: { type?: string; text?: string }[] };
  const text = (data.content ?? [])
    .filter((b) => b.type === "text" && typeof b.text === "string")
    .map((b) => b.text!)
    .join("")
    .trim();
  if (!text) throw new StageFailure("claude-api empty response");
  return text + "\n";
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

export function isAuditTask(task: Pick<Task, "title">): boolean {
  return task.title.trim().toUpperCase().startsWith(COUNCIL_AUDIT_TITLE_PREFIX);
}

function readEnvKeyNamesOnly(filePath: string): string[] {
  if (!existsSync(filePath)) return [];
  const names: string[] = [];
  for (const rawLine of readFileSync(filePath, "utf8").split(/\r?\n/)) {
    const match = /^\s*(?:export\s+)?([A-Za-z_][A-Za-z0-9_]*)\s*=/.exec(rawLine);
    if (match?.[1]) names.push(match[1]);
  }
  return [...new Set(names)];
}

/**
 * Generates a read-only, secret-redacted full repository & app audit report
 * for `[AUDIT]` tasks. NEVER reads or prints `.env*` values or raw keys.
 */
export function buildAuditReport(repoRoot: string): {
  summary: string;
  logs: string;
  reportBody: string;
} {
  const branch = git(repoRoot, "branch", "--show-current");
  const head = git(repoRoot, "rev-parse", "HEAD");
  const statusShort = git(repoRoot, "status", "--short") || "(clean)";
  const apiRoutes: string[] = [];
  const walkApi = (rel: string) => {
    const abs = join(repoRoot, rel);
    if (!existsSync(abs)) return;
    for (const entry of readdirSync(abs, { withFileTypes: true })) {
      const next = `${rel}/${entry.name}`;
      if (entry.isDirectory()) walkApi(next);
      else if (entry.isFile() && /\.tsx?$/.test(entry.name)) apiRoutes.push(next);
    }
  };
  walkApi("src/routes/api");
  const migrations = existsSync(join(repoRoot, "drizzle/migrations"))
    ? readdirSync(join(repoRoot, "drizzle/migrations"))
        .filter((f) => f.endsWith(".sql"))
        .sort()
    : [];
  const pkg = JSON.parse(readFileSync(join(repoRoot, "package.json"), "utf8")) as {
    scripts?: Record<string, string>;
  };
  const envExampleKeys = readEnvKeyNamesOnly(join(repoRoot, ".env.example"));
  const envLocalKeys = readEnvKeyNamesOnly(join(repoRoot, ".env.local"));
  const tsc = spawnSync("bun", ["x", "tsc", "--noEmit"], {
    cwd: repoRoot,
    encoding: "utf8",
    timeout: 60_000,
  });
  const sec = spawnSync("bun", ["scripts/security-scan.mjs"], {
    cwd: repoRoot,
    encoding: "utf8",
    timeout: 30_000,
  });
  const secLine =
    (sec.stdout || "")
      .trim()
      .split(/\r?\n/)
      .at(-1) ?? `exit ${sec.status ?? "err"}`;
  const logs = sanitizeReportText(
    [
      `AUDIT branch=${branch} head=${head.slice(0, 12)}`,
      `tsc --noEmit: exit ${tsc.status ?? "err"}`,
      `security-scan: ${secLine}`,
      `api_routes: ${apiRoutes.length}`,
      `migrations: ${migrations.length}`,
    ].join("\n"),
  );
  const reportBody = sanitizeReportText(
    [
      `**[AUDIT] Full App & Repo Scan** · Branch: \`${branch}\` · HEAD: \`${head.slice(0, 12)}\``,
      `**Git status:**\n\`\`\`\n${statusShort.slice(0, 400)}\n\`\`\``,
      `**Checks:** \`tsc --noEmit\` exit **${tsc.status ?? "err"}** · \`security-scan\`: ${secLine}`,
      `**API Routes (${apiRoutes.length}):**\n${apiRoutes.slice(0, 35).map((r) => `- \`${r}\``).join("\n")}`,
      `**Migrations (${migrations.length}, latest 10):**\n${migrations.slice(-10).map((m) => `- \`${m}\``).join("\n")}`,
      `**Config Key Names Only (ZERO values):**\n- \`.env.example\`: ${envExampleKeys.join(", ") || "none"}\n- \`.env.local\`: ${envLocalKeys.join(", ") || "none"}`,
      `**Package scripts:** ${Object.keys(pkg.scripts ?? {}).join(", ")}`,
    ].join("\n\n"),
  );
  return {
    summary: `[AUDIT] Completed on ${branch} @ ${head.slice(0, 8)} (tsc=${tsc.status}, routes=${apiRoutes.length}, migrations=${migrations.length})`,
    logs,
    reportBody,
  };
}

let warnedMissingHeartbeat = false;
async function sendBridgeHeartbeat(db: Client, owner: string, agent: string) {
  try {
    const commitSha = git(root, "rev-parse", "HEAD");
    const { error } = await db.from("council_bridge_status").upsert({
      user_id: owner,
      last_seen_at: new Date().toISOString(),
      agent,
      branch: LOCKED_BRANCH,
      commit_sha: /^[a-f0-9]{40}$/.test(commitSha) ? commitSha : null,
      updated_at: new Date().toISOString(),
    });
    if (error && !warnedMissingHeartbeat) {
      warnedMissingHeartbeat = true;
      console.warn("Bridge heartbeat skipped (apply 0085_council_bridge_heartbeat.sql if missing).");
    }
  } catch {
    if (!warnedMissingHeartbeat) {
      warnedMissingHeartbeat = true;
      console.warn("Bridge heartbeat unavailable.");
    }
  }
}

async function runAuditTask(db: Client, owner: string, task: Task) {
  const slug = task.id.slice(0, 8);
  const sha = git(root, "rev-parse", "HEAD");
  const tag =
    "v-" +
    new Date().toISOString().replace(/[-:]/g, "").slice(0, 13).replace("T", "-") +
    "-council-" +
    slug;
  const audit = buildAuditReport(root);
  const { data } = await db
    .from("council_tasks")
    .update({
      status: "succeeded",
      commit_sha: sha,
      release_tag: tag,
      logs: audit.logs,
      result_summary: audit.summary,
    })
    .eq("id", task.id)
    .eq("user_id", owner)
    .eq("status", "running")
    .eq("started_at", task.started_at!)
    .select("id")
    .maybeSingle()
    .throwOnError();
  if (!data) throw Error("Stale audit task");
  const body = encodeCouncilMessage(
    {
      member: "claude",
      mode: "debate",
      model: "local-bridge-audit",
      status: "ok",
    },
    audit.reportBody,
  );
  await db
    .from("chat_messages")
    .insert({ user_id: owner, mind_id: COUNCIL_THREAD_ID, role: "agent", lang: "en", body })
    .throwOnError();
}

async function runTask(db: Client, owner: string, task: Task) {
  if (isAuditTask(task)) {
    await runAuditTask(db, owner, task);
    return;
  }
  const log: string[] = [];
  let changedFiles: string[] = [];
  let selectedAgent: BridgeAgentName = "claude";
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
    for (const file of [".env.production", ".env.example", ".env.local"])
      rmSync(join(source, file), { force: true });
    stage = "Generate source patch";
    selectedAgent = resolveBridgeAgent(process.env["COUNCIL_AGENT"]);
    const prompt = [
      "Read this exported snapshot only. No commands that change files, no Git, network or deployment.",
      "Return only a complete unified Git diff (diff --git a/path b/path) without fences.",
      "Only TypeScript, TSX or CSS in src/components, src/routes, src/hooks or src/lib.",
      "Do not touch authentication, server endpoints, Council, mining, vaults or credentials.",
      "Approved cloudflare-live task:",
      task.task_prompt,
    ].join("\n");
    const patch =
      selectedAgent === "claude-api"
        ? await generatePatchViaClaudeApi(prompt, source)
        : (() => {
            const [agent, ...args] = agentSpec(selectedAgent);
            return command(source, agent!, args, prompt).trimEnd() + "\n";
          })();
    stage = "Validate patch and scan staged changes";
    validatePatch(patch);
    command(repo, "git", ["apply", "--index", "--whitespace=error", "-"], patch);
    const files = git(repo, "diff", "--cached", "--name-only", "-z").split("\0").filter(Boolean);
    changedFiles = files;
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
  const { summary, reportBody } = formatBridgeReport({
    taskTitle: task.title,
    agent: selectedAgent,
    changedFiles,
    logs,
    release,
    stage,
    errorLine: !release ? log.at(-1) : undefined,
  });
  const identity = bridgeReportIdentity(selectedAgent);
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
  // Automatically post the structured execution report back into council:hub so Claude Opus 5.6
  // reads the result on the next turn without manual copy-paste.
  const body = encodeCouncilMessage(
    {
      member: identity.member,
      mode: "debate",
      model: identity.model,
      status: release ? "ok" : "error",
      ...(!release ? { error: summary } : {}),
    },
    reportBody,
  );
  await db
    .from("chat_messages")
    .insert({ user_id: owner, mind_id: COUNCIL_THREAD_ID, role: "agent", lang: "en", body })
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
  let heartbeatAgent = "claude";
  try {
    heartbeatAgent = resolveBridgeAgent(process.env["COUNCIL_AGENT"]);
  } catch {
    heartbeatAgent = "claude";
  }
  let lastBeat = 0;
  do {
    if (Date.now() - lastBeat >= 30_000) {
      await sendBridgeHeartbeat(db, user.id, heartbeatAgent);
      lastBeat = Date.now();
    }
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
