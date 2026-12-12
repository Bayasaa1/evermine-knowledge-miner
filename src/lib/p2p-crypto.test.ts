import { test } from "node:test";
import assert from "node:assert/strict";
import { PAYMENT_NETWORKS, NETWORK_INFO, INTENT_MS, PASS_MS, normalizeWallet, normalizePaymentHash, decimalUnits, quoteTokenAmount, matchesPayment, extendedPassExpiry, canSetPaidPrice, type PaymentEvidence } from "./p2p-crypto";
import { solanaEvidence, tonEvidence, liveSpotUsd } from "./p2p-crypto.server";
import { splitRevenue } from "./subscription";
const solWallet = "EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v";
const wallet = "0x" + "a".repeat(40);
const start = Date.parse("2026-12-12T00:00:00Z");
const intent = { network: "USDC_BASE" as const, recipient_address: wallet, expected_token_amount: "5.0001", created_at: new Date(start).toISOString(), expires_at: new Date(start + INTENT_MS).toISOString() };
const evidence: PaymentEvidence = { hash: "0x" + "1".repeat(64), network: "USDC_BASE", recipient: wallet, token: NETWORK_INFO.USDC_BASE.contract, units: 5_000_100n, timestampMs: start + 60_000, confirmed: true, success: true };
test("only the five requested networks are supported", () => assert.deepEqual(PAYMENT_NETWORKS, ["USDT_TRC20", "USDC_SOL", "SOL", "USDC_BASE", "TON"]));
test("each network validates its wallet format and rejects other-network addresses", () => {
  assert.equal(normalizeWallet("USDT_TRC20", "TR7NHqjeKQxGTCi8q8ZY4pL8otSzgjLj6t"), "TR7NHqjeKQxGTCi8q8ZY4pL8otSzgjLj6t");
  assert.equal(normalizeWallet("USDT_TRC20", "TR7NHqjeKQxGTCi8q8ZY4pL8otSzgjLj6u"), null);
  assert.equal(normalizeWallet("USDC_BASE", wallet), wallet);
  assert.equal(normalizeWallet("USDC_BASE", "0x" + "0".repeat(40)), null);
  for (const network of ["USDC_SOL", "SOL"] as const) { assert.equal(normalizeWallet(network, solWallet), solWallet); assert.equal(normalizeWallet(network, wallet), null); }
  assert.equal(normalizeWallet("TON", "0:" + "a".repeat(64)), "0:" + "a".repeat(64));
  assert.equal(normalizeWallet("TON", "EQ" + "a".repeat(46)), null);
  assert.equal(normalizeWallet("TON", "2:" + "a".repeat(64)), null);
});
test("positive prices require at least one enabled wallet; zero remains free", () => { assert.equal(canSetPaidPrice(5, 0), false); assert.equal(canSetPaidPrice(5, 1), true); assert.equal(canSetPaidPrice(0, 0), true); assert.equal(canSetPaidPrice(-1, 1), false); });
test("USDT and USDC use 1:1 USD pricing and SOL/TON use supplied spot rates", () => { for (const network of ["USDT_TRC20", "USDC_SOL", "USDC_BASE"] as const) assert.equal(quoteTokenAmount(network, 5, 100), "5.0000"); assert.equal(quoteTokenAmount("SOL", 5, 100), "0.0500"); assert.equal(quoteTokenAmount("TON", 5, 2), "2.5000"); assert.throws(() => quoteTokenAmount("SOL", 5, 0)); });
test("SOL/TON rates are fetched live and stale quotes fail closed", async () => {
  const original = globalThis.fetch;
  try {
    const urls: string[] = [];
    globalThis.fetch = async (input) => { urls.push(String(input)); return Response.json({ solana: { usd: 100, last_updated_at: Math.floor(Date.now()/1000) }, 'the-open-network': { usd: 2, last_updated_at: Math.floor(Date.now()/1000) } }); };
    assert.equal(await liveSpotUsd("SOL"), 100); assert.equal(await liveSpotUsd("TON"), 2); assert.ok(urls[0]?.includes("ids=solana")); assert.ok(urls[1]?.includes("ids=the-open-network"));
    globalThis.fetch = async () => Response.json({ solana: { usd: 100, last_updated_at: 1 } });
    await assert.rejects(liveSpotUsd("SOL"), /rate_unavailable/);
  } finally { globalThis.fetch = original; }
});
test("payment must match exact fingerprint, correct token, recipient, network and success", () => { assert.equal(matchesPayment(evidence, intent), true); for (const patch of [{ units: 5_000_000n }, { units: 5_000_200n }, { token: "fake" }, { recipient: "0x" + "b".repeat(40) }, { network: "SOL" as const }, { confirmed: false }, { success: false }]) assert.equal(matchesPayment({ ...evidence, ...patch }, intent), false); });
test("15-minute payment window rejects both early and late transfers", () => { assert.equal(INTENT_MS, 900_000); assert.equal(matchesPayment({ ...evidence, timestampMs: start - 1 }, intent), false); assert.equal(matchesPayment({ ...evidence, timestampMs: start + 900_001 }, intent), false); });
test("renewals add exactly 30 days to unexpired access and preserve lifetime purchases", () => { assert.equal(PASS_MS, 2_592_000_000); assert.equal(extendedPassExpiry(new Date(start + 86400000).toISOString(), start), new Date(start + 31*86400000).toISOString()); assert.equal(extendedPassExpiry(new Date(start-1).toISOString(),start),new Date(start+30*86400000).toISOString()); assert.equal(extendedPassExpiry(null, start), null); });
test("exact token unit conversion does not accept rounded or extra precision", () => { assert.equal(decimalUnits("5.0001",6),5_000_100n); assert.equal(decimalUnits("0.0501",9),50_100_000n); assert.throws(()=>decimalUnits("5.0000001",6)); });
test("canonical transaction hashes preserve Solana case and normalize EVM/TON hex", () => { assert.equal(normalizePaymentHash("USDC_BASE", "0x"+"A".repeat(64)),"0x"+"a".repeat(64)); assert.equal(normalizePaymentHash("TON", "A".repeat(64)),"a".repeat(64)); assert.equal(normalizePaymentHash("SOL", "a".repeat(64)),null); });
test("Evermind takes zero commission from a 5 USD subscription", () => assert.deepEqual(splitRevenue(5), { gross: 5, commission: 0, net: 5 }));
test("Solana USDC checks token account owner, mint and actual parsed transfer", () => {
  const transaction = { blockTime: start/1000+60, transaction: { message: { accountKeys: [{ pubkey: "token-account" }], instructions: [{ program: "spl-token", parsed: { type: "transferChecked", info: { destination: "token-account", mint: NETWORK_INFO.USDC_SOL.contract, tokenAmount: { amount: "5000100" } } } }] } }, meta: { err: null, postTokenBalances: [{ accountIndex: 0, mint: NETWORK_INFO.USDC_SOL.contract, owner: solWallet }] } };
  assert.equal(solanaEvidence(transaction, "signature", "USDC_SOL", solWallet)[0]?.units,5_000_100n);
  assert.deepEqual(solanaEvidence(transaction, "signature", "USDC_SOL", "another-wallet"), []);
  assert.deepEqual(solanaEvidence({ ...transaction, meta: { ...transaction.meta, err: "failed" } },"signature","USDC_SOL",solWallet),[]);
});
test("TON bounced, failed and unsafe-value transfers never pay", () => { const transaction = { hash: "a".repeat(64), utime: start/1000, success: true, in_msg: { destination: { address: "0:"+"b".repeat(64) }, value: "2500100000" } }; assert.equal(tonEvidence(transaction)?.units,2_500_100_000n); assert.equal(tonEvidence({...transaction, success:false}),null); assert.equal(tonEvidence({...transaction,in_msg:{...transaction.in_msg,bounced:true}}),null); assert.equal(tonEvidence({...transaction,in_msg:{...transaction.in_msg,value:Number.MAX_SAFE_INTEGER+1}}),null); });
