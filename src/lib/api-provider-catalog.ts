/** Public provider capabilities and billing modes, not secrets or guaranteed allowances.
 * Capability means provider support; direct YouTube mining remains Gemini-only. */
export type CostKind = "free-tier" | "free-model" | "paid";
export type Capability = "text" | "image" | "video" | "audio" | "voice";
type Provider = {
  id: string;
  name: string;
  initials: string;
  color: string;
  keyUrl: string;
  base: string;
  catalogPath: string;
  auth: "bearer" | "gemini" | "anthropic" | "voice";
  billing: "account" | "model" | "paid" | "custom";
  capabilities: readonly Capability[];
  directVideo?: boolean;
  defaultModel?: string;
  retired?: boolean;
};
export const API_PROVIDERS = [
  {
    id: "gemini",
    name: "Google Gemini",
    initials: "G",
    color: "#4285f4",
    keyUrl: "https://aistudio.google.com/apikey",
    base: "https://generativelanguage.googleapis.com/v1beta",
    catalogPath: "/models",
    auth: "gemini",
    billing: "account",
    capabilities: ["text", "image", "audio", "video"],
    directVideo: true,
    defaultModel: "gemini-3.1-flash-lite",
  },
  {
    id: "nvidia",
    name: "NVIDIA NIM",
    initials: "NV",
    color: "#76b900",
    keyUrl: "https://build.nvidia.com/",
    base: "https://integrate.api.nvidia.com/v1",
    catalogPath: "/models",
    auth: "bearer",
    billing: "account",
    capabilities: ["text", "image", "video"],
    defaultModel: "nvidia/nemotron-3.5-lightning-30b-a3b",
  },
  {
    id: "openrouter",
    name: "OpenRouter",
    initials: "OR",
    color: "#8b5cf6",
    keyUrl: "https://openrouter.ai/keys",
    base: "https://openrouter.ai/api/v1",
    catalogPath: "/models",
    auth: "bearer",
    billing: "model",
    capabilities: ["text", "image", "audio", "video"],
    defaultModel: "openrouter/free",
  },
  {
    id: "groq",
    name: "Groq",
    initials: "GQ",
    color: "#f55036",
    keyUrl: "https://console.groq.com/keys",
    base: "https://api.groq.com/openai/v1",
    catalogPath: "/models",
    auth: "bearer",
    billing: "account",
    capabilities: ["text", "audio", "image"],
    defaultModel: "openai/gpt-oss-120b",
  },
  {
    id: "cerebras",
    name: "Cerebras",
    initials: "CE",
    color: "#f97316",
    keyUrl: "https://cloud.cerebras.ai",
    base: "https://api.cerebras.ai/v1",
    catalogPath: "/models",
    auth: "bearer",
    billing: "account",
    capabilities: ["text"],
    defaultModel: "gpt-oss-120b",
  },
  {
    id: "mistral",
    name: "Mistral AI",
    initials: "M",
    color: "#f59e0b",
    keyUrl: "https://console.mistral.ai/api-keys",
    base: "https://api.mistral.ai/v1",
    catalogPath: "/models",
    auth: "bearer",
    billing: "account",
    capabilities: ["text", "image", "audio"],
    defaultModel: "mistral-small-latest",
  },
  {
    id: "github",
    name: "GitHub Models",
    retired: true,
    initials: "GH",
    color: "#64748b",
    keyUrl: "https://github.com/settings/tokens",
    base: "https://models.github.ai/inference",
    catalogPath: "/models",
    auth: "bearer",
    billing: "account",
    capabilities: ["text", "image"],
    defaultModel: "openai/gpt-4o-mini",
  },
  {
    id: "together",
    name: "Together AI",
    initials: "T",
    color: "#14b8a6",
    keyUrl: "https://api.together.ai/settings/api-keys",
    base: "https://api.together.xyz/v1",
    catalogPath: "/models",
    auth: "bearer",
    billing: "model",
    capabilities: ["text", "image"],
    defaultModel: "",
  },
  {
    id: "openai",
    name: "OpenAI",
    initials: "OA",
    color: "#10a37f",
    keyUrl: "https://platform.openai.com/api-keys",
    base: "https://api.openai.com/v1",
    catalogPath: "/models",
    auth: "bearer",
    billing: "paid",
    capabilities: ["text", "image", "audio", "voice"],
    defaultModel: "gpt-4o-mini",
  },
  {
    id: "anthropic",
    name: "Anthropic Claude",
    initials: "A",
    color: "#d97757",
    keyUrl: "https://console.anthropic.com/settings/keys",
    base: "https://api.anthropic.com/v1",
    catalogPath: "/models",
    auth: "anthropic",
    billing: "paid",
    capabilities: ["text", "image"],
    defaultModel: "claude-sonnet-4-6",
  },
  {
    id: "deepseek",
    name: "DeepSeek",
    initials: "DS",
    color: "#4d6bfe",
    keyUrl: "https://platform.deepseek.com/api_keys",
    base: "https://api.deepseek.com/v1",
    catalogPath: "/models",
    auth: "bearer",
    billing: "paid",
    capabilities: ["text"],
    defaultModel: "deepseek-chat",
  },
  {
    id: "moonshot",
    name: "Kimi",
    initials: "K",
    color: "#60a5fa",
    keyUrl: "https://platform.moonshot.ai/console/api-keys",
    base: "https://api.moonshot.ai/v1",
    catalogPath: "/models",
    auth: "bearer",
    billing: "paid",
    capabilities: ["text", "image", "video"],
    defaultModel: "kimi-k2-0711-preview",
  },
  {
    id: "xai",
    name: "xAI Grok",
    initials: "X",
    color: "#64748b",
    keyUrl: "https://console.x.ai",
    base: "https://api.x.ai/v1",
    catalogPath: "/models",
    auth: "bearer",
    billing: "paid",
    capabilities: ["text", "image"],
    defaultModel: "grok-3-mini",
  },
  {
    id: "perplexity",
    name: "Perplexity",
    initials: "P",
    color: "#20808d",
    keyUrl: "https://www.perplexity.ai/settings/api",
    base: "https://api.perplexity.ai",
    catalogPath: "/models",
    auth: "bearer",
    billing: "paid",
    capabilities: ["text"],
    defaultModel: "sonar",
  },
  {
    id: "cohere",
    name: "Cohere",
    initials: "CO",
    color: "#8b5cf6",
    keyUrl: "https://dashboard.cohere.com/api-keys",
    base: "https://api.cohere.ai/compatibility/v1",
    catalogPath: "/models",
    auth: "bearer",
    billing: "account",
    capabilities: ["text"],
    defaultModel: "command-r7b-12-2024",
  },
  {
    id: "elevenlabs",
    name: "ElevenLabs",
    initials: "11",
    color: "#64748b",
    keyUrl: "https://elevenlabs.io/app/settings/api-keys",
    base: "https://api.elevenlabs.io/v1",
    catalogPath: "/voices",
    auth: "voice",
    billing: "paid",
    capabilities: ["audio", "voice"],
  },
  {
    id: "custom",
    name: "OpenAI-compatible API",
    initials: "<> ",
    color: "#64748b",
    keyUrl: "",
    base: "",
    catalogPath: "/models",
    auth: "bearer",
    billing: "custom",
    capabilities: ["text"],
  },
] as const satisfies readonly Provider[];
export type ApiProviderId = (typeof API_PROVIDERS)[number]["id"];
export type ApiProvider = Provider;
export const providerFor = (id: string): ApiProvider | undefined =>
  API_PROVIDERS.find((p) => p.id === id);
