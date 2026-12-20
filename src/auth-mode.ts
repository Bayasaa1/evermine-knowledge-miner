export function sanitizeNext(value: string | null): string {
  if (
    !value?.startsWith("/") ||
    value.startsWith("//") ||
    value.startsWith("/\\") ||
    Array.from(value).some((c) => c < " " || c === "\x7f")
  )
    return "/";
  const path = new URL(value, "https://local.invalid").pathname;
  return /^\/auth\/*$/i.test(path) ? "/" : value;
}

export function buildOAuthRedirectUrl(origin: string, next: string): string {
  const cleanNext = sanitizeNext(next);
  return origin + "/auth?next=" + encodeURIComponent(cleanNext);
}
