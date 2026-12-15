/**
 * Custom AI provider addresses must be public HTTPS hosts, so a saved key can
 * never make the server call into private or internal networks.
 */
export function isSafeEndpoint(raw: string | null | undefined): boolean {
  if (!raw) return true;
  let url: URL;
  try {
    url = new URL(raw);
  } catch {
    return false;
  }
  if (url.protocol !== "https:") return false;
  if (url.username || url.password) return false;
  const host = url.hostname.toLowerCase().replace(/^\[|\]$/g, "");
  if (!host || host === "localhost" || host.endsWith(".localhost") || host.endsWith(".local") || host.endsWith(".internal")) return false;
  if (!host.includes(".") && !host.includes(":")) return false;
  // IPv6 literals: block loopback, link-local, unique-local and mapped.
  if (host.includes(":")) {
    if (host === "::" || host === "::1" || /^(fe8|fe9|fea|feb|fc|fd)/.test(host) || host.startsWith("::ffff:")) return false;
    return true;
  }
  const m = host.match(/^(\d{1,3})\.(\d{1,3})\.(\d{1,3})\.(\d{1,3})$/);
  if (m) {
    const [a, b] = [Number(m[1]), Number(m[2])];
    if (a === 0 || a === 10 || a === 127 || a >= 224) return false;
    if (a === 169 && b === 254) return false;
    if (a === 172 && b >= 16 && b <= 31) return false;
    if (a === 192 && b === 168) return false;
    if (a === 100 && b >= 64 && b <= 127) return false;
  }
  return true;
}

/** Hosts of recognised AI providers a custom key address may point at. */
export const KNOWN_AI_HOSTS = [
  "api.openai.com", "api.anthropic.com", "generativelanguage.googleapis.com", "api.groq.com",
  "openrouter.ai", "api.together.xyz", "api.mistral.ai", "api.deepseek.com", "api.x.ai",
  "api.fireworks.ai", "api.perplexity.ai", "api.cohere.ai", "api.cohere.com", "api.cerebras.ai",
  "api.sambanova.ai", "api-inference.huggingface.co", "router.huggingface.co", "api.novita.ai",
  "api.deepinfra.com", "integrate.api.nvidia.com", "openai.azure.com", "api.moonshot.ai",
  "dashscope.aliyuncs.com", "dashscope-intl.aliyuncs.com", "open.bigmodel.cn", "api.hyperbolic.xyz",
];

/**
 * Custom AI addresses must be public HTTPS AND belong to a recognised AI
 * provider, so a saved key can never send prompts to an arbitrary website.
 */
export function isAllowedAiEndpoint(raw: string | null | undefined): boolean {
  if (!raw) return true;
  if (!isSafeEndpoint(raw)) return false;
  const host = new URL(raw).hostname.toLowerCase();
  return KNOWN_AI_HOSTS.some((h) => host === h || host.endsWith(`.${h}`));
}

/**
 * The only sites the server may read a web page from on a user's behalf.
 * Chosen here, never by the caller, so chat links and web tasks cannot turn
 * the app into a fetcher for arbitrary third-party sites.
 */
export const WEB_PAGE_HOSTS = [
  "wikipedia.org", "wikimedia.org", "britannica.com", "arxiv.org",
  "github.com", "gitlab.com", "stackoverflow.com", "stackexchange.com",
  "developer.mozilla.org", "w3.org", "typescriptlang.org", "nodejs.org", "react.dev",
  "tanstack.com", "npmjs.com", "pypi.org", "docs.python.org", "docs.rs", "go.dev",
  "developer.android.com", "developer.apple.com", "learn.microsoft.com",
  "cloud.google.com", "ai.google.dev", "supabase.com",
];

/** Public HTTPS AND on the server-chosen list above (exact host or a subdomain). */
export function isAllowedWebPage(raw: string | null | undefined): boolean {
  if (!raw || !isSafeEndpoint(raw)) return false;
  const host = new URL(raw).hostname.toLowerCase();
  return WEB_PAGE_HOSTS.some((h) => host === h || host.endsWith(`.${h}`));
}
