import { supabase } from "@/integrations/supabase/client";
import { imageCandidates, type ImageKind } from "./avatar-image";

/** One scalar, photo-only lookup; the database enforces public/owner visibility without widening table RLS. */
export async function loadAvatarImages(kind: ImageKind, id: string): Promise<string[]> {
  if (kind === "room" || kind === "video" || !/^[\da-f]{8}-[\da-f]{4}-[\da-f]{4}-[\da-f]{4}-[\da-f]{12}$/i.test(id)) return [];
  const { data, error } = await supabase.rpc("get_entity_photo_urls", { _kind: kind, _id: id });
  if (error) throw error;
  return [...new Set((data ?? []).flatMap((url) => imageCandidates(kind, url)))];
}