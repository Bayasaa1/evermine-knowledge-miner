import { createServerFn } from "@tanstack/react-start";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { isPaymentNetwork, normalizeWallet, normalizePaymentHash, quoteTokenAmount, type PaymentNetwork } from "./p2p-crypto";

export type PaymentTarget = { id: string; type: "persona" | "project"; title: string; price: number };
export type CheckoutWallet = { network: PaymentNetwork; wallet_address: string };
export type CryptoIntent = { id: string; network: PaymentNetwork; recipient_address: string; base_amount_usd: number; expected_token_amount: string; status: string; created_at: string; expires_at: string };
const uuid = (value: string) => /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(value);
export function paymentTarget(mindId: string): { type: "persona" | "project"; id: string } {
  const [type, id = ""] = mindId.split(":");
  if ((type !== "persona" && type !== "project") || !uuid(id)) throw new Error("target_unavailable");
  return { type, id };
}
export const getCryptoCheckout = createServerFn({ method: "POST" }).middleware([requireSupabaseAuth])
  .inputValidator((data: { mindId: string }) => paymentTarget(data.mindId))
  .handler(async ({ data, context }) => {
    const { readPaymentTarget } = await import("./p2p-target.server");
    const target = await readPaymentTarget(context.supabase, data.type, data.id);
    if (!target || target.creatorId === context.userId || target.price <= 0) throw new Error("target_unavailable");
    if (target.currency !== "USD") throw new Error("usd_price_required");
    const { data: rows, error } = await context.supabase.from("creator_wallets").select("network,wallet_address").eq("user_id", target.creatorId).eq("is_enabled", true);
    if (error) throw new Error("checkout_unavailable");
    const wallets: CheckoutWallet[] = (rows ?? []).flatMap(row => isPaymentNetwork(row.network) && normalizeWallet(row.network, row.wallet_address) ? [{ network: row.network, wallet_address: row.wallet_address }] : []);
    return { price: target.price, title: target.title, wallets };
  });
export const createCryptoIntent = createServerFn({ method: "POST" }).middleware([requireSupabaseAuth])
  .inputValidator((data: { mindId: string; network: string; acceptTerms: boolean }) => {
    if (!isPaymentNetwork(data.network) || data.acceptTerms !== true) throw new Error("invalid_checkout");
    return { ...paymentTarget(data.mindId), network: data.network };
  }).handler(async ({ data, context }): Promise<CryptoIntent> => {
    const { assertNotBanned } = await import("./api-guard.server");
    await assertNotBanned(context.supabase, context.userId);
    const { readPaymentTarget } = await import("./p2p-target.server");
    const target = await readPaymentTarget(context.supabase, data.type, data.id);
    if (!target || target.creatorId === context.userId || target.price <= 0) throw new Error("target_unavailable");
    if (target.currency !== "USD") throw new Error("usd_price_required");
    const { data: wallet } = await context.supabase.from("creator_wallets").select("wallet_address").eq("user_id", target.creatorId).eq("network", data.network).eq("is_enabled", true).maybeSingle();
    const address = wallet ? normalizeWallet(data.network, wallet.wallet_address) : null;
    if (!address) throw new Error("wallet_unavailable");
    const { liveSpotUsd } = await import("./p2p-crypto.server");
    const spot = await liveSpotUsd(data.network);
    const tokens = quoteTokenAmount(data.network, target.price, spot);
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { data: intent, error } = await supabaseAdmin.rpc("allocate_crypto_intent", { _buyer: context.userId, _creator: target.creatorId, _target_type: data.type, _target_id: data.id, _network: data.network, _address: address, _usd: target.price, _tokens: Number(tokens) });
    if (error || !intent) throw new Error("checkout_unavailable");
    return { id: intent.id, network: data.network, recipient_address: intent.recipient_address, base_amount_usd: Number(intent.base_amount_usd), expected_token_amount: Number(intent.expected_token_amount).toFixed(4), status: intent.status, created_at: intent.created_at, expires_at: intent.expires_at };
  });
