/**
 * Account-level AI keys. Saving a key here lets the app's background worker
 * keep mining while the creator's tab is closed — the job runs on the
 * creator's own free Gemini quota, never on shared platform credit. Keys are
 * only ever readable by their owner (RLS) and the background worker.
 */
import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { setResponseHeader } from "@tanstack/react-start/server";
import { defaultCostKind, providerFor, validCostSelection } from "./api-provider-catalog";
import { readMonthlyKeyBudget } from "./api-monthly-budget";
import { isAllowedAiEndpoint, isSafeCustomAiEndpoint } from "@/lib/safe-endpoint";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";

const KEY_RE = /^[A-Za-z0-9_\-:.+/=@]{8,400}$/;
async function validateSettings(
  userId: string,
  provider: string,
  model?: string | null,
  endpoint?: string | null,
) {
  const { sanitizeModelId, canUseCustomAiEndpoint, CUSTOM_AI_ADMIN_ONLY } =
    await import("./user-ai.server");
  if (provider === "custom" && !(await canUseCustomAiEndpoint(userId)))
    throw new Error(CUSTOM_AI_ADMIN_ONLY);
  if (provider === "nvidia" && endpoint) throw new Error("NVIDIA uses a fixed endpoint.");
  const id = sanitizeModelId(model);
  if (provider !== "custom" && endpoint) {
    const fixed = providerFor(provider === "gemini_council" ? "gemini" : provider)?.base;
    if (!fixed || new URL(endpoint).origin !== new URL(fixed).origin) throw new Error("Use the provider fixed endpoint.");
  }
  if ((model && !id) || (provider === "custom" && !id)) throw new Error("Invalid model ID.");
  if (provider === "custom" ? !isSafeCustomAiEndpoint(endpoint) : !isAllowedAiEndpoint(endpoint))
    throw new Error("Invalid AI endpoint.");
  return id;
}

const PROVIDER = z.enum([
  "gemini",
  "gemini_council",
  "nvidia",
  "groq",
  "mistral",
  "cerebras",
  "together",
  "github",
  "openai",
  "anthropic",
  "moonshot",
  "openrouter",
  "deepseek",
  "xai",
  "perplexity",
  "cohere",
  // Voice cloning engine. Optional: without it minds speak with the free
  // device voice instead.
  "elevenlabs",
  "custom",
]);

const connectionInput = z.object({ provider: PROVIDER, apiKey: z.string().min(8).max(400),
  endpoint: z.string().url().max(500).optional() });

async function inspectConnection(userId: string, provider: string, apiKey: string, endpoint?: string|null) {
  const { discoverApiProvider } = await import("./api-provider-discovery.server");
  const { canUseCustomAiEndpoint } = await import("./user-ai.server");
  if (!KEY_RE.test(apiKey.trim())) throw new Error("Invalid API key format.");
  const customAllowed = provider === "custom" && await canUseCustomAiEndpoint(userId);
  return discoverApiProvider({provider, apiKey: apiKey.trim(), endpoint, customAllowed});
}

export const inspectUserAiConnection = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input) => connectionInput.parse(input))
  .handler(async ({data,context}) => {
    setResponseHeader("Cache-Control", "private, no-store");
    if(data.provider === "gemini_council") throw new Error("Use the Council's founder setup.");
    return inspectConnection(context.userId,data.provider,data.apiKey,data.endpoint);
  });

export const inspectSavedAiConnection = createServerFn({method:"POST"})
  .middleware([requireSupabaseAuth])
  .inputValidator((input)=>z.object({id:z.string().uuid()}).parse(input))
  .handler(async({data,context})=>{
    setResponseHeader("Cache-Control","private, no-store");
    const {supabaseAdmin}=await import("@/integrations/supabase/client.server");
    const {data:row,error}=await supabaseAdmin.from("user_ai_keys")
      .select("provider,api_key,endpoint").eq("user_id",context.userId).eq("id",data.id).maybeSingle();
    if(error||!row)throw new Error("Key unavailable.");
    return inspectConnection(context.userId,row.provider,row.api_key,row.provider==="custom"?row.endpoint:undefined);
  });

