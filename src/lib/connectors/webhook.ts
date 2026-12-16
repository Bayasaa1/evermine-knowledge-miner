/**
 * Safe HTTP Webhook & Web Allowlist adapters.
 * webhook.post is always marked readOnly=false so it pauses for user approval.
 */
import type { ConnectorToolDef } from "@/lib/agent-types";
import type { ConnectorExecutionRecord } from "@/lib/connectors-db.server";
import { isSafeEndpoint } from "@/lib/safe-endpoint";

export type HttpCallOptions = {
  buildHeaders: (connector: ConnectorExecutionRecord) => Record<string, string>;
  safeFetch: (
    url: string,
    init: RequestInit,
    opts?: { timeoutMs?: number; maxBytes?: number; allowAuthHeader?: boolean; allowRedirect?: boolean; isAllowedRedirectUrl?: (nextUrl: string) => boolean },
  ) => Promise<{ status: number; headers: Headers; text: string }>;
};

export const WEBHOOK_TOOLS: ConnectorToolDef[] = [
  {
    name: "webhook.get",
    description: "Send an HTTP GET request to this webhook endpoint to read JSON or text.",
    readOnly: true,
    inputSchema: {
      type: "object",
      properties: {
        query: {
          type: "object",
          description: "Optional flat key/value query parameters",
        },
      },
    },
  },
  {
    name: "webhook.post",
    description:
      "Send an HTTP POST JSON payload to this webhook endpoint. Requires human approval before execution.",
    readOnly: false,
    inputSchema: {
      type: "object",
      properties: {
        payload: { type: "object", description: "JSON payload to send" },
      },
      required: ["payload"],
    },
  },
];

export const WEB_ALLOWLIST_TOOLS: ConnectorToolDef[] = [
  {
    name: "web.read_page",
    description: "Read text content from a URL on this connector's configured host (GET only).",
    readOnly: true,
    inputSchema: {
      type: "object",
      properties: {
        url: { type: "string", description: "HTTPS URL on the configured host" },
      },
    },
  },
];

function parseResponseText(text: string, contentType: string): unknown {
  if (contentType.includes("application/json")) {
    try {
      return JSON.parse(text);
    } catch {
      return text.slice(0, 4000);
    }
  }
  return text.slice(0, 4000);
}

export async function executeWebhookTool(
  connector: ConnectorExecutionRecord,
  toolName: string,
  args: Record<string, unknown>,
  opts: HttpCallOptions,
): Promise<{ ok: boolean; data?: unknown; error?: string }> {
  if (toolName === "webhook.get") {
    const target = new URL(connector.endpointUrl);
    const query = args["query"];
    if (query && typeof query === "object" && !Array.isArray(query)) {
      for (const [k, v] of Object.entries(query as Record<string, unknown>).slice(0, 20)) {
        if (typeof v === "string" || typeof v === "number" || typeof v === "boolean") {
          target.searchParams.set(k.slice(0, 64), String(v).slice(0, 500));
        }
      }
    }
    const res = await opts.safeFetch(
      target.toString(),
      { method: "GET", headers: opts.buildHeaders(connector) },
      { timeoutMs: 8_000, maxBytes: 256 * 1024, allowAuthHeader: true },
    );
    if (res.status < 200 || res.status >= 300) {
      return { ok: false, error: `Webhook GET returned HTTP ${res.status}` };
    }
    return {
      ok: true,
      data: {
        status: res.status,
        body: parseResponseText(res.text, (res.headers.get("content-type") ?? "").toLowerCase()),
      },
    };
  }

  if (toolName === "webhook.post") {
    const payload = args["payload"] && typeof args["payload"] === "object" ? args["payload"] : args;
    const headers: Record<string, string> = {
      ...opts.buildHeaders(connector),
      "Content-Type": "application/json",
    };
    const res = await opts.safeFetch(
      connector.endpointUrl,
      { method: "POST", headers, body: JSON.stringify(payload) },
      { timeoutMs: 10_000, maxBytes: 256 * 1024, allowAuthHeader: true, allowRedirect: false },
    );
    if (res.status < 200 || res.status >= 300) {
      return { ok: false, error: `Webhook POST returned HTTP ${res.status}` };
    }
    return {
      ok: true,
      data: {
        status: res.status,
        body: parseResponseText(res.text, (res.headers.get("content-type") ?? "").toLowerCase()),
      },
    };
  }

  return { ok: false, error: `Unknown webhook tool: ${toolName}` };
}

export async function executeWebAllowlistTool(
  connector: ConnectorExecutionRecord,
  toolName: string,
  args: Record<string, unknown>,
  opts: HttpCallOptions,
): Promise<{ ok: boolean; data?: unknown; error?: string }> {
  if (toolName !== "web.read_page") {
    return { ok: false, error: `Unknown web tool: ${toolName}` };
  }
  const baseHost = new URL(connector.endpointUrl).hostname.toLowerCase();
  const requestedRaw =
    typeof args["url"] === "string" && args["url"].trim()
      ? args["url"].trim()
      : connector.endpointUrl;
  if (!isSafeEndpoint(requestedRaw)) {
    return { ok: false, error: "Target URL failed safety validation." };
  }
  const targetHost = new URL(requestedRaw).hostname.toLowerCase();
  if (targetHost !== baseHost && !targetHost.endsWith(`.${baseHost}`)) {
    return { ok: false, error: `URL host ${targetHost} is outside connector host ${baseHost}.` };
  }

  const res = await opts.safeFetch(
    requestedRaw,
    { method: "GET", headers: { Accept: "text/html,application/json,text/plain" } },
    { timeoutMs: 6_000, maxBytes: 400 * 1024, allowAuthHeader: false,
      isAllowedRedirectUrl: (nextUrl) => {
        const host = new URL(nextUrl).hostname.toLowerCase();
        return host === baseHost || host.endsWith("." + baseHost);
      },
    },
  );
  if (res.status < 200 || res.status >= 300) {
    return { ok: false, error: `Page fetch returned HTTP ${res.status}` };
  }
  const title = (res.text.match(/<title[^>]*>([\s\S]{1,200}?)<\/title>/i)?.[1] ?? "").trim();
  const stripped = res.text
    .replace(/<script[\s\S]*?<\/script>/gi, " ")
    .replace(/<style[\s\S]*?<\/style>/gi, " ")
    .replace(/<[^>]+>/g, " ")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, 4000);
  return { ok: true, data: { url: requestedRaw, title, text: stripped } };
}
