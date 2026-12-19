import { useCallback, useEffect, useRef, useState } from "react";
import { Link } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import { Wallet, Save, RotateCw, Loader2, Plus } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Switch } from "@/components/ui/switch";
import { useAuth } from "@/hooks/use-auth";
import { pickCopy, type Lang } from "@/lib/i18n";
import { cryptoPaymentCopy, paymentError } from "@/lib/crypto-payment-copy";
import { PAYMENT_NETWORKS, NETWORK_INFO, normalizeWallet, canSetPaidPrice, type PaymentNetwork } from "@/lib/p2p-crypto";
import { listCreatorWallets, saveCreatorWallet, listMyCryptoSubscriptions, listMonetizationTargets, saveCryptoPrice, type PaymentTarget } from "@/lib/p2p-payments.functions";
import { openCheckout } from "@/lib/purchases";

type WalletDraft = { address: string; enabled: boolean };
export function PayoutWallets({ lang }: { lang: Lang }) {
  const t = pickCopy(cryptoPaymentCopy, lang);
  const { userId } = useAuth();
  const list = useServerFn(listCreatorWallets); const save = useServerFn(saveCreatorWallet);
  const [drafts, setDrafts] = useState<Partial<Record<PaymentNetwork, WalletDraft>>>({});
  const [busy, setBusy] = useState<PaymentNetwork | null>(null); const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  useEffect(() => {
    let alive = true; setDrafts({}); setLoading(true); setError("");
    if (!userId) { setLoading(false); return; }
    void list().then(rows => { if (alive) setDrafts(Object.fromEntries(rows.map(r => [r.network, { address: r.wallet_address, enabled: r.is_enabled }]))); })
      .catch(e => { if (alive) setError(paymentError(t, e)); }).finally(() => { if (alive) setLoading(false); });
    return () => { alive = false; };
  }, [userId, list, t]);
  const update = (network: PaymentNetwork, patch: Partial<WalletDraft>) => setDrafts(old => ({ ...old, [network]: { address: old[network]?.address ?? "", enabled: old[network]?.enabled ?? false, ...patch } }));
  const persist = async (network: PaymentNetwork) => {
    const draft = drafts[network];
    if (!draft || !normalizeWallet(network, draft.address)) { toast.error(t.invalid_wallet); return; }
    setBusy(network);
    try { await save({ data: { network, address: draft.address, enabled: draft.enabled } }); toast.success(t.saved); }
    catch (e) { toast.error(paymentError(t, e)); } finally { setBusy(null); }
  };
  if (!userId) return <p className="text-sm text-muted-foreground">{t.signIn}</p>;
  return <section className="space-y-4" data-testid="payout-wallets"><h2 className="flex items-center gap-2 text-lg font-semibold"><Wallet className="size-5" />{t.wallets}</h2><p className="text-sm text-muted-foreground">{t.note}</p>
    {loading ? <Loader2 className="size-5 animate-spin" /> : PAYMENT_NETWORKS.map(network => {
      const draft = drafts[network] ?? { address: "", enabled: false };
      return <div key={network} className="space-y-2 border-b border-border pb-4"><div className="flex items-center justify-between gap-3"><label htmlFor={`wallet-${network}`} className="text-sm font-semibold">{NETWORK_INFO[network].label}</label><Switch aria-label={`${NETWORK_INFO[network].label} ${t.enabled}`} checked={draft.enabled} onCheckedChange={enabled => update(network, { enabled })} /></div><div className="flex items-center gap-2"><input id={`wallet-${network}`} aria-label={`${NETWORK_INFO[network].label} ${t.address}`} value={draft.address} onChange={e => update(network, { address: e.target.value })} autoComplete="off" spellCheck={false} className="min-w-0 flex-1 rounded-lg border border-border bg-muted px-3 py-2 text-base" /><Button aria-label={`${t.save} ${NETWORK_INFO[network].label}`} variant="outline" disabled={busy !== null} onClick={() => void persist(network)}>{busy === network ? <Loader2 className="size-4 animate-spin" /> : <Save className="size-4" />}{t.save}</Button></div></div>;
    })}
    {error && <p role="alert" className="text-sm text-destructive">{error}</p>}
  </section>;
}
export function MyCryptoSubscriptions({ lang }: { lang: Lang }) {
  const t = pickCopy(cryptoPaymentCopy, lang); const { userId } = useAuth(); const list = useServerFn(listMyCryptoSubscriptions);
  const generation = useRef(0);
  const [rows, setRows] = useState<Awaited<ReturnType<typeof listMyCryptoSubscriptions>>['rows']>([]);
  const [offset, setOffset] = useState(0); const [more, setMore] = useState(false); const [busy, setBusy] = useState(false); const [error, setError] = useState("");
  const refresh = useCallback(async (offset: number) => { const ticket = ++generation.current; setBusy(true); try { const r = await list({ data: { offset } }); if (ticket !== generation.current) return; setRows(old => offset ? [...old, ...r.rows] : r.rows); setMore(r.hasMore); setOffset(offset); setError(""); } catch(e) { if (ticket === generation.current) setError(paymentError(t, e)); } finally { if (ticket === generation.current) setBusy(false); } }, [list, t]);
  useEffect(() => { setRows([]); if (userId) void refresh(0); return () => { generation.current++; }; }, [userId, refresh]);
  const renew = async (target_type: string, target_id: string) => { const r = await openCheckout({ mindId: `${target_type}:${target_id}`, category: "knowledge", plan: "month" }); if (!r.error) await refresh(0); };
  if (!userId) return null;
  return <section className="space-y-4 border-t border-border pt-6" data-testid="crypto-subscriptions"><h2 className="text-lg font-semibold">{t.subscriptions}</h2>{rows.map(row => {
    const remaining = row.expires_at ? Math.max(0, Math.ceil((Date.parse(row.expires_at) - Date.now()) / 86400000)) : null;
    return <div key={row.id} className="flex items-center justify-between gap-3 border-b border-border pb-3"><div className="min-w-0"><p className="break-words font-medium">{row.title}</p><p className="text-xs text-muted-foreground">{remaining === null ? t.lifetime : remaining > 0 ? `${t.active} · ${remaining} ${t.days}` : t.expired}</p></div>{remaining !== null && <Button variant="outline" size="sm" onClick={() => void renew(row.target_type, row.target_id)}><RotateCw className="size-4" />{t.renew}</Button>}</div>;
  })}{!busy && !rows.length && <p className="text-sm text-muted-foreground">{t.none}</p>}{busy && <Loader2 className="size-4 animate-spin" />}{more && <Button variant="outline" disabled={busy} onClick={() => void refresh(offset + 24)}><Plus className="size-4" />{t.more}</Button>}{error && <p role="alert" className="text-sm text-destructive">{error}</p>}</section>;
}
export function CryptoPaymentSettings({ lang }: { lang: Lang }) { return <div className="space-y-6 py-4"><PayoutWallets lang={lang} /><MyCryptoSubscriptions lang={lang} /></div>; }
export function CreatorCryptoPricing({ lang, target, onSaved }: { lang: Lang; target?: PaymentTarget; onSaved?: () => void }) {
  const t = pickCopy(cryptoPaymentCopy, lang); const { userId } = useAuth();
  const list = useServerFn(listMonetizationTargets); const wallets = useServerFn(listCreatorWallets); const save = useServerFn(saveCryptoPrice);
  const generation = useRef(0);
  const [loading, setLoading] = useState(true);
  const [targets, setTargets] = useState<PaymentTarget[]>([]); const [selected, setSelected] = useState(""); const [price, setPrice] = useState("0"); const [count, setCount] = useState(0); const [busy, setBusy] = useState(false); const [required, setRequired] = useState(false); const [more, setMore] = useState(false); const [offset, setOffset] = useState(0);
  const load = useCallback(async (offset: number) => { try { const ticket = ++generation.current; const [result, ws] = await Promise.all([target ? Promise.resolve({ targets: [target], hasMore: false }) : list({ data: { offset } }), wallets()]); if (ticket !== generation.current) return; setTargets(old => offset ? [...old, ...result.targets] : result.targets); if (target) { setSelected(`${target.type}:${target.id}`); setPrice(String(target.price)); } setMore(result.hasMore); setOffset(offset); setCount(ws.filter(w => w.is_enabled && normalizeWallet(w.network, w.wallet_address)).length); setLoading(false); } catch (e) { setLoading(false); toast.error(paymentError(t, e)); } }, [list, wallets, t, target?.id, target?.type, target?.price]);
  useEffect(() => { setTargets([]); setSelected(""); setCount(0); setLoading(true); if (userId) void load(0); return () => { generation.current++; }; }, [userId, load]);
  const persist = async () => {
    const value = Number(price);
    if (!selected || !canSetPaidPrice(value, count)) { setRequired(value > 0 && count === 0); toast.error(value > 0 && count === 0 ? t.walletRequired : t.failed); return; }
    setBusy(true);
    try { await save({ data: { mindId: selected, price: value } }); setTargets(old => old.map(target => `${target.type}:${target.id}` === selected ? { ...target, price: value } : target)); toast.success(t.priceSaved); setRequired(false); onSaved?.(); } catch(e) { if (e instanceof Error && e.message.includes("payout_wallet_required")) setRequired(true); toast.error(paymentError(t, e)); } finally { setBusy(false); }
  };
  return <section className="space-y-4 border-t border-border py-6"><h2 className="text-lg font-semibold">{t.pricing}</h2>{!userId ? <p>{t.signIn}</p> : <><label className="block space-y-2 text-sm"><span>{t.target}</span><select value={selected} onChange={e => { setSelected(e.target.value); setPrice(String(targets.find(r => `${r.type}:${r.id}` === e.target.value)?.price ?? 0)); }} className="w-full min-w-0 rounded-lg border border-border bg-muted px-3 py-2 text-base"><option value="">{t.choose}</option>{targets.map(r => <option key={`${r.type}:${r.id}`} value={`${r.type}:${r.id}`}>{r.title}</option>)}</select></label>{more && <Button variant="outline" onClick={() => void load(offset + 24)}>{t.more}</Button>}<label className="block space-y-2 text-sm"><span>{t.price}</span><input type="number" inputMode="decimal" min="0" step="0.01" disabled={loading} value={price} onChange={e => { setPrice(e.target.value); setRequired(Number(e.target.value) > 0 && count === 0); }} className="w-full rounded-lg border border-border bg-muted px-3 py-2 text-base" /></label>{(required || count === 0) && <div className="space-y-2"><p className="text-sm text-muted-foreground">{t.walletRequired}</p><Button variant="outline" asChild><Link to="/settings" search={{ panel: "earnings" }}><Wallet className="size-4" />{t.addWallet}</Link></Button></div>}<Button disabled={loading || busy || !selected || !canSetPaidPrice(Number(price), count)} onClick={() => void persist()}><Save className="size-4" />{t.save}</Button><p className="text-xs text-muted-foreground">{t.note}</p></>}</section>;
}
