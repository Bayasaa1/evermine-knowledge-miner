import { createServerFn } from "@tanstack/react-start";
import { getRequest } from "@tanstack/react-start/server";
import { createClient } from "@supabase/supabase-js";
import type { Database } from "@/integrations/supabase/types";
import type { SocialKind, SocialPage } from "@/lib/social-page";

export const readSocialPage = createServerFn({ method: "GET" })
  .inputValidator((input: { kind: SocialKind; key: string; offset?: number }) => input)
  .handler(async ({ data }): Promise<SocialPage | null> => {
    const key = process.env['SUPABASE_PUBLISHABLE_KEY']!;
    const incomingAuth = getRequest().headers.get("Authorization");
    const client = createClient<Database>(process.env['SUPABASE_URL']!, key, {
      auth: { persistSession: false, autoRefreshToken: false },
      global: { fetch: (input, init) => {
        const headers = new Headers(init?.headers);
        if (key.startsWith("sb_") && headers.get("Authorization") === `Bearer ${key}`) headers.delete("Authorization");
        if (incomingAuth) headers.set("Authorization", incomingAuth);
        headers.set("apikey", key);
        return fetch(input, { ...init, headers });
      } },
    });
    const { data: page, error } = await client.rpc("get_social_page_batch", { _kind: data.kind, _key: data.key, _offset: Math.max(0, Math.floor(data.offset ?? 0)) });
    if (error) throw new Error(error.message);
    return (page as SocialPage | null) ?? null;
  });
