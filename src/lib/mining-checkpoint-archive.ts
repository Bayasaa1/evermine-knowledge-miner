import { gzipSync, gunzipSync, strToU8, strFromU8 } from "fflate";

/** Lossless compressed checkpoints retain part repairs without duplicate JSONB. */
export function packMiningCheckpoints(results: unknown[]) {
  const bytes = gzipSync(strToU8(JSON.stringify(results)), { level: 1 });
  let binary = "";
  for (const byte of bytes) binary += String.fromCharCode(byte);
  return { encoding: "gzip-base64" as const, data: btoa(binary) };
}

export function unpackMiningCheckpoints(archive: unknown): Record<string, unknown>[] {
  if (!archive || typeof archive !== "object") throw new Error("Saved mining checkpoints are unavailable.");
  const value = archive as Record<string, unknown>;
  if (value["encoding"] !== "gzip-base64" || typeof value["data"] !== "string") throw new Error("Invalid mining checkpoint archive.");
  const bytes = Uint8Array.from(atob(value["data"]), char => char.charCodeAt(0));
  const results: unknown = JSON.parse(strFromU8(gunzipSync(bytes)));
  if (!Array.isArray(results) || results.some(result => !result || typeof result !== "object" || Array.isArray(result))) throw new Error("Invalid mining checkpoints.");
  return results as Record<string, unknown>[];
}