import test from "node:test";
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { mkdtempSync, mkdirSync, writeFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";

test("restore preserves history, rejects dirty changes and supports forward recovery", (t) => {
  const cwd = mkdtempSync(join(tmpdir(), "evermind-release-"));
  t.after(() => rmSync(cwd, { recursive: true, force: true }));
  const call = (name, ...args) =>
    execFileSync(name, args, { cwd, encoding: "utf8", stdio: "pipe" }).trim();
  const git = (...a) => call("git", ...a);
  const run = (...a) =>
    call(process.execPath, fileURLToPath(new URL("version.mjs", import.meta.url)), ...a);
  git("init", "-b", "cloudflare-live");
  git("config", "user.name", "Release test");
  git("config", "user.email", "fixture@example.invalid");
  mkdirSync(join(cwd, "docs"));
  writeFileSync(join(cwd, "docs/VERSION_LOG.md"), "# Versions\n");
  git("add", ".");
  git("commit", "-m", "first");
  const tag = "v-20260101-0000-test";
  git("tag", "-a", tag, "-m", "first");
  const args = ["log", tag, "https://evermind.pages.dev", "Test release"];
  run(...args);
  assert.match(run("list"), /Test release/);
  assert.throws(() => run(...args));
  writeFileSync(join(cwd, "file"), "second");
  assert.throws(() => run("rollback", tag));
  git("add", ".");
  git("commit", "-m", "second");
  const forward = git("rev-parse", "HEAD");
  assert.throws(() => run("rollback", "--help"));
  run("rollback", tag);
  assert.equal(git("rev-parse", "HEAD^{tree}"), git("rev-parse", tag + "^{tree}"));
  run("rollback", forward);
  assert.equal(git("rev-parse", "HEAD^{tree}"), git("rev-parse", forward + "^{tree}"));
  assert.equal(git("rev-list", "--count", "HEAD"), "4");
  assert.equal(git("status", "--porcelain"), "");
});
