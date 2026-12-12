import { isAddress } from "viem";
import { tronAddressHex } from "./crypto-pay";

export const PAYMENT_NETWORKS = ["USDT_TRC20", "USDC_SOL", "SOL", "USDC_BASE", "TON"] as const;
export type PaymentNetwork = (typeof PAYMENT_NETWORKS)[number];
export const INTENT_MS = 15 * 60_000;
export const PASS_MS = 30 * 24 * 60 * 60_000;
export const NETWORK_INFO: Record<PaymentNetwork, { label: string; token: string; decimals: number; contract: string }> = {
  USDT_TRC20: { label: "USDT · Tron TRC-20", token: "USDT", decimals: 6, contract: "TR7NHqjeKQxGTCi8q8ZY4pL8otSzgjLj6t" },
  USDC_SOL: { label: "USDC · Solana", token: "USDC", decimals: 6, contract: "EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v" },
  SOL: { label: "SOL · Solana", token: "SOL", decimals: 9, contract: "native" },
  USDC_BASE: { label: "USDC · Base", token: "USDC", decimals: 6, contract: "0x833589fcd6edb6e08f4c7c32d4f71b54bda02913" },
  TON: { label: "TON · Toncoin", token: "TON", decimals: 9, contract: "native" },
};
export function isPaymentNetwork(value: unknown): value is PaymentNetwork {
  return PAYMENT_NETWORKS.some(n => n === value);
}
const B58 = "123456789ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz";
export function decodeBase58(value: string): Uint8Array | null {
  if (!value || value.length > 100) return null;
  let n = 0n;
  for (const c of value) { const i = B58.indexOf(c); if (i < 0) return null; n = n * 58n + BigInt(i); }
  const bytes: number[] = [];
  while (n) { bytes.unshift(Number(n % 256n)); n /= 256n; }
  for (const c of value) { if (c !== "1") break; bytes.unshift(0); }
  return new Uint8Array(bytes);
}
export function normalizeTonAddress(value: string): string | null {
  if (/^(0|-1):[0-9a-fA-F]{64}$/.test(value)) return value.toLowerCase();
  if (!/^[A-Za-z0-9_+/-]{48}$/.test(value)) return null;
  try {
    const bytes = Uint8Array.from(atob(value.replace(/-/g, "+").replace(/_/g, "/")), c => c.charCodeAt(0));
    if (bytes.length !== 36 || (bytes[0] !== 0x11 && bytes[0] !== 0x51) || (bytes[1] !== 0 && bytes[1] !== 255)) return null;
    let crc = 0;
    for (const b of bytes.slice(0, 34)) { crc ^= b << 8; for (let i = 0; i < 8; i++) crc = ((crc << 1) ^ ((crc & 0x8000) ? 0x1021 : 0)) & 0xffff; }
    if (bytes[34] !== (crc >> 8) || bytes[35] !== (crc & 255)) return null;
    return `${bytes[1] === 255 ? -1 : 0}:${Array.from(bytes.slice(2, 34), b => b.toString(16).padStart(2, "0")).join("")}`;
  } catch { return null; }
}
export function normalizeWallet(network: PaymentNetwork, raw: string): string | null {
  const v = raw.trim();
  if (network === "USDT_TRC20") return tronAddressHex(v) ? v : null;
  if (network === "USDC_BASE") return isAddress(v, { strict: true }) && !/^0x0{40}$/i.test(v) ? v.toLowerCase() : null;
  if (network === "TON") return normalizeTonAddress(v);
  const bytes = decodeBase58(v);
  return bytes?.length === 32 && bytes.some(b => b !== 0) ? v : null;
}
export function normalizePaymentHash(network: PaymentNetwork, raw: string): string | null {
  const v = raw.trim();
  if (network === "SOL" || network === "USDC_SOL") return decodeBase58(v)?.length === 64 ? v : null;
  if (network === "TON" && /^[A-Za-z0-9_+/-]{43}=?$/.test(v)) {
    try { const bytes = Uint8Array.from(atob(v.replace(/-/g, "+").replace(/_/g, "/").padEnd(44, "=")), c => c.charCodeAt(0)); return bytes.length === 32 ? Array.from(bytes, b => b.toString(16).padStart(2, "0")).join("") : null; } catch { return null; }
  }
  const hex = v.replace(/^0x/i, "").toLowerCase();
  return /^[0-9a-f]{64}$/.test(hex) ? (network === "USDC_BASE" ? `0x${hex}` : hex) : null;
}
export function quoteTokenAmount(network: PaymentNetwork, usd: number, spotUsd = 1): string {
  if (!Number.isFinite(usd) || usd <= 0 || !Number.isFinite(spotUsd) || spotUsd <= 0) throw new Error("invalid_price");
  const rate = network === "SOL" || network === "TON" ? spotUsd : 1;
  const amount = Math.ceil((usd / rate) * 10_000) / 10_000;
  if (!Number.isSafeInteger(Math.ceil((usd / rate) * 10_000))) throw new Error("invalid_price");
  return amount.toFixed(4);
}
export function decimalUnits(value: string, decimals: number): bigint {
  if (!/^\d+(\.\d+)?$/.test(value)) throw new Error("invalid_amount");
  const [whole = "0", fraction = ""] = value.split(".");
  if (fraction.length > decimals && /[1-9]/.test(fraction.slice(decimals))) throw new Error("invalid_precision");
  return BigInt(whole) * 10n ** BigInt(decimals) + BigInt(fraction.slice(0, decimals).padEnd(decimals, "0") || "0");
}
export type PaymentEvidence = { hash: string; network: PaymentNetwork; recipient: string; token: string; units: bigint; timestampMs: number; confirmed: boolean; success: boolean };
export type PaymentIntentCheck = { network: PaymentNetwork; recipient_address: string; expected_token_amount: string; created_at: string; expires_at: string };
export function matchesPayment(e: PaymentEvidence, intent: PaymentIntentCheck): boolean {
  const info = NETWORK_INFO[intent.network];
  return e.network === intent.network && e.success && e.confirmed
    && normalizeWallet(e.network, e.recipient) === normalizeWallet(intent.network, intent.recipient_address)
    && normalizeWallet(intent.network, intent.recipient_address) !== null
    && (intent.network === "USDC_BASE" ? e.token.toLowerCase() === info.contract : e.token === info.contract)
    && e.units === decimalUnits(intent.expected_token_amount, info.decimals)
    && e.timestampMs >= Date.parse(intent.created_at) && e.timestampMs <= Date.parse(intent.expires_at);
}
export function extendedPassExpiry(previous: string | null, now: number): string | null {
  if (previous === null) return null; // Preserve legacy lifetime rights.
  return new Date(Math.max(now, Date.parse(previous) || 0) + PASS_MS).toISOString();
}
export function canSetPaidPrice(price: number, enabledWalletCount: number): boolean {
  return Number.isFinite(price) && price >= 0 && (price === 0 || enabledWalletCount > 0);
}