export const saveUserAiKey = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input) =>
    z
      .object({
        provider: PROVIDER,
        apiKey: z.string().min(8).max(400),
        label: z.string().max(80).optional(),
        rank: z.number().int().min(0).max(10000).optional(),
        enabled: z.boolean().optional(),
        model: z.string().max(160).optional(),
        endpoint: z.string().url().max(500).optional(),
        costKind: z.enum(["free-tier", "free-model", "paid"]).optional(),
        monthlyLimitUsd: z.number().min(0).max(10000).optional(),
        allowUnverified: z.boolean().optional(),
      })
      .parse(input),
  )
  .handler(async ({ data, context }) => {
    const model = await validateSettings(context.userId, data.provider, data.model ?? (data.provider === "openrouter" && data.costKind !== "paid" ? "openrouter/free" : undefined), data.endpoint);
    const apiKey = data.apiKey.trim();
    if (data.provider === "nvidia" && !/^nvapi-[A-Za-z0-9_-]{10,}$/.test(apiKey))
      throw new Error("Invalid NVIDIA key.");
    if (!KEY_RE.test(apiKey)) throw new Error("That does not look like an API key.");
    // Metadata checks are read-only and never cost inference tokens. The
    // Council key remains founder-only and separate from background roles.
    if (data.provider === "gemini_council") {
      const { isCouncilFounderUser } = await import("./ai-council");
      const { data: userRes } = await context.supabase.auth.getUser();
      if (!isCouncilFounderUser(userRes.user)) throw new Error("Forbidden: Council Flagship Gemini key is founder-only.");
    }
    const provider = data.provider === "gemini_council" ? "gemini" : data.provider;
    const costKind = data.costKind ?? (data.provider === "gemini_council" ? "paid" : defaultCostKind(provider));
    if (!validCostSelection(provider,costKind,model)) throw new Error("Selected model and billing policy do not match.");
    const check = await inspectConnection(context.userId,data.provider,apiKey,data.provider === "custom" ? data.endpoint : undefined);
    const unverified = check.status === "unsupported" || (check.status === "catalog-only" && !check.models.length);
    if (unverified && !data.allowUnverified) throw new Error("Provider catalog could not be verified. Save disabled or select another provider.");
    if (costKind === "free-model" && check.models.some(m=>m.id===model && m.price === "paid")) throw new Error("Provider catalog reports nonzero model pricing.");
    if (model && check.models.length && !check.models.some(m=>m.id===model) && !(provider === "openrouter" && model === "openrouter/free")) throw new Error("Selected model is not in the account catalog.");
    const {supabaseAdmin}=await import("@/integrations/supabase/client.server");
    const { error } = await supabaseAdmin.from("user_ai_keys").upsert(
      {
        user_id: context.userId,
        provider: data.provider,
        api_key: apiKey,
        label: data.label ?? "",
        rank: data.rank ?? 9000,
        enabled: unverified ? false : data.enabled ?? true,
        model,
        endpoint: data.endpoint ?? null,
        cost_kind: costKind,
        monthly_limit_usd: data.monthlyLimitUsd ?? 0,
      },
      { onConflict: "user_id,provider,api_key", ignoreDuplicates: true },
    );
    if (error) throw new Error(error.message);
    return { ok: true as const };
  });

export const getUserAiKeyStatus = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    setResponseHeader("Cache-Control", "private, no-store");
    const {supabaseAdmin}=await import("@/integrations/supabase/client.server");
    const { data, error } = await supabaseAdmin
      .from("user_ai_keys")
      .select(
        "id, provider, api_key, label, rank, enabled, model, endpoint, cost_kind, monthly_limit_usd, spend_usd, status, cooldown_until, created_at, updated_at",
      )
      .eq("user_id", context.userId)
      .order("rank", { ascending: true })
      .order("updated_at", { ascending: false });
    if (error) throw new Error("Unable to read AI connections.");
    const now = new Date().toISOString();
    const healIds = (data ?? []).filter(r=>r.status === "exhausted" && (!r.cooldown_until || r.cooldown_until <= now)).map(r=>r.id);
    // GET only reports observed state; the actual resolver owns cooldown writes.
    const monthly=await readMonthlyKeyBudget(context.supabase,context.userId,(data??[]).filter(r=>r.cost_kind==="paid").map(r=>r.id));
    return (data ?? [])
      .map((r) => (healIds.includes(r.id) ? { ...r, status: "ok", cooldown_until: null } : r))
      .map((row) => ({
        id: row.id,
        provider: row.provider,
        tail: row.api_key.slice(-4),
        label: row.label,
        rank: row.rank,
        enabled: row.enabled,
        model: row.model,
        endpoint: row.endpoint,
        costKind: row.cost_kind,
        monthlyLimitUsd: Number(row.monthly_limit_usd),
        spendUsd: monthly.has(row.id)?Math.max(monthly.get(row.id)!,Number(row.spend_usd)||0):Number(row.spend_usd),
        budgetKnown: row.cost_kind!=="paid" || monthly.has(row.id),
        status: row.status,
        cooldownUntil: row.cooldown_until,
        createdAt: row.created_at,
        updatedAt: row.updated_at,
      }));
  });

