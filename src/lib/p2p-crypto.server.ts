import { NETWORK_INFO, normalizePaymentHash, normalizeWallet, matchesPayment, type PaymentNetwork, type PaymentEvidence, type PaymentIntentCheck } from "./p2p-crypto";

// Fixed public endpoints only. A creator supplies an address, never an endpoint or signing key.
const SOL_RPC = "https://api.mainnet-beta.solana.com";
const BASE_RPC = "https://base-rpc.publicnode.com";
async function json<T>(url: string, init?: RequestInit): Promise<T> {
  const response = await fetch(url, { ...init, signal: AbortSignal.timeout(7000) });
  if (!response.ok) throw new Error(`chain_unavailable:${response.status}`);
  return await response.json() as T;
}
async function rpc<T>(endpoint: string, method: string, params: unknown[]): Promise<T> {
  const data = await json<{ result: T; error?: unknown }>(endpoint, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ jsonrpc: "2.0", id: 1, method, params }) });
  if (data.error) throw new Error("chain_unavailable");
  return data.result;
}
export async function liveSpotUsd(network: PaymentNetwork): Promise<number> {
  if (network !== "SOL" && network !== "TON") return 1;
  const id = network === "SOL" ? "solana" : "the-open-network";
  const quotes = await json<Record<string, { usd?: number; last_updated_at?: number }>>(`https://api.coingecko.com/api/v3/simple/price?ids=${id}&vs_currencies=usd&include_last_updated_at=true`);
  const quote = quotes[id];
  if (!quote?.usd || !Number.isFinite(quote.usd) || quote.usd <= 0 || !quote.last_updated_at || Math.abs(Date.now() - quote.last_updated_at * 1000) > 5 * 60_000) throw new Error("rate_unavailable");
  return quote.usd;
}
const TRANSFER_TOPIC = "0xddf252ad1be2c89b69c2b068fc378daa952ba7f163c4a11628f55a4df523b3ef";
type EvmLog = { address: string; topics: string[]; data: string; transactionHash: string; blockNumber: string; removed?: boolean };
export function parseHexBigInt(raw: unknown): bigint | null {
  return typeof raw === "string" && /^0x[0-9a-f]+$/i.test(raw) ? BigInt(raw) : null;
}

