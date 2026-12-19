export function isDirectSupabaseAuth(flag: string | undefined): boolean {
  return flag === "true";
}

export function sanitizeNext(value: string | null): string {
  if (!value?.startsWith("/") || value.startsWith("//") || value.startsWith("/\\") ||
      /[\u0000-\u001f\u007f]/.test(value)) return "/";
  const path = new URL(value, "https://local.invalid").pathname;
  return /^\/auth\/*$/i.test(path) ? "/" : value;
}

export function buildOAuthRedirectUrl(origin: string, next: string, direct: boolean): string {
  const cleanNext = sanitizeNext(next);
  return origin + (direct ? "/auth?next=" + encodeURIComponent(cleanNext) : cleanNext);
}
