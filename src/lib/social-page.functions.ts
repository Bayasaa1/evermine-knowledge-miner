import { createServerFn } from "@tanstack/react-start";
import { getRequest } from "@tanstack/react-start/server";
import type { SocialKind, SocialPage } from "@/lib/social-page";

export const readSocialPage = createServerFn({ method: "GET" })
  .inputValidator((input: { kind: SocialKind; key: string; offset?: number }) => input)
  .handler(async ({ data }): Promise<SocialPage | null> => {
    const { requestClient } = await import("@/integrations/supabase/request.server");
    const token = /^Bearer (\S+)$/i.exec(getRequest().headers.get("Authorization") ?? "")?.[1];
    const client = requestClient(token);
    const { data: page, error } = await client.rpc("get_social_page_batch", { _kind: data.kind, _key: data.key, _offset: Math.max(0, Math.floor(data.offset ?? 0)) });
    if (error) throw new Error(error.message);
    const result = (page as SocialPage | null) ?? null;
    if (result?.persona) {
      const { data: pricing } = await client.from("creator_personas").select("price,currency").eq("id", result.persona.id).maybeSingle();
      if (pricing) result.persona = { ...result.persona, price: Number(pricing.price), currency: pricing.currency };
    }
    return result;
  });
