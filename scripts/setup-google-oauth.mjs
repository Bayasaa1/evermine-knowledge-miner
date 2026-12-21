import { execFileSync } from "node:child_process";

const endpoint = "https://api.supabase.com/v1/projects/mkkrcfiyckjgxqfuexqu/config/auth";
const pages = "https://evermind.pages.dev/**";
const required = ["SUPABASE_ACCESS_TOKEN", "GOOGLE_CLIENT_ID", "GOOGLE_CLIENT_SECRET"];

export async function enableGoogle(env, request = fetch) {
  const missing = required.filter((name) => !env[name]?.trim());
  if (missing.length) throw new Error("Missing environment variables: " + missing.join(", "));

  async function config(method, body) {
    let response;
    try {
      response = await request(endpoint, {
        method,
        redirect: "error",
        signal: AbortSignal.timeout(20000),
        headers: {
          Authorization: "Bearer " + env.SUPABASE_ACCESS_TOKEN.trim(),
          "Content-Type": "application/json",
        },
        ...(body ? { body: JSON.stringify(body) } : {}),
      });
    } catch {
      throw new Error("Supabase " + method + " request failed");
    }
    if (!response.ok) throw new Error("Supabase " + method + " HTTP " + response.status);
    return response;
  }

  const current = await config("GET");
  const auth = await current.json().catch(() => null);
  if (!auth || !(typeof auth.uri_allow_list === "string" || auth.uri_allow_list === null))
    throw new Error("Cannot safely read the existing redirect allowlist");
  const allowed = (auth.uri_allow_list ?? "")
    .split(",")
    .map((url) => url.trim())
    .filter(Boolean);
  const update = {
    external_google_enabled: true,
    external_google_client_id: env.GOOGLE_CLIENT_ID.trim(),
    external_google_secret: env.GOOGLE_CLIENT_SECRET.trim(),
  };
  if (!allowed.includes(pages)) update.uri_allow_list = [...allowed, pages].join(",");
  await config("PATCH", update);
}

if (import.meta.main) {
  try {
    const branch = execFileSync("git", ["branch", "--show-current"], {
      encoding: "utf8",
      stdio: ["ignore", "pipe", "ignore"],
    }).trim();
    if (branch !== "cloudflare-live") throw new Error("Requires cloudflare-live");
    await enableGoogle(process.env);
    console.log("Supabase accepted the Google OAuth configuration for evermind.pages.dev.");
  } catch (error) {
    console.error(error.message);
    process.exitCode = 1;
  }
}
