// One-time Pages Git integration setup. No DNS, secrets, or Git refs are changed.
import { pathToFileURL } from "node:url";
const branch = "cloudflare-live";
const build_config = {
  build_command: "NITRO_PRESET=cloudflare-pages bun run build",
  destination_dir: "dist",
  root_dir: "",
};
export async function cutover(env, send = fetch) {
  const { CLOUDFLARE_ACCOUNT_ID: id, CLOUDFLARE_API_TOKEN: token } = env;
  if (!/^[a-f0-9]{32}$/.test(id ?? "") || !token)
    throw Error(
      "Set CLOUDFLARE_ACCOUNT_ID and a Cloudflare Pages Edit token in CLOUDFLARE_API_TOKEN",
    );
  const endpoint = `https://api.cloudflare.com/client/v4/accounts/${id}/pages/projects/evermind`;
  async function api(path = "", method = "GET", body) {
    const response = await send(endpoint + path, {
      method,
      headers: {
        Authorization: "Bearer " + token,
        ...(typeof body === "string" ? { "Content-Type": "application/json" } : {}),
      },
      body,
      redirect: "error",
      signal: AbortSignal.timeout(30000),
    });
    const data = await response.json();
    if (!response.ok || !data.success)
      throw Error(
        `Pages ${method} HTTP ${response.status}, code ${data.errors?.[0]?.code ?? "unknown"}`,
      );
    return data.result;
  }
  function check(p) {
    const c = p.source?.config;
    if (
      p.name !== "evermind" ||
      p.subdomain !== "evermind.pages.dev" ||
      !Array.isArray(p.domains) ||
      p.domains.some((d) => /(^|\.)ever-mind\.dev\.?$/i.test(d)) ||
      p.source.type !== "github" ||
      c?.owner?.toLowerCase() !== "bayasaa1" ||
      c.repo_name !== "evermine-knowledge-miner"
    )
      throw Error("Unexpected Pages project, domain or Git source. Stopping.");
  }
  const p = await api();
  check(p);
  const cfg = {
    owner: p.source.config.owner,
    repo_name: p.source.config.repo_name,
    production_branch: branch,
    deployments_enabled: true,
    production_deployments_enabled: true,
    preview_deployment_setting: "none",
  };
  const ready = (x) =>
    x.production_branch === branch &&
    Object.entries(cfg).every(([k, v]) => x.source.config[k] === v) &&
    Object.entries(build_config).every(([k, v]) => (x.build_config[k] ?? "") === v);
  if (!ready(p)) {
    await api(
      "",
      "PATCH",
      JSON.stringify({
        production_branch: branch,
        source: { type: "github", config: cfg },
        build_config,
      }),
    );
    const updated = await api();
    check(updated);
    if (!ready(updated))
      throw Error("Pages did not confirm branch isolation. Check project settings.");
  }
  if (!ready(p) || p.canonical_deployment?.deployment_trigger?.metadata?.branch !== branch) {
    const body = new FormData();
    body.set("branch", branch);
    const result = await api("/deployments", "POST", body);
    console.log("Production deployment requested", result.id);
  }
  console.log("Verified Pages production branch", branch);
}
if (process.argv[1] && pathToFileURL(process.argv[1]).href === import.meta.url)
  cutover(process.env).catch((e) => {
    console.error(e.message);
    process.exitCode = 1;
  });
