// Generated MCP and discovery handlers trust proxy headers on Lovable.
// On independent builds derive both values from one trusted origin instead.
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
