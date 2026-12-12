import { useEffect, useState } from "react";
import { useLang, type Lang } from "@/lib/i18n";
import type { CheckoutRequest } from "@/lib/purchases";
import { CryptoCheckout } from "@/components/crypto-checkout";
import { CreatorCryptoPricing } from "@/components/crypto-payment-settings";

export function SubscriptionPanel({ lang }: { lang: Lang; creatorEmail?: string }) {
  return <CreatorCryptoPricing lang={lang} />;
}

/** Mount once (root layout). Opens the checkout whenever a paid Mind is bought anywhere in the app. */
export function CheckoutHost() {
  const { lang } = useLang();
  const [req, setReq] = useState<CheckoutRequest | null>(null);
  useEffect(() => {
    const on = (e: Event) => setReq((e as CustomEvent<CheckoutRequest>).detail);
    window.addEventListener("evermind:checkout", on);
    return () => window.removeEventListener("evermind:checkout", on);
  }, []);
  if (!req) return null;
  return <CryptoCheckout req={req} lang={lang} onDone={(r) => { req.resolve(r); setReq(null); }} />;
}
