/**
 * Purchase / subscription ownership for Minds. Deployment, voice calls and
 * verified reviews are all gated on an active row existing here.
 */
import { useEffect, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { claimMind, getMindEntitlement, releaseMind } from "./purchases.functions";
import type { CreationCategory } from "./creation-category";
import type { PlanLength } from "./subscription";

export type Purchase = {
  mind_id: string;
  category: string;
  price: number;
  currency: string;
  plan: string;
  expires_at: string | null;
  created_at: string;
};

/** Subscriptions that are still active: lifetime rows never expire. */
export async function listPurchases(): Promise<Purchase[]> {
  const { data } = await supabase
    .from("mind_purchases")
    .select("mind_id,category,price,currency,plan,expires_at,created_at");
  const rows = (data as Purchase[] | null) ?? [];
  const now = Date.now();
  return rows.filter((r) => !r.expires_at || new Date(r.expires_at).getTime() > now);
}

/**
 * Subscribes to a mind for the chosen length. The server verifies the price and
 * only grants free access; paid lengths need a confirmed payment. The browser
 * can no longer write purchase rows itself.
 */
export async function purchaseMind(input: {
  mindId: string;
  category: CreationCategory;
  plan?: PlanLength;
}): Promise<{ error: string | null }> {
  try {
    const res = await claimMind({
      data: { mindId: input.mindId, category: input.category, plan: input.plan ?? "lifetime" },
    });
    if (res.requiresPayment) return await openCheckout(input);
    return { error: res.ok ? null : (res.error ?? "Subscription failed") };
  } catch (e) {
    return { error: e instanceof Error ? e.message : "Subscription failed" };
  }
}

export type CheckoutRequest = {
  mindId: string;
  category: CreationCategory;
  plan?: PlanLength;
  resolve: (r: { error: string | null }) => void;
};

/** Opens the checkout modal (mounted once by <CheckoutHost />) and waits for it to close.
 *  Paid access is never granted here: it unlocks only after the server verifies the direct payment on-chain. */
export function openCheckout(input: { mindId: string; category: CreationCategory; plan?: PlanLength }): Promise<{ error: string | null }> {
  if (typeof window === "undefined") return Promise.resolve({ error: "Checkout is unavailable" });
  return new Promise((resolve) => {
    const detail: CheckoutRequest = { ...input, resolve };
    window.dispatchEvent(new CustomEvent<CheckoutRequest>("evermind:checkout", { detail }));
  });
}

/** Cancels a subscription. The viewer keeps nothing but their own history. */
export async function cancelMind(mindId: string): Promise<{ error: string | null }> {
  try {
    const res = await releaseMind({ data: { mindId } });
    return { error: res.ok ? null : (res.error ?? "Cancel failed") };
  } catch (e) {
    return { error: e instanceof Error ? e.message : "Cancel failed" };
  }
}

/** What the download guard needs to know about a Mind or project. */
export type DownloadTarget = {
  /** Id used for purchases (feed mindKey, e.g. "project:<uuid>"). */
  mind_id?: string | null;
  /** Creator/owner account id. */
  user_id?: string | null;
  /** "free" when nothing is sold. */
  plan_tier?: string | null;
  /** Price hint; 0 or missing = free. */
  price?: number | null;
};

export type DownloadAccess = "owner" | "free" | "purchased" | "locked";

/** Reason a viewer may (or may not) download a Mind's .json / runner / add-on. */
export function downloadAccess(
  target: DownloadTarget,
  currentUserId: string | null | undefined,
  activePurchases: Array<Pick<Purchase, "mind_id" | "expires_at">>,
  now = Date.now(),
): DownloadAccess {
  if (currentUserId && target.user_id && target.user_id === currentUserId) return "owner";
  if (target.plan_tier === "free" || !(Number(target.price ?? 0) > 0)) return "free";
  const id = target.mind_id ?? "";
  const bought = activePurchases.some(
    (p) => p.mind_id === id && (!p.expires_at || new Date(p.expires_at).getTime() > now),
  );
  return bought ? "purchased" : "locked";
}

/** True only for the owner, a free Mind, or an active buyer. */
export function canDownloadMind(
  target: DownloadTarget,
  currentUserId: string | null | undefined,
  activePurchases: Array<Pick<Purchase, "mind_id" | "expires_at">>,
): boolean {
  return downloadAccess(target, currentUserId, activePurchases) !== "locked";
}

/**
 * Client hook: download access for one Mind. Owners and free Minds unlock
 * instantly; paid Minds ask the server, which checks real purchases.
 */
export function useMindEntitlement(input: {
  mindId: string | null | undefined;
  ownerId?: string | null;
  userId?: string | null;
  price?: number | null;
}) {
  const { mindId, ownerId, userId, price } = input;
  const local = downloadAccess({ mind_id: mindId ?? null, user_id: ownerId ?? null, price: price ?? 0 }, userId, []);
  const [state, setState] = useState<{ access: DownloadAccess; price: number; currency: string }>({
    access: !mindId ? "owner" : local,
    price: Number(price ?? 0),
    currency: "USD",
  });
  const [tick, setTick] = useState(0);
  useEffect(() => {
    if (!mindId) return void setState((s) => ({ ...s, access: "owner" }));
    if (local === "owner") return void setState((s) => ({ ...s, access: "owner" }));
    if (!userId) return void setState((s) => ({ ...s, access: local }));
    let alive = true;
    void getMindEntitlement({ data: { mindId } })
      .then((r) => { if (alive) setState(r); })
      .catch(() => { if (alive) setState((s) => ({ ...s, access: local })); });
    return () => { alive = false; };
  }, [mindId, userId, local, tick]);
  return { ...state, allowed: state.access !== "locked", refresh: () => setTick((n) => n + 1) };
}
