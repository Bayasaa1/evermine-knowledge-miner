/**
 * Account-level AI keys. Saving a key here lets the app's background worker
 * keep mining while the creator's tab is closed — the job runs on the
 * creator's own free Gemini quota, never on shared platform credit. Keys are
 * only ever readable by their owner (RLS) and the background worker.
 */
import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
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

async function verifyGeminiKey(apiKey: string): Promise<void> {
  // Which models a Google account can call varies, so confirm the key by asking
  // the account for its own model list before trying one of them.
  const list = await fetch("https://generativelanguage.googleapis.com/v1beta/models", {
    headers: { "x-goog-api-key": apiKey },
    redirect: "manual",
    signal: AbortSignal.timeout(15000),
  });
  if (list.status >= 300 && list.status < 400) {
    await list.body?.cancel();
    throw new Error("Unexpected redirect from Gemini.");
  }
  if (list.status === 429) {
    throw new Error(
      "That key works, but its free quota is used up for today. Try it again after the daily reset.",
    );
  }
  if (list.ok) {
    const body = (await list.json().catch(() => ({}))) as {
      models?: { name?: string; supportedGenerationMethods?: string[] }[];
    };
    const usable = (body.models ?? []).some((m) =>
      (m.supportedGenerationMethods ?? []).includes("generateContent"),
    );
    if (usable) return;
    throw new Error(
      "That key is valid, but this Google account has no text models enabled yet. Create the key in Google AI Studio and try again.",
    );
  }
  throw new Error(
    "Gemini rejected that key. Copy it again from Google AI Studio — it is free and takes a minute.",
  );
}

async function verifyAnthropicKey(apiKey: string, model?: string | null): Promise<void> {
  const { ANTHROPIC_API_VERSION, DEFAULT_CLAUDE_MODEL, formatSanitizedProviderError, sanitizeModelId } =
    await import("./user-ai.server");
  const { runtimeValue } = await import("@/lib/worker-context.server");
  const targetModel =
    sanitizeModelId(model) ??
    sanitizeModelId(runtimeValue("CLAUDE_COUNCIL_MODEL") || runtimeValue("ANTHROPIC_MODEL")) ??
    DEFAULT_CLAUDE_MODEL;
  const res = await fetch("https://api.anthropic.com/v1/messages", {
    method: "POST",
    redirect: "manual",
    signal: AbortSignal.timeout(15000),
    headers: {
      "Content-Type": "application/json",
      "x-api-key": apiKey,
      "anthropic-version": ANTHROPIC_API_VERSION,
    },
    body: JSON.stringify({
      model: targetModel,
      max_tokens: 4,
      messages: [{ role: "user", content: "ok" }],
    }),
  });
  if (res.status >= 300 && res.status < 400) {
    await res.body?.cancel();
    throw new Error("Unexpected redirect from Anthropic.");
  }
  if (res.ok) {
    await res.body?.cancel();
    return;
  }
  const raw = (await res.text().catch(() => "")).slice(0, 600);
  throw new Error(formatSanitizedProviderError("anthropic", res.status, raw, apiKey));
}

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
      })
      .parse(input),
  )
  .handler(async ({ data, context }) => {
    const model = await validateSettings(context.userId, data.provider, data.model, data.endpoint);
    const apiKey = data.apiKey.trim();
    if (data.provider === "nvidia" && !/^nvapi-[A-Za-z0-9_-]{10,}$/.test(apiKey))
      throw new Error("Invalid NVIDIA key.");
    if (!KEY_RE.test(apiKey)) throw new Error("That does not look like an API key.");
    // Gemini is verified on save. Other engines are proved through the real
    // role test, which uses the same request and parser as the actual job.
    if (data.provider === "gemini_council") {
      const { isCouncilFounderUser } = await import("./ai-council");
      const { data: userRes } = await context.supabase.auth.getUser();
      if (!isCouncilFounderUser(userRes.user)) {
        throw new Error("Forbidden: Council Flagship Gemini key is founder-only.");
      }
      await verifyGeminiKey(apiKey);
    }
    if (data.provider === "gemini") await verifyGeminiKey(apiKey);
    if (data.provider === "anthropic") {
      if (!/^sk-ant-[A-Za-z0-9_-]{8,}$/.test(apiKey)) {
        throw new Error("Invalid Anthropic key format (expected sk-ant-...).");
      }
      await verifyAnthropicKey(apiKey, model);
    }
    if (data.provider === "nvidia") {
      const response = await fetch("https://integrate.api.nvidia.com/v1/models", {
        headers: { Authorization: "Bearer " + apiKey },
        redirect: "manual",
        signal: AbortSignal.timeout(15000),
      });
      await response.body?.cancel();
      if (response.status >= 300 && response.status < 400) {
        throw new Error("Unexpected redirect from NVIDIA.");
      }
      if (!response.ok) throw new Error("NVIDIA key check failed.");
    }
    const { error } = await context.supabase.from("user_ai_keys").upsert(
      {
        user_id: context.userId,
        provider: data.provider,
        api_key: apiKey,
        label: data.label ?? "",
        rank: data.rank ?? 9000,
        enabled: data.enabled ?? true,
        model,
        endpoint: data.endpoint ?? null,
        cost_kind: data.costKind ?? "free-tier",
        monthly_limit_usd: data.monthlyLimitUsd ?? 0,
      },
      { onConflict: "user_id,provider,api_key" },
    );
    if (error) throw new Error(error.message);
    return { ok: true as const };
  });