export const BACKGROUND_FREE_ROLES = new Set(["mine", "mine_write", "core_brain"]);
export const isBackgroundFreeRole = (role: string) => BACKGROUND_FREE_ROLES.has(role);
/** Free model IDs are explicit. Unknown/suffixless routes fail closed, even if a legacy key is labelled free. */
export function isExplicitFreeModel(provider: string, model: string | null | undefined): boolean {
  const id = model?.trim().toLowerCase() ?? "";
  if (provider === "openrouter")
    return id === "openrouter/free" || /^[a-z0-9_.-]+\/[a-z0-9_.-]+:free$/.test(id);
  // Together's paid serverless catalog does not guarantee a free tier by suffix.
  if (provider === "together") return false;
  return false;
}
export function defaultCostKind(provider: string): CostKind {
  const p = providerFor(provider);
  return p?.billing === "account" ? "free-tier" : p?.billing === "model" ? "free-model" : "paid";
}
export function validCostSelection(
  provider: string,
  kind: CostKind,
  model?: string | null,
): boolean {
  const p = providerFor(provider);
  if (!p || p.retired) return false;
  if (kind === "paid") return true;
  return p?.billing === "account"
    ? kind === "free-tier"
    : p?.billing === "model"
      ? kind === "free-model" && isExplicitFreeModel(provider, model)
      : false;
}
/** User-declared free account tiers are not independently verified provider billing.
 * Free-only jobs additionally refuse paid-only providers and unknown model prices. */
export function freeExecutionAllowed(
  provider: string,
  kind: string | null | undefined,
  model?: string | null,
): boolean {
  if (kind !== "free-tier" && kind !== "free-model") return false;
  if (provider === "gemini")
    return (
      kind === "free-tier" &&
      (!model || /^(?:models\/)?gemini-(?:3\.1|3\.5|2\.5)-flash(?:-lite)?$/.test(model))
    );
  const p = providerFor(provider);
  if (p?.retired) return false;
  if (p?.billing === "model") return isExplicitFreeModel(provider, model);
  return p?.billing === "account" && kind === "free-tier";
}
export type DiscoveredModel = {
  id: string;
  name: string;
  capabilities: Capability[];
  price: "free" | "paid" | "unknown";
  inputPrice?: number;
  outputPrice?: number;
};
export type ProviderDiscovery = {
  status: "verified" | "catalog-only" | "unsupported";
  models: DiscoveredModel[];
  message: string;
};
