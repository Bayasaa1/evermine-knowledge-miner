import { createServerFn } from "@tanstack/react-start";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { MINDS } from "@/lib/minds";
import { PLAN_LENGTHS, expiryFor, type PlanLength } from "@/lib/subscription";

/**
 * Purchases are granted server-side only. The browser can no longer write to
 * mind_purchases (RLS + grants block it), so a buyer cannot self-issue a
 * purchase row and unlock paid deployment, voice or verified-review rights.
 *
 * The server resolves the price itself — never from the client — and only
 * writes the row when nothing is owed. Anything with a real price requires a
 * payment-processor confirmation before a row is created.
 */

export type PurchaseResult = { ok: boolean; error: string | null; requiresPayment?: boolean };

/** Authoritative price for a catalogue mind, or null when it is not catalogued. */
function catalogPrice(mindId: string): { price: number; currency: string } | null {
  const mind = MINDS.find((m) => m.id === mindId);
  if (!mind) return null;
  return { price: mind.hourly, currency: "USD" };
}

/** Resolve the creator's current USD monthly price; historical purchases keep their expiry. */
async function projectPrice(mindId: string, _plan: PlanLength): Promise<{ price: number; currency: string } | null> {
  const [type, id = ""] = mindId.split(":");
  if ((type !== "project" && type !== "persona") || !/^[0-9a-f-]{36}$/i.test(id)) return null;
  const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
  const { readPaymentTarget } = await import("@/lib/p2p-target.server");
  const target = await readPaymentTarget(supabaseAdmin, type, id);
  return target ? { price: target.price, currency: target.currency } : null;
}

export const claimMind = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: { mindId: string; category: string; plan?: string }) => {
    if (!input?.mindId || typeof input.mindId !== "string") throw new Error("A mind id is required");
    if (input.mindId.length > 200) throw new Error("Invalid mind id");
    const plan = PLAN_LENGTHS.includes(input.plan as PlanLength) ? (input.plan as PlanLength) : "lifetime";
    return { mindId: input.mindId, category: String(input.category || "knowledge").slice(0, 40), plan };
  })
  .handler(async ({ data, context }): Promise<PurchaseResult> => {
    const { assertNotBanned } = await import("@/lib/api-guard.server");
    await assertNotBanned(context.supabase, context.userId);

    const listed = catalogPrice(data.mindId) ?? (await projectPrice(data.mindId, data.plan));
    // A project that is unpublished or unknown has no price to honour: never grant it.
    if (!listed && (data.mindId.startsWith("project:") || data.mindId.startsWith("persona:"))) {
      return { ok: false, error: "This Mind is not available." } as PurchaseResult;
    }
    const price = listed?.price ?? 0;
    const currency = listed?.currency ?? "USD";

    if (price > 0) {
      return {
        ok: false,
        requiresPayment: true,
        error: "Payment required — choose a creator crypto network in checkout.",
      };
    }

    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { error } = await supabaseAdmin.from("mind_purchases").upsert(
      {
        user_id: context.userId,
        mind_id: data.mindId,
        category: data.category,
        price: 0,
        currency,
        // A free unlock never expires; paid lengths get their expiry at checkout.
        plan: "lifetime",
        expires_at: expiryFor("lifetime"),
      },
      { onConflict: "user_id,mind_id" },
    );
    if (error) return { ok: false, error: error.message };
    return { ok: true, error: null };
  });

/** Cancels the viewer's own subscription to a mind. Only their own row is
 *  removed — nobody else's access is ever touched. */
export const releaseMind = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: { mindId: string }) => {
    if (!input?.mindId || typeof input.mindId !== "string") throw new Error("A mind id is required");
    if (input.mindId.length > 200) throw new Error("Invalid mind id");
    return { mindId: input.mindId };
  })
  .handler(async ({ data, context }): Promise<PurchaseResult> => {
    if (/^(project|persona):[0-9a-f-]{36}$/i.test(data.mindId)) {
      const { error } = await context.supabase.from("subscriptions").delete().eq("user_id", context.userId).eq("target_type", data.mindId.startsWith("persona:") ? "persona" : "project").eq("target_id", data.mindId.slice(8));
      if (error) return { ok: false, error: error.message };
    }
    const { error } = await context.supabase
      .from("mind_purchases")
      .delete()
      .eq("user_id", context.userId)
      .eq("mind_id", data.mindId);
    if (error) return { ok: false, error: error.message };
    return { ok: true, error: null };
  });

export type MindEntitlement = {
  access: "owner" | "free" | "purchased" | "locked";
  price: number;
  currency: string;
};

/** Server-verified download entitlement for one Mind (owner, free, or buyer). */
export const getMindEntitlement = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: { mindId: string }) => {
    if (!input?.mindId || typeof input.mindId !== "string" || input.mindId.length > 200) {
      throw new Error("A mind id is required");
    }
    return { mindId: input.mindId };
  })
  .handler(async ({ data, context }): Promise<MindEntitlement> => {
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { downloadAccess } = await import("@/lib/purchases");
    const projectId = data.mindId.startsWith("project:") ? data.mindId.slice(8) : "";
    let ownerId: string | null = null;
    let price = 0;
    let currency = "USD";
    if (/^[0-9a-f-]{36}$/i.test(projectId)) {
      const { data: p } = await supabaseAdmin.from("projects").select("user_id").eq("id", projectId).maybeSingle();
      ownerId = p?.user_id ?? null;
      const listed = await projectPrice(data.mindId, "lifetime");
      if (!listed && ownerId !== context.userId) return { access: "locked", price: 0, currency: "USD" };
      price = listed?.price ?? 0;
      currency = listed?.currency ?? currency;
    } else if (data.mindId.startsWith("persona:")) {
      const id = data.mindId.slice(8);
      const { data: persona } = await context.supabase.from("creator_personas").select("user_id,price,currency").eq("id", id).maybeSingle();
      if (!persona) return { access: "locked", price: 0, currency: "USD" };
      ownerId = persona.user_id;
      price = Number(persona.price);
      currency = persona.currency;
    } else {
      const { data: v } = await supabaseAdmin.from("mind_vaults").select("user_id").eq("id", data.mindId).eq("user_id", context.userId).maybeSingle();
      ownerId = (v as { user_id?: string } | null)?.user_id ?? null;
      const listed = catalogPrice(data.mindId);
      price = ownerId ? 0 : (listed?.price ?? 0);
      currency = listed?.currency ?? currency;
    }
    const { data: rows } = await supabaseAdmin
      .from("mind_purchases")
      .select("mind_id,expires_at")
      .eq("user_id", context.userId)
      .eq("mind_id", data.mindId);
    const access = downloadAccess(
      { mind_id: data.mindId, user_id: ownerId, price },
      context.userId,
      (rows ?? []) as Array<{ mind_id: string; expires_at: string | null }>,
    );
    return { access, price, currency };
  });

const REF_ALPHABET = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
/** Unique transfer memo: "EVM-" + 5 unambiguous characters (no 0/O/1/I). */
export function makePaymentReference(rand: () => number = Math.random): string {
  let out = "";
  for (let i = 0; i < 5; i++) out += REF_ALPHABET[Math.floor(rand() * REF_ALPHABET.length) % REF_ALPHABET.length];
  return `EVM-${out}`;
}