export const verifyCryptoIntent = createServerFn({ method: "POST" }).middleware([requireSupabaseAuth])
  .inputValidator((data: { intentId: string; txHash?: string }) => {
    if (!uuid(data.intentId)) throw new Error("invalid_checkout");
    return { intentId: data.intentId, txHash: String(data.txHash ?? "").trim().slice(0, 128) };
  }).handler(async ({ data, context }): Promise<{ status: "pending" | "confirmed" | "expired"; error: string | null }> => {
    const { data: intent, error } = await context.supabase.from("crypto_payment_intents").select("*").eq("id", data.intentId).eq("buyer_id", context.userId).maybeSingle();
    if (error || !intent || !isPaymentNetwork(intent.network)) throw new Error("invalid_checkout");
    if (intent.status === "confirmed") return { status: "confirmed", error: null };
    if (intent.status !== "pending" || Date.parse(intent.expires_at) <= Date.now()) {
      if (intent.status === "pending") {
        const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
        await supabaseAdmin.from("crypto_payment_intents").update({ status: "expired" }).eq("id", intent.id).eq("status", "pending").lte("expires_at", new Date().toISOString());
      }
      return { status: "expired", error: null };
    }
    const hash = data.txHash ? normalizePaymentHash(intent.network, data.txHash) : null;
    if (data.txHash && !hash) return { status: "pending", error: "invalid_hash" };
    const { assertNotBanned } = await import("./api-guard.server");
    await assertNotBanned(context.supabase, context.userId);
    const { findPayment } = await import("./p2p-crypto.server");
    try {
      const evidence = await findPayment({ ...intent, network: intent.network, expected_token_amount: Number(intent.expected_token_amount).toFixed(4) }, hash);
      if (!evidence) return { status: "pending", error: null };
      const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
      const result = await supabaseAdmin.rpc("confirm_crypto_intent", { _intent_id: intent.id, _tx_hash: evidence.hash, _paid_at: new Date(evidence.timestampMs).toISOString() });
      if (result.error) return { status: "pending", error: result.error.code === "23505" ? "transaction_used" : "verification_failed" };
      return { status: "confirmed", error: null };
    } catch { return { status: "pending", error: "chain_unavailable" }; }
  });
export const saveCreatorWallet = createServerFn({ method: "POST" }).middleware([requireSupabaseAuth])
  .inputValidator((data: { network: string; address: string; enabled: boolean }) => {
    if (!isPaymentNetwork(data.network)) throw new Error("invalid_wallet");
    const address = normalizeWallet(data.network, data.address);
    if (!address) throw new Error("invalid_wallet");
    return { network: data.network, address, enabled: data.enabled === true };
  }).handler(async ({ data, context }) => {
    const { error } = await context.supabase.from("creator_wallets").upsert({ user_id: context.userId, network: data.network, wallet_address: data.address, is_enabled: data.enabled }, { onConflict: "user_id,network" });
    if (error) throw new Error("wallet_save_failed");
    return { ok: true };
  });
