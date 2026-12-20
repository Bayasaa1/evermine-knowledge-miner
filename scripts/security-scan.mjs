import ts from "typescript";
import { execFileSync } from "node:child_process";
import { readFileSync, lstatSync, existsSync } from "node:fs";
import { resolve } from "node:path";
import { fileURLToPath } from "node:url";

export function secret(text) {
  if (/\b(?:sbp_|sb_secret_|cfut_|cfat_|cfpt_|ghp_|github_pat_)[a-zA-Z0-9_-]{16,}/.test(text))
    return true;
  if (/\bsk-[\w-]{20,}/.test(text)) return true;
  if (
    /(?:cloudflare_api_token|cf_api_token|cloudflare_api_key|supabase_service_role_key)["']?\s*[:=]\s*["']?[\w-]{30,}/i.test(
      text,
    )
  )
    return true;
  for (const m of text.matchAll(/\beyJ[\w-]+\.([\w-]+)\.[\w-]+/g)) {
    try {
      if (JSON.parse(Buffer.from(m[1], "base64url").toString()).role !== "anon") return true;
    } catch {
      if (m[0].length > 40) return true;
    }
  }
  return false;
}
const open = new Set([
  "GET /api/public/health",
  "HEAD /api/public/health",
  "GET /api/public/ping",
  "HEAD /api/public/ping",
  "OPTIONS /api/public/v1/mind/$token/package.json",
]);
const limited = new Set([
  "GET /api/mind-level",
  "GET /api/mind-face",
  "GET /api/public/v1/mind/$token/package.json",
]);
const property = (obj, name) => obj?.properties?.find((p) => p.name?.text === name)?.initializer;
export function auditRoute(path, text) {
  const tree = ts.createSourceFile(path, text, ts.ScriptTarget.Latest, true);
  const imported = new Map();
  for (const item of tree.statements) {
    if (ts.isImportDeclaration(item))
      for (const element of item.importClause?.namedBindings?.elements ?? []) {
        if (!element.propertyName) imported.set(element.name.text, item.moduleSpecifier.text);
      }
  }
  const route = tree.statements
    .filter(ts.isVariableStatement)
    .flatMap((s) => [...s.declarationList.declarations])
    .find((d) => d.name.getText(tree) === "Route")?.initializer;
  const url = route?.expression?.arguments?.[0]?.text;
  const handlers = property(property(route?.arguments?.[0], "server"), "handlers");
  if (!url?.startsWith("/api/") || !handlers?.properties?.length || tree.parseDiagnostics.length)
    return ["unrecognized route"];
  const issues = [];
  for (const prop of handlers.properties) {
    const id = prop.name?.text + " " + url;
    if (open.has(id)) continue;
    let fn = prop.initializer ?? prop;
    if (url === "/api/assistant-chat" && fn.expression?.text === "handler") {
      const factory = tree.statements.find(
        (s) => ts.isFunctionDeclaration(s) && s.name?.text === "handler",
      );
      fn = factory?.body?.statements[0]?.expression;
    }
    const [first, second] = fn?.body?.statements ?? [];
    const decl = first?.declarationList?.declarations?.[0],
      init = decl?.initializer;
    const call = init && ts.isAwaitExpression(init) ? init.expression : init;
    const name = call?.expression?.text;
    const cron = url.startsWith("/api/public/cron/");
    const rate = limited.has(id);
    const permitted = cron
      ? ["authenticateCronRequest"]
      : rate
        ? ["ipRateLimit"]
        : ["guardApi", "requireApiUser"];
    const source = cron ? "@/integrations/supabase/cron-auth" : "@/lib/api-guard.server";
    const variable = decl?.name?.text;
    const condition = second?.expression?.getText(tree).replace(/\s+/g, " ");
    const returned = second?.thenStatement;
    if (
      !permitted.includes(name) ||
      imported.get(name) !== source ||
      !variable ||
      (!rate && !ts.isAwaitExpression(init)) ||
      call.arguments?.[0]?.getText(tree) !== "request" ||
      first.declarationList.declarations.length !== 1 ||
      !ts.isIfStatement(second ?? {}) ||
      condition !== (cron || rate ? variable : variable + " instanceof Response") ||
      !ts.isReturnStatement(returned ?? {}) ||
      returned.expression?.getText(tree) !== variable
    )
      issues.push(prop.name?.text ?? "unknown method");
  }
  return issues;
}
export function missingRls(sql) {
  const clean = sql
    .replace(/--[^\n]*|\/\*[\s\S]*?\*\//g, " ")
    .replaceAll('"', "")
    .toLowerCase()
    .replace(/\bpublic\s*\.\s*/g, "");
  const enabled = new Set(
    [
      ...clean.matchAll(
        /\balter\s+table\s+(?:if\s+exists\s+)?(?:only\s+)?([\w.]+)\s+enable\s+row\s+level\s+security/g,
      ),
    ].map((m) => m[1]),
  );
  return [
    ...clean.matchAll(/\bcreate\s+(?:unlogged\s+)?table\s+(?:if\s+not\s+exists\s+)?([\w.]+)/g),
  ].filter((m) => !enabled.has(m[1])).length;
}
function scan() {
  const git = (...args) =>
    execFileSync("git", args, { maxBuffer: 64 * 1024 * 1024, stdio: ["ignore", "pipe", "ignore"] });
  const paths = git("ls-files", "-z", "--cached", "--others", "--exclude-standard")
    .toString()
    .split("\0")
    .filter(Boolean);
  let critical = 0,
    warnings = 0,
    routes = 0;
  const sql = [];
  const unstaged = new Set(git("diff", "--name-only", "-z").toString().split("\0"));
  for (const file of paths) {
    const data =
      existsSync(file) && lstatSync(file).isFile() ? readFileSync(file) : git("show", ":" + file);
    const text = data.toString();
    const report = (reason) => {
      critical++;
      console.error("CRITICAL", secret(file) ? "[redacted]" : file, reason);
    };
    if (secret(text) || (unstaged.has(file) && secret(git("show", ":" + file).toString())))
      report("possible embedded credential");
    if (/^src\/routes\/api[/.].*\.[jt]sx?$/.test(file) && !file.includes(".test.")) {
      routes++;
      for (const issue of auditRoute(file, text))
        report("check authorization: " + (secret(issue) ? "[redacted]" : issue));
    }
    if (/^supabase\/migrations\/.*\.sql$/i.test(file)) sql.push(text);
  }
  // Check the full migration sequence, including additions that are not staged yet.
  warnings = missingRls(sql.join("\n"));
  if (warnings)
    console.warn("WARNING: Supabase CREATE TABLE statements without RLS enablement:", warnings);
  if (!routes) throw Error();
  console.log(
    paths.length,
    "files,",
    routes,
    "API routes,",
    critical,
    "critical,",
    warnings,
    "warnings",
  );
  if (critical) process.exitCode = 1;
}
if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  try {
    scan();
  } catch {
    console.error("Scan incomplete. Check Git index, file availability and route syntax.");
    process.exitCode = 1;
  }
}
