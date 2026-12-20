/** Render only the public failure fields, never SDK response bodies, requests or session data. */
export function supabaseErrorMessage(error: unknown): string {
  const info = (error ?? {}) as {
    name?: string;
    status?: number;
    message?: string;
    code?: string;
    details?: { code?: string; error?: string };
  };
  // Supabase JS synthesizes 500 for OAuth fragment errors. No HTTP response was observed.
  const redirect = info.name === "AuthImplicitGrantRedirectError";
  const status =
    !redirect && info.status && info.status >= 100 && info.status <= 599
      ? `HTTP ${info.status}`
      : "";
  const code = redirect
    ? info.details?.code !== "unspecified_code"
      ? info.details?.code
      : info.details?.error
    : info.code;
  const message =
    typeof info.message === "string" ? info.message : typeof error === "string" ? error : "";
  return [status, code, message]
    .filter(Boolean)
    .join(" · ")
    .replace(/Bearer\s+[^\s,]+/gi, "Bearer [redacted]")
    .replace(/\bsb_(?:secret|publishable)_[\w-]+|\beyJ[\w-]+\.[\w-]+\.[\w-]+/gi, "[redacted]")
    .replace(
      /((?:access_token|refresh_token|id_token|password|apikey|token_hash)=)[^&\s]+/gi,
      "$1[redacted]",
    )
    .slice(0, 600);
}
