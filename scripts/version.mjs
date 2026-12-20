import { execFileSync } from "node:child_process";
import { appendFileSync, readFileSync } from "node:fs";
import { randomUUID } from "node:crypto";

const git = (...args) =>
  execFileSync("git", args, {
    encoding: "utf8",
    maxBuffer: 64 * 1024 * 1024,
    stdio: ["ignore", "pipe", "ignore"],
  }).trimEnd();
const file = "docs/VERSION_LOG.md";
const branch = "cloudflare-live";
const [action, ref, link, ...summary] = process.argv.slice(2);
const format = /^v-\d{8}-\d{4}-[a-z0-9]+(?:-[a-z0-9]+)*$/;
function need(ok, message) {
  if (!ok) throw Error(message);
}
function run() {
  const history = action === "rollback" ? "" : readFileSync(file, "utf8");
  if (action === "list") {
    console.log(history);
    console.log(
      git(
        "tag",
        "--merged",
        "HEAD",
        "--list",
        "v-*",
        "--sort=-creatordate",
        "--format=%(refname:short) %(objecttype) %(*objectname:short)",
      ),
    );
    return;
  }
  need(git("branch", "--show-current") === branch, "Switch to cloudflare-live first.");
  need(format.test(ref) || /^[a-f0-9]{7,40}$/.test(ref), "Supply a release tag or commit SHA.");
  const source = format.test(ref) ? "refs/tags/" + ref : ref;
  const hash = git("rev-parse", "--verify", source + "^{commit}");
  git("merge-base", "--is-ancestor", hash, "HEAD");
  if (action === "log") {
    need(
      format.test(ref) && git("cat-file", "-t", source) === "tag",
      "Annotated release tag required.",
    );
    need(
      /^https:\/\/(?:[a-z0-9-]+\.)?evermind\.pages\.dev\/?$/.test(link),
      "Use an evermind Pages deployment URL.",
    );
    need(!history.includes("## " + ref + "\n"), "Already logged.");
    need(
      summary.length &&
        summary.every(
          (line) =>
            line.trim() &&
            !/[\r\n]|(?:sbp_|sb_secret_|sb_publishable_|cfut_|Bearer |[A-Za-z0-9_-]{40,})/i.test(
              line,
            ),
        ),
      "Provide short public summary bullets.",
    );
    appendFileSync(
      file,
      [
        "",
        "## " + ref,
        "",
        "- UTC " + new Date().toISOString(),
        "- Commit " + hash,
        "- Deployment " + link,
        ...summary.map((s) => "- " + s),
        "",
      ].join("\n"),
    );
    return;
  }
  need(action === "rollback" && !link, "Expected one restore target.");
  need(
    !git("status", "--porcelain", "--untracked-files=all"),
    "Commit or move local changes first.",
  );
  need(
    git("rev-parse", hash + "^{tree}") !== git("rev-parse", "HEAD^{tree}"),
    "Already at that snapshot.",
  );
  // A restore must never overwrite ignored local files or bring back other project credentials.
  const ignored = new Set(git("ls-files", "-oz", "--ignored", "--exclude-standard").split("\0"));
  const paths = git("diff", "--no-renames", "--name-only", "-z", "HEAD", hash)
    .split("\0")
    .filter(Boolean);
  need(
    !paths.some((p) => ignored.has(p) || /(^|\/)\.env($|\.)/.test(p)),
    "Resolve ignored files or environment changes manually.",
  );
  const sha = git("rev-parse", "HEAD");
  const stamp = new Date().toISOString().replace(/[-:T]/g, "");
  const tag =
    "v-" +
    stamp.slice(0, 8) +
    "-" +
    stamp.slice(8, 12) +
    "-restore-" +
    hash.slice(0, 8) +
    "-" +
    randomUUID().slice(0, 6);
  git("restore", "--source=" + hash, "--staged", "--worktree", "--", ":/");
  need(
    git("write-tree") === git("rev-parse", hash + "^{tree}"),
    "Tree mismatch. Review the staged changes.",
  );
  git("commit", "-m", "Restore " + hash + " on cloudflare-live");
  git("tag", "-a", tag, "-m", "Restore " + hash);
  console.log("Local restore committed and tagged", tag, ". Forward target", sha);
}
try {
  run();
} catch (e) {
  console.error(
    e.status == null && !e.code
      ? e.message
      : "Git operation failed. Check ancestry, worktree and tags.",
  );
  process.exitCode = 1;
}
