export type ImageKind = "user" | "persona" | "project" | "video" | "room";

export function imageIdentity(id?: string | null): { kind: ImageKind; entityId: string | undefined } {
  const match = id?.match(/^(project|persona):(.+)$/);
  return { kind: match?.[1] === "persona" ? "persona" : "project", entityId: match?.[2] };
}

export function safeImageUrl(value?: string | null): string | null {
  if (!value) return null;
  try {
    const url = new URL(value);
    return ["https:", "http:"].includes(url.protocol) ? url.href : null;
  } catch { return null; }
}

export function videoThumbnail(youtubeId?: string | null, thumbnail?: string | null): string | null {
  return safeImageUrl(thumbnail) ?? (youtubeId && /^[\w-]{11}$/.test(youtubeId) ? `https://i.ytimg.com/vi/${youtubeId}/hqdefault.jpg` : null);
}

/** Keep the entire fallback chain: a broken custom image must not hide a usable thumbnail. */
export function imageCandidates(kind: ImageKind, custom?: string | null, latest?: string | null, owner?: string | null): string[] {
  const candidates = (kind === "user" ? [custom, latest] : [custom, latest, owner]).map(safeImageUrl).filter((url): url is string => !!url);
  return [...new Set(candidates.flatMap((url) => url.includes("i.ytimg.com/") && url.includes("maxresdefault.jpg")
    ? [url, url.replace("maxresdefault.jpg", "hqdefault.jpg")] : [url]))];
}

export function imageInitials(name: string): string {
  return name.trim().split(/\s+/).slice(0, 2).map((part) => Array.from(part)[0] ?? "").join("").toLocaleUpperCase() || "?";
}

/** A denied/empty directory lookup must not discard an already authorized caller photo. */
export function resolvedImageCandidates(kind: ImageKind, directory: string[] | undefined, custom?: string | null, latest?: string | null, owner?: string | null): string[] {
  return directory?.length ? directory : imageCandidates(kind, custom, latest, owner);
}

export const PHOTO_MAX_BYTES = 5 * 1024 * 1024;
export const PHOTO_MAX_EDGE = 512;
export function validPhoto(file: { type: string; size: number }): boolean {
  return ["image/jpeg", "image/png", "image/webp"].includes(file.type) && file.size > 0 && file.size <= PHOTO_MAX_BYTES;
}
export function photoDimensions(width: number, height: number) {
  const scale = Math.min(1, PHOTO_MAX_EDGE / Math.max(width, height));
  return { width: Math.max(1, Math.round(width * scale)), height: Math.max(1, Math.round(height * scale)) };
}