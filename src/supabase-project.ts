/** cloudflare-live serves one project. Never send credentials to a stale host. */
export const projectRef = "mkkrcfiyckjgxqfuexqu";
export const projectUrl = `https://${projectRef}.supabase.co`;

export function targetUrl(configured?: string) {
  if (configured && configured.replace(/\/$/, "") !== projectUrl)
    throw new Error("Unexpected Supabase project for cloudflare-live");
  return projectUrl;
}
