import { supabase } from "@/integrations/supabase/client";
import { photoDimensions, validPhoto } from "./avatar-image";

export type PhotoTarget = { kind: "user" | "project" | "persona"; id: string };
export type PhotoErrorCode = "invalid" | "decode" | "signin" | "storage" | "save";
export class PhotoError extends Error {
  constructor(public code: PhotoErrorCode) { super(code); }
}

export async function compressPhoto(file: File): Promise<Blob> {
  if (!validPhoto(file)) throw new PhotoError("invalid");
  const source = URL.createObjectURL(file);
  try {
    const image = new Image();
    image.src = source;
    await image.decode().catch(() => { throw new PhotoError("decode"); });
    const canvas = document.createElement("canvas");
    const size = photoDimensions(image.naturalWidth, image.naturalHeight);
    canvas.width = size.width; canvas.height = size.height;
    const context = canvas.getContext("2d");
    if (!context) throw new PhotoError("decode");
    context.drawImage(image, 0, 0, size.width, size.height);
    const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, "image/webp", 0.85));
    if (!blob || !["image/webp", "image/jpeg", "image/png"].includes(blob.type)) throw new PhotoError("decode");
    return blob;
  } finally { URL.revokeObjectURL(source); }
}

async function signedInOwner() {
  const { data, error } = await supabase.auth.getUser();
  if (error || !data.user) throw new PhotoError("signin");
  return data.user.id;
}

async function currentPhoto(target: PhotoTarget, owner: string) {
  const result = target.kind === "user"
    ? await supabase.from("profiles").select("avatar_url").eq("id", target.id).eq("id", owner).single()
    : target.kind === "project"
      ? await supabase.from("projects").select("cover_url").eq("id", target.id).eq("user_id", owner).single()
      : await supabase.from("creator_personas").select("avatar_url").eq("id", target.id).eq("user_id", owner).single();
  if (result.error || !result.data) throw new PhotoError("save");
  return "cover_url" in result.data ? result.data.cover_url : result.data.avatar_url;
}

async function writePhoto(target: PhotoTarget, owner: string, url: string | null, expected: string | null) {
  if (await signedInOwner() !== owner) throw new PhotoError("signin");
  let query = target.kind === "user"
    ? supabase.from("profiles").update({ avatar_url: url }).eq("id", target.id).eq("id", owner)
    : target.kind === "project"
      ? supabase.from("projects").update({ cover_url: url }).eq("id", target.id).eq("user_id", owner)
      : supabase.from("creator_personas").update({ avatar_url: url }).eq("id", target.id).eq("user_id", owner);
  const column = target.kind === "project" ? "cover_url" : "avatar_url";
  query = query.filter(column, expected === null ? "is" : "eq", expected);
  const { data, error } = await query.select("id").single();
  if (error || !data) throw new PhotoError("save");
  // Photos are read from profiles, not user-editable auth metadata.
}

export async function changePhoto(file: File, target: PhotoTarget) {
  const owner = await signedInOwner();
  const previous = await currentPhoto(target, owner);
  const blob = await compressPhoto(file);
  if (await signedInOwner() !== owner) throw new PhotoError("signin");
  const extension = blob.type === "image/webp" ? "webp" : blob.type === "image/jpeg" ? "jpg" : "png";
  const path = `${owner}/${target.kind}/${crypto.randomUUID()}.${extension}`;
  const bucket = supabase.storage.from("avatars");
  const { error } = await bucket.upload(path, blob, { contentType: blob.type, upsert: false, cacheControl: "31536000" });
  if (error) throw new PhotoError("storage");
  const url = bucket.getPublicUrl(path).data.publicUrl;
  try { await writePhoto(target, owner, url, previous); }
  catch (failure) { await bucket.remove([path]); throw failure; }
  return { url, previous, undo: async () => { await writePhoto(target, owner, previous, url); await bucket.remove([path]); } };
}