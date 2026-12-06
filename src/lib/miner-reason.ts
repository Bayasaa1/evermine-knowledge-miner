/**
 * Stage 2 of the two-stage mining pipeline: the understanding pass.
 *
 * Stage 1 (sight and sound) always runs on the built-in Gemini engine and
 * produces the raw senses as text — transcript, face/movement descriptions,
 * emotion readings, voice segments. Stage 2 hands that material to the AI
 * the creator picked in step 3, which thinks over it and contributes extra
 * topics, beliefs, skills and knowledge. Text-only AIs like Groq therefore
 * never touch the footage — they reason over what Gemini saw using the creator's key.
 *
 * Team mode (knowledge/sales): 2–3 thinking AIs each analyze the same
 * material independently, then their answers are merged — the union is kept
 * with case-insensitive dedupe, so agreements reinforce and unique findings
 * survive. A member that fails (bad key, rate limit) is skipped, never fatal.
 */
import type { ChunkResult } from "./gemini";

export type ThinkerReport = {
  id: string;
  label: string;
  status: "ok" | "skipped" | "failed";
  detail: string;
};

/** Deprecated compatibility entry: enrichment now belongs to canonical jobs. */
export async function runUnderstandingPass(
  mined: ChunkResult,
  category: string,
  signal?: AbortSignal,
): Promise<{ result: ChunkResult; reports: ThinkerReport[] }> {
  void category;
  void signal;
  return { result: mined, reports: [] };
}
