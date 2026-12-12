import { useEffect, useRef, useState } from "react";
import { useServerFn } from "@tanstack/react-start";
import { Copy, Loader2, Coins, Check } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Checkbox } from "@/components/ui/checkbox";
import { getCryptoCheckout, createCryptoIntent, verifyCryptoIntent, type CryptoIntent, type CheckoutWallet } from "@/lib/p2p-payments.functions";
import { NETWORK_INFO, type PaymentNetwork } from "@/lib/p2p-crypto";
import { cryptoPaymentCopy, paymentError } from "@/lib/crypto-payment-copy";
import { pickCopy, type Lang } from "@/lib/i18n";
import type { CheckoutRequest } from "@/lib/purchases";

export function CryptoCheckout({ req, lang, onDone }: { req: CheckoutRequest; lang: Lang; onDone: (r: { error: string | null }) => void }) {
  const t = pickCopy(cryptoPaymentCopy, lang);
  const get = useServerFn(getCryptoCheckout);
  const create = useServerFn(createCryptoIntent);
  const verify = useServerFn(verifyCryptoIntent);
  const [wallets, setWallets] = useState<CheckoutWallet[]>([]);
  const [network, setNetwork] = useState<PaymentNetwork | null>(null);
  const [title, setTitle] = useState("");
  const [intent, setIntent] = useState<CryptoIntent | null>(null);
  const [agreed, setAgreed] = useState(false);
  const [checked, setChecked] = useState(false);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [hash, setHash] = useState("");
  const [qr, setQr] = useState("");
  const [now, setNow] = useState(Date.now());
  const hashRef = useRef(hash); hashRef.current = hash;
  const doneRef = useRef(onDone); doneRef.current = onDone;
  useEffect(() => {
    let alive = true;
    void get({ data: { mindId: req.mindId } }).then(r => { if (!alive) return; setWallets(r.wallets); setTitle(r.title); setNetwork(r.wallets[0]?.network ?? null); })
      .catch(e => { if (alive) setError(paymentError(t, e)); }).finally(() => { if (alive) setLoading(false); });
    return () => { alive = false; };
  }, [get, req.mindId, t]);
  useEffect(() => {
    if (!agreed || !network) return;
    let alive = true;
    setLoading(true); setIntent(null); setError(null); setHash(""); setQr("");
    void create({ data: { mindId: req.mindId, network, acceptTerms: true } }).then(r => { if (alive) { setIntent(r); setNow(Date.now()); } })
      .catch(e => { if (alive) setError(paymentError(t, e)); }).finally(() => { if (alive) setLoading(false); });
    return () => { alive = false; };
  }, [agreed, create, network, req.mindId, t]);
  useEffect(() => {
    if (!intent) return;
    let alive = true;
    void import("qrcode").then(m => m.default.toDataURL(intent.recipient_address, { width: 200, margin: 2 })).then(url => { if (alive) setQr(url); }).catch(() => { if (alive) setQr(""); });
    return () => { alive = false; };
  }, [intent]);
  useEffect(() => {
    if (!intent || intent.status !== "pending") return;
    let alive = true; let timer: ReturnType<typeof setTimeout> | undefined;
    const tick = setInterval(() => setNow(Date.now()), 1000);
    const poll = async () => {
      if (!alive) return;
      try {
        const result = await verify({ data: { intentId: intent.id, txHash: hashRef.current } });
        if (!alive) return;
        if (result.status === "confirmed") { toast.success(t.confirmed); doneRef.current({ error: null }); return; }
        if (result.status === "expired") { setIntent(s => s ? { ...s, status: "expired" } : s); return; }
        setError(result.error ? paymentError(t, result.error) : null);
      } catch { if (alive) setError(t.chain_unavailable); }
      if (alive) timer = setTimeout(() => void poll(), 8000);
    };
    timer = setTimeout(() => void poll(), 8000);
    return () => { alive = false; clearTimeout(timer); clearInterval(tick); };
  }, [intent, verify, t]);
  const copy = async (value: string) => { try { await navigator.clipboard.writeText(value); toast.success(t.copied); } catch { toast.error(t.failed); } };
  const seconds = intent ? Math.max(0, Math.ceil((Date.parse(intent.expires_at) - now) / 1000)) : 0;
  const expired = intent?.status === "expired" || (intent && seconds === 0);
  return <Dialog open onOpenChange={open => { if (!open) onDone({ error: t.close }); }}>
    <DialogContent className="max-w-md max-h-[90dvh] overflow-y-auto" data-testid="crypto-checkout">
      <DialogHeader><DialogTitle>{t.checkout}</DialogTitle><DialogDescription>{title || t.price}</DialogDescription></DialogHeader>
      {loading && <p className="flex items-center gap-2 text-sm text-muted-foreground"><Loader2 className="size-4 animate-spin" />{t.loading}</p>}
      {!loading && wallets.length === 0 && !error && <p>{t.noWallets}</p>}
      {wallets.length > 0 && <div className="flex flex-wrap gap-2">{wallets.map(w => <Button key={w.network} variant={network === w.network ? "default" : "outline"} size="sm" disabled={loading} onClick={() => setNetwork(w.network)}><Coins className="size-4" />{NETWORK_INFO[w.network].label}</Button>)}</div>}
      {!agreed && wallets.length > 0 && <><label className="flex gap-3 text-sm leading-relaxed"><Checkbox checked={checked} onCheckedChange={v => setChecked(v === true)} /><span>{t.agreement}</span></label><Button disabled={!checked || loading} onClick={() => setAgreed(true)}><Check className="size-4" />{t.continue}</Button></>}
      {intent && <div className="space-y-3">
        <div className="flex flex-wrap justify-between gap-2 text-sm"><span>{`$${intent.base_amount_usd.toFixed(2)} / 30 ${lang === "mn" ? "хоног" : lang === "ko" ? "일" : "days"}`}</span><time className="font-mono tabular-nums">{Math.floor(seconds / 60)}:{String(seconds % 60).padStart(2, "0")}</time></div>
        <p className="text-center text-2xl font-semibold tabular-nums">{intent.expected_token_amount} {NETWORK_INFO[intent.network].token}</p>
        {!expired && qr && <img src={qr} alt={`${NETWORK_INFO[intent.network].label} QR`} className="mx-auto size-[200px] rounded-lg" />}
        <p className="break-all font-mono text-xs text-muted-foreground">{intent.recipient_address}</p>
        <div className="grid gap-2 sm:grid-cols-2"><Button variant="outline" disabled={!!expired} onClick={() => void copy(intent.recipient_address)}><Copy className="size-4" />{t.copyAddress}</Button><Button variant="outline" disabled={!!expired} onClick={() => void copy(intent.expected_token_amount)}><Copy className="size-4" />{t.copyAmount}</Button></div>
        <p role="status" className="text-sm">{expired ? t.expiry : t.pending}</p>
        {!expired && <label className="block space-y-2 text-sm"><span>{t.tx}</span><input value={hash} onChange={e => setHash(e.target.value)} className="w-full min-w-0 rounded-lg border border-border bg-muted px-3 py-2 text-base" /></label>}
      </div>}
      {error && <p role="alert" className="text-sm text-destructive">{error}</p>}
      <p className="text-xs text-muted-foreground">{t.note}</p>
    </DialogContent>
  </Dialog>;
}
