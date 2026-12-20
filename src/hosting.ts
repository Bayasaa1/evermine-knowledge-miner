// Generated MCP and discovery handlers trust proxy headers. Derive both from one origin.
export function normalizeForwarding(request: Request, configuredOrigin?: string): Request {
  const origin = new URL(configuredOrigin || request.url);
  if (
    configuredOrigin &&
    (origin.protocol !== "https:" || origin.origin !== configuredOrigin.replace(/\/$/, ""))
  ) {
    throw new Error("PUBLIC_ORIGIN must be a canonical HTTPS origin");
  }
  const headers = new Headers(request.headers);
  headers.delete("forwarded");
  headers.set("x-forwarded-host", origin.host);
  headers.set("x-forwarded-proto", origin.protocol.slice(0, -1));
  return new Request(request, { headers });
}

// The consent page is client-only. Reject ambiguous requests before the router
// can canonicalize a missing search field into an empty authorization ID.
export function invalidConsentRequest(url: URL): boolean {
  if (url.pathname !== "/oauth/consent") return false;
  const ids = url.searchParams.getAll("authorization_id");
  return ids.length !== 1 || !ids[0]?.trim();
}