export const getUserAiKeyStatus = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    const { data } = await context.supabase
      .from("user_ai_keys")
      .select(
        "id, provider, api_key, label, rank, enabled, model, endpoint, cost_kind, monthly_limit_usd, spend_usd, status, cooldown_until, created_at, updated_at",
      )
      .eq("user_id", context.userId)
      .order("rank", { ascending: true })
      .order("updated_at", { ascending: false });
    const now = new Date().toISOString();
    const maxRest = new Date(Date.now() + 20 * 60 * 1000).toISOString();
    const healIds = (data ?? [])
      .filter(
        (r) =>
          r.status === "exhausted" &&
          (!r.cooldown_until || r.cooldown_until <= now || r.cooldown_until > maxRest),
      )
      .map((r) => r.id);
    if (healIds.length) {
      await context.supabase
        .from("user_ai_keys")
        .update({ status: "ok", cooldown_until: null })
        .eq("user_id", context.userId)
        .in("id", healIds);
    }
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
        spendUsd: Number(row.spend_usd),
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
        model: z.string().max(160).nullable().optional(),
        endpoint: z.string().max(500).nullable().optional(),
        rank: z.number().int().min(0).max(10000).optional(),
        enabled: z.boolean().optional(),
        monthlyLimitUsd: z.number().min(0).max(10000).optional(),
      })
      .parse(input),
  )
  .handler(async ({ data, context }) => {
    const patch: {
      model?: string | null;
      endpoint?: string | null;
      rank?: number;
      enabled?: boolean;
      monthly_limit_usd?: number;
      updated_at: string;
    } = {
      updated_at: new Date().toISOString(),
    };
    const { data: row } = await context.supabase
      .from("user_ai_keys")
      .select("provider,model,endpoint")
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
    if (data.model !== undefined) patch.model = model;
    if (data.endpoint !== undefined) patch.endpoint = data.endpoint || null;
    if (data.rank != null) patch.rank = data.rank;
    if (data.enabled != null) patch.enabled = data.enabled;
    if (data.monthlyLimitUsd != null) patch.monthly_limit_usd = data.monthlyLimitUsd;
    const { data: updated, error } = await context.supabase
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
    z.object({ provider: PROVIDER, tail: z.string().min(2).max(8).optional() }).parse(input),
  )
  .handler(async ({ data, context }) => {
    // A creator can keep several keys for one provider. Removing one must not
    // wipe the spares, so when the caller names the key's last characters only
    // that row goes.
    if (data.tail) {
      const { data: rows } = await context.supabase
        .from("user_ai_keys")
        .select("id, api_key")
        .eq("user_id", context.userId)
        .eq("provider", data.provider);
      const match = (rows ?? []).find((r) => (r.api_key ?? "").endsWith(data.tail!));
      if (match) {
        const { error } = await context.supabase
          .from("user_ai_keys")
          .delete()
          .eq("id", match.id)
          .eq("user_id", context.userId);
        if (error) throw new Error(error.message);
        return { ok: true as const };
      }
      return { ok: true as const };
    }
    const { error } = await context.supabase
      .from("user_ai_keys")
      .delete()
      .eq("user_id", context.userId)
      .eq("provider", data.provider);
    if (error) throw new Error(error.message);
    return { ok: true as const };
  });