export const listCreatorWallets = createServerFn({ method: "POST" }).middleware([requireSupabaseAuth]).handler(async ({ context }) => {
  const { data, error } = await context.supabase.from("creator_wallets").select("network,wallet_address,is_enabled").eq("user_id", context.userId).order("network");
  if (error) throw new Error("wallet_load_failed");
  return (data ?? []).flatMap(row => isPaymentNetwork(row.network) ? [{ ...row, network: row.network }] : []);
});
export const listMyCryptoSubscriptions = createServerFn({ method: "POST" }).middleware([requireSupabaseAuth])
  .inputValidator((data: { offset?: number }) => ({ offset: Math.max(0, Math.trunc(data.offset ?? 0)) }))
  .handler(async ({ data, context }) => {
    const { data: rows, error } = await context.supabase.from("subscriptions").select("id,target_id,target_type,expires_at,created_at").eq("user_id", context.userId).order("created_at", { ascending: false }).range(data.offset, data.offset + 24);
    if (error) throw new Error("subscription_load_failed");
    const projects = (rows ?? []).filter(r => r.target_type === "project").map(r => r.target_id);
    const personas = (rows ?? []).filter(r => r.target_type === "persona").map(r => r.target_id);
    const [ps, ms] = await Promise.all([projects.length ? context.supabase.from("projects").select("id,title").in("id", projects) : Promise.resolve({ data: [] }), personas.length ? context.supabase.from("creator_personas").select("id,name").in("id", personas) : Promise.resolve({ data: [] })]);
    const names = new Map<string, string>([...(ps.data ?? []).map(p => [p.id, p.title] as [string, string]), ...(ms.data ?? []).map(p => [p.id, p.name] as [string, string])]);
    return { rows: (rows ?? []).slice(0, 24).map(r => ({ ...r, title: names.get(r.target_id) ?? r.target_type })), hasMore: (rows?.length ?? 0) > 24 };
  });
export const listMonetizationTargets = createServerFn({ method: "POST" }).middleware([requireSupabaseAuth])
  .inputValidator((data: { offset?: number }) => ({ offset: Math.max(0, Math.trunc(data.offset ?? 0)) }))
  .handler(async ({ data, context }): Promise<{ targets: PaymentTarget[]; hasMore: boolean }> => {
    const [projects, personas] = await Promise.all([context.supabase.from("projects").select("id,title,price").eq("user_id", context.userId).order("created_at").range(data.offset, data.offset + 24), context.supabase.from("creator_personas").select("id,name,price").eq("user_id", context.userId).order("created_at").range(data.offset, data.offset + 24)]);
    if (projects.error || personas.error) throw new Error("pricing_load_failed");
    return { targets: [...(projects.data ?? []).slice(0, 24).map(p => ({ id: p.id, type: "project" as const, title: p.title, price: Number(p.price) })), ...(personas.data ?? []).slice(0, 24).map(p => ({ id: p.id, type: "persona" as const, title: p.name, price: Number(p.price) }))], hasMore: (projects.data?.length ?? 0) > 24 || (personas.data?.length ?? 0) > 24 };
  });
export const saveCryptoPrice = createServerFn({ method: "POST" }).middleware([requireSupabaseAuth])
  .inputValidator((data: { mindId: string; price: number }) => { if (!Number.isFinite(data.price) || data.price < 0) throw new Error("invalid_price"); return { ...paymentTarget(data.mindId), price: data.price }; })
  .handler(async ({ data, context }) => {
    if (data.price > 0) {
      const { data: wallets, error } = await context.supabase.from("creator_wallets").select("network,wallet_address").eq("user_id", context.userId).eq("is_enabled", true);
      if (error || !wallets?.some(w => isPaymentNetwork(w.network) && normalizeWallet(w.network, w.wallet_address))) throw new Error("payout_wallet_required");
    }
    const query = data.type === "project" ? context.supabase.from("projects").update({ price: data.price, currency: "USD", chat_access: data.price > 0 ? "subscribers" : "open", plan_tiers: { enabled: data.price > 0, currency: "USD", month: { enabled: true, price: data.price }, quarter: { enabled: false, price: 0 }, year: { enabled: false, price: 0 }, lifetime: { enabled: false, price: 0 } } }) : context.supabase.from("creator_personas").update({ price: data.price, currency: "USD" });
    const { data: saved, error } = await query.eq("id", data.id).eq("user_id", context.userId).select("id").maybeSingle();
    if (error) throw new Error(error.message.includes("payout_wallet_required") ? "payout_wallet_required" : "price_save_failed");
    if (!saved) throw new Error("target_unavailable");
    return { ok: true };
  });
