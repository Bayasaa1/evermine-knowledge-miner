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
  const host = url.hostname
    .toLowerCase()
    .replace(/\.+$/, "")
    .replace(/^\[|\]$/g, "");
  if (
    !host ||
    host === "localhost" ||
    host.endsWith(".localhost") ||
    host.endsWith(".local") ||
    host.endsWith(".internal")
  )
    return false;
  if (!host.includes(".") && !host.includes(":")) return false;
  // IPv6 literals: block loopback, link-local, unique-local and mapped.
  if (host.includes(":")) {
    // URL already validated the literal and converted dotted IPv4 tails to hex.
    const [left, right] = host.split("::");
    const words = (part: string) => (part ? part.split(":").map((x) => parseInt(x, 16)) : []);
    const head = words(left ?? "");
    const tail = words(right ?? "");
    const ip = [...head, ...Array(8 - head.length - tail.length).fill(0), ...tail];
    const [a, b, c, d, e, f] = ip;
    if ((a & 0xffc0) === 0xfe80 || (a & 0xfe00) === 0xfc00 || a >= 0xff00) return false;
    if ((a === 0x2001 && b === 0xdb8) || (a & 0xfff0) === 0x3ff0) return false;
    if (a === 0x100 && !(b | c | d)) return false;
    if (a === 0x64 && b === 0xff9b && (!(c | d | e | f) || c === 1)) return false;
    // Reject deprecated compatible and mapped addresses, including :: and ::1.
    return !!(a | b | c | d | e) || (f !== 0 && f !== 0xffff);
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
  "api.openai.com",
  "api.anthropic.com",
  "generativelanguage.googleapis.com",
  "api.groq.com",
  "openrouter.ai",
  "api.together.xyz",
  "api.mistral.ai",
  "api.deepseek.com",
  "api.x.ai",
  "api.fireworks.ai",
  "api.perplexity.ai",
  "api.cohere.ai",
  "api.cohere.com",
  "api.cerebras.ai",
  "api.sambanova.ai",
  "api-inference.huggingface.co",
  "router.huggingface.co",
  "api.novita.ai",
  "api.deepinfra.com",
  "integrate.api.nvidia.com",
  "openai.azure.com",
  "api.moonshot.ai",
  "dashscope.aliyuncs.com",
  "dashscope-intl.aliyuncs.com",
  "open.bigmodel.cn",
  "api.hyperbolic.xyz",
];

/**
 * Custom AI addresses must be public HTTPS AND belong to a recognised AI
 * provider, so a saved key can never send prompts to an arbitrary website.
 */
export function isAllowedAiEndpoint(raw: string | null | undefined): boolean {
  if (!raw) return true;
  if (!isSafeEndpoint(raw)) return false;
  const host = new URL(raw).hostname.toLowerCase().replace(/\.+$/, "");
  return KNOWN_AI_HOSTS.some((h) => host === h || host.endsWith(`.${h}`));
}

/**
 * The only sites the server may read a web page from on a user's behalf.
 * Chosen here, never by the caller, so chat links and web tasks cannot turn
 * the app into a fetcher for arbitrary third-party sites.
 */
export const WEB_PAGE_HOSTS = [
  "wikipedia.org",
  "wikimedia.org",
  "britannica.com",
  "arxiv.org",
  "github.com",
  "gitlab.com",
  "stackoverflow.com",
  "stackexchange.com",
  "developer.mozilla.org",
  "w3.org",
  "typescriptlang.org",
  "nodejs.org",
  "react.dev",
  "tanstack.com",
  "npmjs.com",
  "pypi.org",
  "docs.python.org",
  "docs.rs",
  "go.dev",
  "developer.android.com",
  "developer.apple.com",
  "learn.microsoft.com",
  "cloud.google.com",
  "ai.google.dev",
  "supabase.com",
];

/** Public HTTPS AND on the server-chosen list above (exact host or a subdomain). */
export function isAllowedWebPage(raw: string | null | undefined): boolean {
  if (!raw || !isSafeEndpoint(raw)) return false;
  const host = new URL(raw).hostname.toLowerCase().replace(/\.+$/, "");
  return WEB_PAGE_HOSTS.some((h) => host === h || host.endsWith(`.${h}`));
}

export function isSafeCustomAiEndpoint(raw: string | null | undefined): boolean {
  return Boolean(raw && isSafeEndpoint(raw));
}