export async function baseEvidence(intent: Pick<PaymentIntentCheck, "recipient_address">, hash: string | null, request = rpc): Promise<PaymentEvidence[]> {
  const chain = await request<string>(BASE_RPC, "eth_chainId", []);
  if (BigInt(chain) !== 8453n) throw new Error("wrong_chain");
  const safe = await request<{ number: string }>(BASE_RPC, "eth_getBlockByNumber", ["safe", false]);
  const head = BigInt(safe.number);
  let logs: EvmLog[];
  if (hash) {
    const receipt = await request<{ status: string; blockNumber: string; logs: EvmLog[] } | null>(BASE_RPC, "eth_getTransactionReceipt", [hash]);
    if (!receipt || receipt.status !== "0x1" || (parseHexBigInt(receipt.blockNumber) ?? (head + 1n)) > head) return [];
    logs = receipt.logs;
  } else {
    const latest = BigInt(await request<string>(BASE_RPC, "eth_blockNumber", []));
    const from = latest > 700n ? latest - 700n : 0n;
    if (from > head) return [];
    logs = await request<EvmLog[]>(BASE_RPC, "eth_getLogs", [{ fromBlock: `0x${from.toString(16)}`, toBlock: safe.number, address: NETWORK_INFO.USDC_BASE.contract, topics: [TRANSFER_TOPIC, null, `0x${intent.recipient_address.slice(2).padStart(64, "0")}`] }]);
  }
  const result: PaymentEvidence[] = [];
  for (const log of logs) {
    const units = parseHexBigInt(log?.data);
    const height = parseHexBigInt(log?.blockNumber);
    if (units === null || height === null || height > head) continue;
    const dest = log.topics?.[2];
    if (typeof log.address !== "string" || typeof log.transactionHash !== "string" || typeof dest !== "string" || typeof log.topics?.[0] !== "string") continue;
    if (log.removed || log.address.toLowerCase() !== NETWORK_INFO.USDC_BASE.contract || log.topics[0]?.toLowerCase() !== TRANSFER_TOPIC || !dest) continue;
    const recipient = `0x${dest.slice(-40)}`;
    if (recipient.toLowerCase() !== intent.recipient_address.toLowerCase()) continue;
    const block = await request<{ timestamp: string }>(BASE_RPC, "eth_getBlockByNumber", [log.blockNumber, false]);
    const timestamp = parseHexBigInt(block?.timestamp);
    if (timestamp === null) continue;
    result.push({ hash: log.transactionHash.toLowerCase(), network: "USDC_BASE", recipient, token: log.address.toLowerCase(), units, timestampMs: Number(timestamp) * 1000, confirmed: true, success: true });
  }
  return result;
}
type SolInstruction = { program?: string; parsed?: { type?: string; info?: { destination?: string; lamports?: number | string; mint?: string; amount?: string; tokenAmount?: { amount: string } } } };
type SolTransaction = { blockTime: number | null; transaction: { message: { accountKeys: { pubkey: string }[]; instructions: SolInstruction[] } }; meta: { err: unknown; innerInstructions?: { instructions: SolInstruction[] }[]; postTokenBalances?: { accountIndex: number; mint: string; owner?: string }[]; preTokenBalances?: { accountIndex: number; mint: string; owner?: string }[] } | null };
export function solanaEvidence(transaction: SolTransaction, hash: string, network: "SOL" | "USDC_SOL", wallet: string): PaymentEvidence[] {
  if (!transaction.meta || transaction.meta.err || !transaction.blockTime) return [];
  const instructions = [...transaction.transaction.message.instructions, ...(transaction.meta.innerInstructions ?? []).flatMap(v => v.instructions)];
  const accounts = transaction.transaction.message.accountKeys;
  const destinations = new Set([...(transaction.meta.postTokenBalances ?? []), ...(transaction.meta.preTokenBalances ?? [])]
    .filter(b => b.owner === wallet && b.mint === NETWORK_INFO.USDC_SOL.contract).map(b => accounts[b.accountIndex]?.pubkey).filter((v): v is string => !!v));
  const result: PaymentEvidence[] = [];
  for (const instruction of instructions) {
    const parsed = instruction.parsed; const info = parsed?.info;
    if (!info?.destination || (parsed?.type !== "transfer" && parsed?.type !== "transferChecked")) continue;
    let units: bigint;
    if (network === "SOL") {
      if (instruction.program !== "system" || info.destination !== wallet || info.lamports === undefined) continue;
      units = BigInt(info.lamports);
    } else {
      if (instruction.program !== "spl-token" || !destinations.has(info.destination) || (info.mint && info.mint !== NETWORK_INFO.USDC_SOL.contract)) continue;
      const amount = info.tokenAmount?.amount ?? info.amount;
      if (!amount) continue;
      units = BigInt(amount);
    }
    result.push({ hash, network, recipient: wallet, token: NETWORK_INFO[network].contract, units, timestampMs: transaction.blockTime * 1000, confirmed: true, success: true });
  }
  return result;
}
async function solEvidence(intent: PaymentIntentCheck, hash: string | null): Promise<PaymentEvidence[]> {
  const network = intent.network === "SOL" ? "SOL" : "USDC_SOL";
  const hashes = hash ? [hash] : [];
  if (!hash) {
    let addresses = [intent.recipient_address];
    if (network === "USDC_SOL") {
      const tokens = await rpc<{ value: { pubkey: string }[] }>(SOL_RPC, "getTokenAccountsByOwner", [intent.recipient_address, { mint: NETWORK_INFO.USDC_SOL.contract }, { encoding: "jsonParsed", commitment: "finalized" }]);
      addresses = tokens.value.map(a => a.pubkey);
    }
    for (const address of addresses) {
      const signatures = await rpc<{ signature: string; blockTime: number | null; err: unknown }[]>(SOL_RPC, "getSignaturesForAddress", [address, { limit: 100, commitment: "finalized" }]);
      hashes.push(...signatures.filter(s => !s.err && s.blockTime && s.blockTime * 1000 >= Date.parse(intent.created_at) && s.blockTime * 1000 <= Date.parse(intent.expires_at)).map(s => s.signature));
    }
  }
  for (const signature of new Set(hashes)) {
    const transaction = await rpc<SolTransaction | null>(SOL_RPC, "getTransaction", [signature, { encoding: "jsonParsed", commitment: "finalized", maxSupportedTransactionVersion: 0 }]);
    if (!transaction) continue;
    const evidence = solanaEvidence(transaction, signature, network, intent.recipient_address);
    const match = evidence.find(e => matchesPayment(e, intent));
    if (match) return [match];
  }
  return [];
}
async function tronEvidence(intent: PaymentIntentCheck, hash: string | null): Promise<PaymentEvidence[]> {
  const params = new URLSearchParams({ only_to: "true", only_confirmed: "true", limit: "200", contract_address: NETWORK_INFO.USDT_TRC20.contract, min_timestamp: String(Date.parse(intent.created_at)), max_timestamp: String(Date.parse(intent.expires_at)) });
  const rows = await json<{ data?: { transaction_id: string; to: string; value: string; block_timestamp: number; token_info?: { address?: string; decimals?: number } }[] }>(`https://api.trongrid.io/v1/accounts/${encodeURIComponent(intent.recipient_address)}/transactions/trc20?${params}`);
  for (const row of rows.data ?? []) {
    if (hash && row.transaction_id.toLowerCase() !== hash) continue;
    if (row.token_info?.decimals !== 6) continue;
    const evidence: PaymentEvidence = { hash: row.transaction_id.toLowerCase(), network: "USDT_TRC20", recipient: row.to, token: row.token_info.address ?? "", units: BigInt(row.value), timestampMs: row.block_timestamp, confirmed: true, success: true };
    if (!matchesPayment(evidence, intent)) continue;
    const receipt = await json<{ receipt?: { result?: string }; blockNumber?: number; result?: string }>("https://api.trongrid.io/walletsolidity/gettransactioninfobyid", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ value: row.transaction_id }) });
    if (receipt.blockNumber && receipt.receipt?.result === "SUCCESS" && receipt.result !== "FAILED") return [evidence];
  }
  return [];
}
type TonTransaction = { hash: string; utime: number; success: boolean; aborted?: boolean; in_msg?: { destination?: { address: string }; value?: number | string; bounced?: boolean } };
export function tonEvidence(transaction: TonTransaction): PaymentEvidence | null {
  const message = transaction.in_msg;
  if (!transaction.success || transaction.aborted || message?.bounced || !message?.destination?.address || message.value === undefined) return null;
  // TonAPI exposes nanotons as a JSON integer. Reject unsafe integers rather than rounding a payment.
  if (typeof message.value === "number" && !Number.isSafeInteger(message.value)) return null;
  const hash = normalizePaymentHash("TON", transaction.hash);
  if (!hash) return null;
  return { hash, network: "TON", recipient: message.destination.address, token: "native", units: BigInt(message.value), timestampMs: transaction.utime * 1000, confirmed: true, success: true };
}
async function tonEvidenceList(intent: PaymentIntentCheck, hash: string | null): Promise<PaymentEvidence[]> {
  const rows = await json<{ transactions: TonTransaction[] }>(`https://tonapi.io/v2/blockchain/accounts/${encodeURIComponent(intent.recipient_address)}/transactions?limit=100&after_lt=0`);
  return rows.transactions.map(tonEvidence).filter((e): e is PaymentEvidence => !!e && (!hash || e.hash === hash));
}
export async function findPayment(intent: PaymentIntentCheck, hash: string | null): Promise<PaymentEvidence | null> {
  if (!normalizeWallet(intent.network, intent.recipient_address)) throw new Error("invalid_wallet");
  const evidence = intent.network === "USDT_TRC20" ? await tronEvidence(intent, hash) : intent.network === "USDC_BASE" ? await baseEvidence(intent, hash) : intent.network === "TON" ? await tonEvidenceList(intent, hash) : await solEvidence(intent, hash);
  return evidence.find(e => matchesPayment(e, intent)) ?? null;
}
