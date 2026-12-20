import "./lib/error-capture";

import { consumeLastCapturedError } from "./lib/error-capture";
import { renderErrorPage } from "./lib/error-page";
import { ipRateLimit } from "./lib/api-guard.server";
import { requestContext, workerContext } from "./lib/worker-context.server";
import { invalidConsentRequest, normalizeForwarding } from "./hosting";

type ServerEntry = {
  fetch: (request: Request, env: unknown, ctx: unknown) => Promise<Response> | Response;
};

let serverEntryPromise: Promise<ServerEntry> | undefined;

async function getServerEntry(): Promise<ServerEntry> {
  if (!serverEntryPromise) {
    serverEntryPromise = import("@tanstack/react-start/server-entry").then(
      (m) => (m.default ?? m) as ServerEntry,
    );
  }
  return serverEntryPromise;
}

// h3 swallows in-handler throws into a normal 500 Response with body
// {"unhandled":true,"message":"HTTPError"} — try/catch alone never fires for those.
async function normalizeCatastrophicSsrResponse(response: Response): Promise<Response> {
  if (response.status < 500) return response;
  const contentType = response.headers.get("content-type") ?? "";
  if (!contentType.includes("application/json")) return response;

  const body = await response.clone().text();
  if (!isH3SwallowedErrorBody(body)) return response;

  console.error(consumeLastCapturedError() ?? new Error(`h3 swallowed SSR error: ${body}`));
  return new Response(renderErrorPage(), {
    status: 500,
    headers: { "content-type": "text/html; charset=utf-8" },
  });
}

function isH3SwallowedErrorBody(body: string): boolean {
  try {
    const payload = JSON.parse(body) as { unhandled?: unknown; message?: unknown };
    return payload.unhandled === true && payload.message === "HTTPError";
  } catch {
    return false;
  }
}

export default {
  async fetch(request: Request, env: unknown, ctx: unknown) {
    try {
      const context = requestContext(request, env, ctx);
      request = normalizeForwarding(
        request,
        (context.env?.["PUBLIC_ORIGIN"] as string | undefined) || process.env["PUBLIC_ORIGIN"],
      );
      if (invalidConsentRequest(new URL(request.url))) {
        return new Response(request.method === "HEAD" ? null : "Not Found", {
          status: 404,
          headers: { "Cache-Control": "no-store" },
        });
      }
      // The /mcp route file is plugin-generated, so its per-IP limit lives here.
      if (new URL(request.url).pathname === "/mcp") {
        const limited = ipRateLimit(request, "mcp", 60);
        if (limited) return limited;
      }
      const handler = await getServerEntry();
      const response = await workerContext.run(context, () => handler.fetch(request, env, ctx));
      return await normalizeCatastrophicSsrResponse(response);
    } catch (error) {
      console.error(error);
      return new Response(renderErrorPage(), {
        status: 500,
        headers: { "content-type": "text/html; charset=utf-8" },
      });
    }
  },
};