export const updateUserAiKey = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input) =>
    z
      .object({
        id: z.string().uuid(),
        label: z.string().trim().min(1).max(80).optional(),
        costKind: z.enum(["free-tier", "free-model", "paid"]).optional(),
        model: z.string().max(160).nullable().optional(),
        endpoint: z.string().max(500).nullable().optional(),
        rank: z.number().int().min(0).max(10000).optional(),
        enabled: z.boolean().optional(),
        monthlyLimitUsd: z.number().min(0).max(10000).optional(),
      })
      .parse(input),
  )
  .handler(async ({ data, context }) => {
    const {supabaseAdmin}=await import("@/integrations/supabase/client.server");
    const patch: {
      model?: string | null;
      label?: string;
      cost_kind?: string;
      endpoint?: string | null;
      rank?: number;
      enabled?: boolean;
      monthly_limit_usd?: number;
      updated_at: string;
    } = {
      updated_at: new Date().toISOString(),
    };
    const { data: row } = await supabaseAdmin
      .from("user_ai_keys")
      .select("provider,model,endpoint,cost_kind")
      .eq("id", data.id)
      .eq("user_id", context.userId)
      .maybeSingle();
    if (!row) throw new Error("Key unavailable.");
    const model = await validateSettings(
      context.userId,
      row.provider,
      data.model === undefined ? row.model : data.model,
      data.endpoint === undefined ? row.endpoint : data.endpoint,
    );
    if ((data.model !== undefined || data.costKind !== undefined) && !validCostSelection(row.provider === "gemini_council" ? "gemini" : row.provider, (data.costKind ?? row.cost_kind) as "free-tier"|"free-model"|"paid", model)) throw new Error("Selected model and billing policy do not match.");
    if (data.label !== undefined) patch.label = data.label;
    if (data.costKind !== undefined) patch.cost_kind = data.costKind;
    if (data.model !== undefined) patch.model = model;
    if (data.endpoint !== undefined) patch.endpoint = data.endpoint || null;
    if (data.rank != null) patch.rank = data.rank;
    if (data.enabled != null) patch.enabled = data.enabled;
    if (data.monthlyLimitUsd != null) patch.monthly_limit_usd = data.monthlyLimitUsd;
    const { data: updated, error } = await supabaseAdmin
      .from("user_ai_keys")
      .update(patch)
      .eq("id", data.id)
      .eq("user_id", context.userId)
      .select("id,provider,label,model,endpoint,rank,enabled,cost_kind,status,monthly_limit_usd")
      .single();
    if (error) throw new Error(error.message);
    return { ok: true as const, ...updated };
  });

export const deleteUserAiKey = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input) =>
    z.object({ id: z.string().uuid().optional(), provider: PROVIDER.optional(), tail: z.string().min(2).max(8).optional() }).refine(v=>!!v.id||!!v.provider&&!!v.tail,"Select one key ID").parse(input),
  )
  .handler(async ({ data, context }) => {
    const {supabaseAdmin}=await import("@/integrations/supabase/client.server");
    if (data.id) {
      const {error}=await supabaseAdmin.from("user_ai_keys").delete().eq("user_id",context.userId).eq("id",data.id);
      if(error)throw new Error(error.message);
      return {ok:true as const};
    }
    // A creator can keep several keys for one provider. Removing one must not
    // wipe the spares, so when the caller names the key's last characters only
    // that row goes.
    if (data.tail && data.provider) {
      const { data: rows } = await supabaseAdmin
        .from("user_ai_keys")
        .select("id, api_key")
        .eq("user_id", context.userId)
        .eq("provider", data.provider);
      const matches = (rows ?? []).filter((r) => (r.api_key ?? "").endsWith(data.tail!));
      if (matches.length > 1) throw new Error("Multiple keys share this suffix; delete by key ID in API Manager.");
      const match = matches[0];
      if (match) {
        const { error } = await supabaseAdmin
          .from("user_ai_keys")
          .delete()
          .eq("id", match.id)
          .eq("user_id", context.userId);
        if (error) throw new Error(error.message);
        return { ok: true as const };
      }
      return { ok: true as const };
    }
    throw new Error("Select one key ID.");
  });
