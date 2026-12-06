export const MAX_JOBS_PER_RUN = 5;
export type MiningClaim = { id: string; updated_at: string };

/** Await every independent user's checkpoint; one failure never cancels peers. */
export function runMiningBatch<T>(claims: MiningClaim[], process: (claim: MiningClaim) => Promise<T>) {
  return Promise.allSettled(claims.slice(0, MAX_JOBS_PER_RUN).map(process));
}