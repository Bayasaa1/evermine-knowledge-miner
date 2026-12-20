// Local implementation of the two handler factories used by the generated routes.
// The generated files stay untouched. No external gateway or editor is used.
import { projectUrl } from "../../supabase-project";
type Load = () => Promise<typeof import("./index")>;
type Options = {
  resourcePath: string;
  metadataPath: string;
  trustForwardedHost: boolean;
  trustForwardedProto: boolean;
  forwardedHostTrustedByPlatform?: boolean;
};
type Context = { request: Request };
function origin(r: Request) {
  const h = r.headers;
  return h.has("x-forwarded-host")
    ? h.get("x-forwarded-proto") + "://" + h.get("x-forwarded-host")
    : new URL(r.url).origin;
}
export function createTanStackOAuthProtectedResourceMetadataHandler(_load: Load, options: Options) {
  return ({ request }: Context) =>
    Response.json({
      resource: origin(request) + options.resourcePath,
      authorization_servers: [projectUrl + "/auth/v1"],
      bearer_methods_supported: ["header"],
    });
}
export function createTanStackMcpHandler(load: Load, options: Options) {
  return async ({ request }: Context) => {
    const { requireApiUser } = await import("../api-guard.server");
    const auth = await requireApiUser(request);
    if (auth instanceof Response) {
      if (auth.status === 401)
        auth.headers.set(
          "WWW-Authenticate",
          `Bearer resource_metadata="${origin(request)}${options.metadataPath}"`,
        );
      return auth;
    }
    const { handleMcp } = await import("./handler.server");
    return handleMcp(request, (await load()).default);
  };
}
