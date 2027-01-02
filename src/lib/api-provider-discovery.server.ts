import {
  providerFor,
  isExplicitFreeModel,
  type Capability,
  type DiscoveredModel,
  type ProviderDiscovery,
} from "./api-provider-catalog";
import { isSafeCustomAiEndpoint } from "./safe-endpoint";

type Options = {
  provider: string;
  apiKey: string;
  endpoint?: string | null | undefined;
  customAllowed?: boolean;
  fetchImpl?: typeof fetch;
};
type ModelRow = {
  id?: unknown;
  name?: unknown;
  displayName?: unknown;
  supportedGenerationMethods?: unknown;
  architecture?: { input_modalities?: unknown };
  pricing?: Record<string, unknown>;
};
const safeId = (v: unknown) =>
  typeof v === "string" && v.length <= 160 && /^[a-zA-Z0-9_.:/-]+$/.test(v)
    ? v.replace(/^models\//, "")
    : null;
function priceFor(
  provider: string,
  id: string,
  pricing?: Record<string, unknown>,
): DiscoveredModel["price"] {
  if (pricing) {
    const vals = Object.values(pricing)
      .filter((v) => v !== null && v !== undefined)
      .map(Number);
    const required = [pricing["prompt"], pricing["completion"]];
    if (
      required.every((v) => v !== null && v !== undefined && String(v).trim() !== "") &&
      vals.length &&
      vals.every(Number.isFinite)
    ) {
      if (vals.some((v) => v > 0)) return "paid";
      if (vals.every((v) => v === 0)) return "free";
    }
  }
  return isExplicitFreeModel(provider, id)
    ? "free"
    : providerFor(provider)?.billing === "paid"
      ? "paid"
      : "unknown";
}
export function normalizeProviderModels(provider: string, body: unknown): DiscoveredModel[] {
  if (!body || typeof body !== "object") return [];
  const value = body as { data?: ModelRow[]; models?: ModelRow[] };
  const rows = Array.isArray(body)
    ? (body as ModelRow[])
    : Array.isArray(value.data)
      ? value.data
      : Array.isArray(value.models)
        ? value.models
        : [];
  const seen = new Set<string>();
  const result: DiscoveredModel[] = [];
  for (const row of rows.slice(0, 1500)) {
    if (!row || typeof row !== "object") continue;
    const id = safeId(row.id ?? row.name);
    if (!id || seen.has(id)) continue;
    if (
      provider === "gemini" &&
      (!Array.isArray(row.supportedGenerationMethods) ||
        !row.supportedGenerationMethods.includes("generateContent"))
    )
      continue;
    if (/embed|rerank|moderation|image-generation|text-to-speech/i.test(id)) continue;
    const raw = row.architecture?.input_modalities;
    const caps: Capability[] = Array.isArray(raw)
      ? raw.filter((v): v is Capability =>
          ["text", "image", "video", "audio", "voice"].includes(String(v)),
        )
      : /whisper|transcrib/i.test(id)
        ? ["audio"]
        : ["text"];
    // Only explicit provider model metadata may turn a text model into a vision/audio model.
    const name =
      typeof row.displayName === "string"
        ? row.displayName.slice(0, 140)
        : typeof row.name === "string"
          ? row.name.slice(0, 140)
          : id;
    const price = priceFor(provider, id, row.pricing);
    const input = Number(row.pricing?.["prompt"]),
      output = Number(row.pricing?.["completion"]);
    result.push({
      id,
      name,
      capabilities: caps,
      price,
      ...(row.pricing?.["prompt"] != null && Number.isFinite(input) && input >= 0
        ? { inputPrice: input * 1_000_000 }
        : {}),
      ...(row.pricing?.["completion"] != null && Number.isFinite(output) && output >= 0
        ? { outputPrice: output * 1_000_000 }
        : {}),
    });
    seen.add(id);
  }
  return result;
}
/** Read-only provider metadata; never executes an inference request, never returns provider bodies or key values. */
export async function discoverApiProvider(options: Options): Promise<ProviderDiscovery> {
  const p = providerFor(options.provider === "gemini_council" ? "gemini" : options.provider);
  if (!p || p.retired) throw new Error("Provider is retired or unavailable.");
  if (!options.apiKey || /[\r\n]/.test(options.apiKey)) throw new Error("Invalid API key format.");
  let base = p.base;
  if (p.id === "custom") {
    if (!options.customAllowed || !isSafeCustomAiEndpoint(options.endpoint))
      throw new Error("Custom endpoint is not permitted.");
    const url = new URL(options.endpoint!);
    if (url.search || url.hash)
      throw new Error("Custom endpoint must not contain query or fragment.");
    base = url.origin + url.pathname.replace(/\/+$/, "").replace(/\/chat\/completions$/, "");
  } else if (options.endpoint) throw new Error("Use the provider's fixed endpoint.");
  const fetchImpl = options.fetchImpl ?? fetch;
  const headers: Record<string, string> =
    p.auth === "gemini"
      ? { "x-goog-api-key": options.apiKey }
      : p.auth === "anthropic"
        ? { "x-api-key": options.apiKey, "anthropic-version": "2026-10-21" }
        : p.auth === "voice"
          ? { "xi-api-key": options.apiKey }
          : { Authorization: `Bearer ${options.apiKey}` };
  const call = async (path: string) => {
    let res: Response;
    try {
      res = await fetchImpl(base + path, {
        method: "GET",
        headers,
        redirect: "manual",
        signal: AbortSignal.timeout(12_000),
      });
    } catch {
      throw new Error("Provider could not be reached. No inference was attempted.");
    }
    if (res.status >= 300 && res.status < 400) {
      await res.body?.cancel();
      throw new Error("Provider redirected the request; blocked.");
    }
    if (res.status === 401 || res.status === 403) {
      await res.body?.cancel();
      throw new Error("Provider rejected this credential or permission.");
    }
    if (res.status === 429) {
      await res.body?.cancel();
      throw new Error("Provider rate limit. Try again after its cooldown.");
    }
    return res;
  };
  if (p.id === "openrouter") {
    const auth = await call("/key");
    if (!auth.ok) {
      await auth.body?.cancel();
      throw new Error("OpenRouter key check failed.");
    }
    await auth.body?.cancel();
  }
  const res = await call(p.catalogPath);
  if ([404, 405, 501].includes(res.status)) {
    await res.body?.cancel();
    return {
      status: "unsupported",
      models: [],
      message:
        "Provider has no accessible catalog; save disabled or configure manually after verification.",
    };
  }
  if (!res.ok) {
    await res.body?.cancel();
    throw new Error(`Provider catalog unavailable (HTTP ${res.status}).`);
  }
  if (p.auth === "voice") {
    await res.body?.cancel();
    return {
      status: "verified",
      models: [],
      message: "Voice catalog accessible; no paid generation performed.",
    };
  }
  const raw = await res.json().catch(() => null);
  const models = normalizeProviderModels(p.id, raw).filter(
    (m) => !m.id.includes(options.apiKey) && !m.name.includes(options.apiKey),
  );
  if (!models.length)
    return {
      status: "catalog-only",
      models: [],
      message: "No compatible models were returned; no inference was attempted.",
    };
  // OpenRouter verifies auth separately. For generic compatible public catalogs, a successful listing does not prove inference entitlement.
  const proved =
    p.id === "openrouter" || p.auth === "gemini" || p.auth === "anthropic" || p.id === "nvidia";
  return {
    status: proved ? "verified" : "catalog-only",
    models,
    message: proved
      ? "Provider credential/catalog checked; inference entitlement and billing are not tested."
      : "Catalog accessible; provider may still require a separate inference entitlement.",
  };
}
