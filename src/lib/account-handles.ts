import { supabase } from "@/integrations/supabase/client";

type HandleRow = { id: string; username: string };

/** Public usernames for already-known account IDs; no other profile fields cross RLS. */
export async function loadAccountHandles(
  ids: string[],
  signal?: AbortSignal,
): Promise<Map<string, string>> {
  const unique = [...new Set(ids.filter((id) => /^[\da-f-]{36}$/i.test(id)))];
  const out = new Map<string, string>();
  for (let start = 0; start < unique.length; start += 100) {
    if (signal?.aborted) throw signal.reason;
    const request = supabase.rpc("get_public_account_handles", {
      _ids: unique.slice(start, start + 100),
    });
    if (signal) request.abortSignal(signal);
    const { data, error } = await request;
    if (error) throw error;
    for (const row of (Array.isArray(data) ? data : []) as HandleRow[]) {
      if (row && typeof row.id === "string" && typeof row.username === "string")
        out.set(row.id, row.username);
    }
  }
  return out;
}
