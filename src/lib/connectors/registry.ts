/**
 * Connector Registry & SSRF-safe HTTP transport for Evermind Autonomous Agent.
 */
import type { ConnectorKind, ConnectorToolDef } from "@/lib/agent-types";
import type { ConnectorExecutionRecord } from "@/lib/connectors-db.server";
import { isSafeEndpoint } from "@/lib/safe-endpoint";
import {
  EVERMIND_INTERNAL_CONNECTOR_ID,
  EVERMIND_INTERNAL_CONNECTOR_NAME,
  EVERMIND_INTERNAL_TOOLS,
  executeEvermindInternalTool,
} from "@/lib/connectors/evermind-internal";
import { callMcpConnectorTool, listMcpConnectorTools } from "@/lib/connectors/mcp-client";
import {
  executeWebAllowlistTool,
  executeWebhookTool,
  WEB_ALLOWLIST_TOOLS,
  WEBHOOK_TOOLS,
} from "@/lib/connectors/webhook";

export type ResolvedConnectorTool = {
  connectorId: string;
  connectorName: string;
  kind: ConnectorKind | "evermind_internal";
  tool: ConnectorToolDef;
};

export type SafeFetchResult = {
  status: number;
  headers: Headers;
  text: string;
};

export function buildConnectorAuthHeaders(
  connector: ConnectorExecutionRecord,
): Record<string, string> {
  if (connector.authType === "none" || !connector.authSecret) return {};
  if (connector.authType === "bearer") {
    return { Authorization: `Bearer ${connector.authSecret}` };
  }
  if (connector.authType === "header" && connector.authHeaderName) {
    return { [connector.authHeaderName]: connector.authSecret };
  }
  return {};
}

/**
 * Outbound HTTPS fetch enforcing public-IP/SSRF guards before every hop,
 * manual redirects (never forwarding credentials across origins), timeouts, and size limits.
 */
export async function safeConnectorFetch(
  url: string,
  init: RequestInit,
  opts: {
    timeoutMs?: number;
    maxBytes?: number;
    allowAuthHeader?: boolean;
    allowRedirect?: boolean;
    isAllowedRedirectUrl?: (nextUrl: string) => boolean;
    fetchImpl?: typeof fetch;
  } = {},
): Promise<SafeFetchResult> {
  const timeoutMs = opts.timeoutMs ?? 10_000;
  const maxBytes = opts.maxBytes ?? 512 * 1024;
  const fetchFn = opts.fetchImpl ?? fetch;
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);

  try {
    let current = url;
    const initialOrigin = new URL(url).origin;
    for (let redirect = 0; redirect <= 2; redirect++) {
      if (!current || !isSafeEndpoint(current)) {
        throw new Error("Blocked unsafe or non-HTTPS connector endpoint.");
      }
      const sameOrigin = new URL(current).origin === initialOrigin;
      const headers = new Headers(init.headers);
      if (!opts.allowAuthHeader || !sameOrigin) {
        headers.delete("authorization");
        headers.delete("cookie");
      }

      const response = await fetchFn(current, {
        ...init,
        headers,
        signal: controller.signal,
        redirect: "manual",
      });

      if (response.status >= 300 && response.status < 400) {
        const location = response.headers.get("location");
        await response.body?.cancel();
        if (opts.allowRedirect === false) throw new Error("Connector redirect blocked.");
        if (!location) throw new Error("Redirect missing Location header.");
        current = new URL(location, current).toString();
        if (opts.isAllowedRedirectUrl && !opts.isAllowedRedirectUrl(current)) {
          throw new Error("Redirect outside connector host.");
        }
        continue;
      }

      const reader = response.body?.getReader();
      if (!reader) {
        return { status: response.status, headers: response.headers, text: "" };
      }

      const decoder = new TextDecoder();
      let text = "";
      let total = 0;
      try {
        for (;;) {
          const chunk = await reader.read();
          if (chunk.done) break;
          total += chunk.value.length;
          if (total > maxBytes) {
            await reader.cancel();
            throw new Error(`Connector response exceeded ${maxBytes} bytes.`);
          }
          text += decoder.decode(chunk.value, { stream: true });
        }
        text += decoder.decode();
      } finally {
        reader.releaseLock();
      }
      return { status: response.status, headers: response.headers, text };
    }
    throw new Error("Too many redirects from connector.");
  } finally {
    clearTimeout(timer);
  }
}

export function toolsForConnector(connector: ConnectorExecutionRecord): ResolvedConnectorTool[] {
  const defs: ConnectorToolDef[] =
    connector.kind === "mcp_server"
      ? connector.allowedTools
      : connector.kind === "webhook"
        ? WEBHOOK_TOOLS
        : WEB_ALLOWLIST_TOOLS;

  return defs.map((tool) => ({
    connectorId: connector.id,
    connectorName: connector.name,
    kind: connector.kind,
    tool,
  }));
}

export function resolveAvailableTools(
  connectors: ConnectorExecutionRecord[],
): ResolvedConnectorTool[] {
  const internal: ResolvedConnectorTool[] = EVERMIND_INTERNAL_TOOLS.map((tool) => ({
    connectorId: EVERMIND_INTERNAL_CONNECTOR_ID,
    connectorName: EVERMIND_INTERNAL_CONNECTOR_NAME,
    kind: "evermind_internal",
    tool,
  }));
  const external = connectors.filter((c) => c.enabled).flatMap(toolsForConnector);
  return [...internal, ...external];
}

export async function testConnectorConnection(
  connector: ConnectorExecutionRecord,
  fetchImpl?: typeof fetch,
): Promise<{ ok: boolean; tools: ConnectorToolDef[]; error?: string }> {
  if (!connector.endpointUrl || !isSafeEndpoint(connector.endpointUrl)) {
    return { ok: false, tools: [], error: "Connector URL failed safety validation." };
  }
  const boundFetch: NonNullable<Parameters<typeof listMcpConnectorTools>[1]["safeFetch"]> = (
    u,
    init,
    o,
  ) => safeConnectorFetch(u, init, { ...o, ...(fetchImpl ? { fetchImpl } : {}) });

  try {
    if (connector.kind === "mcp_server") {
      const tools = await listMcpConnectorTools(connector, {
        buildHeaders: buildConnectorAuthHeaders,
        safeFetch: boundFetch,
      });
      return { ok: true, tools };
    }
    if (connector.kind === "webhook") {
      const res = await boundFetch(
        connector.endpointUrl,
        { method: "HEAD", headers: buildConnectorAuthHeaders(connector) },
        { timeoutMs: 6_000, maxBytes: 32 * 1024, allowAuthHeader: true },
      ).catch(() =>
        boundFetch(
          connector.endpointUrl,
          { method: "GET", headers: buildConnectorAuthHeaders(connector) },
          { timeoutMs: 6_000, maxBytes: 64 * 1024, allowAuthHeader: true },
        ),
      );
      if (res.status >= 500) {
        return { ok: false, tools: WEBHOOK_TOOLS, error: `Endpoint returned HTTP ${res.status}` };
      }
      return { ok: true, tools: WEBHOOK_TOOLS };
    }
    const res = await boundFetch(
      connector.endpointUrl,
      { method: "GET", headers: { Accept: "text/html,application/json,text/plain" } },
      { timeoutMs: 6_000, maxBytes: 128 * 1024, allowAuthHeader: false },
    );
    if (res.status < 200 || res.status >= 400) {
      return {
        ok: false,
        tools: WEB_ALLOWLIST_TOOLS,
        error: `Endpoint returned HTTP ${res.status}`,
      };
    }
    return { ok: true, tools: WEB_ALLOWLIST_TOOLS };
  } catch (err) {
    return {
      ok: false,
      tools: [],
      error: err instanceof Error ? err.message : "Connector health check failed.",
    };
  }
}

export async function executeResolvedTool(
  userId: string,
  connectors: ConnectorExecutionRecord[],
  connectorId: string,
  toolName: string,
  args: Record<string, unknown>,
  fetchImpl?: typeof fetch,
): Promise<{ ok: boolean; data?: unknown; error?: string; durationMs: number }> {
  const started = Date.now();
  try {
    if (connectorId === EVERMIND_INTERNAL_CONNECTOR_ID) {
      const res = await executeEvermindInternalTool(userId, toolName, args);
      return { ...res, durationMs: Date.now() - started };
    }

    const connector = connectors.find((c) => c.id === connectorId && c.enabled);
    if (!connector) {
      return {
        ok: false,
        error: "Connector not found or disabled.",
        durationMs: Date.now() - started,
      };
    }
    if (!connector.endpointUrl || !isSafeEndpoint(connector.endpointUrl)) {
      return {
        ok: false,
        error: "Connector URL failed safety validation.",
        durationMs: Date.now() - started,
      };
    }

    const boundFetch: NonNullable<Parameters<typeof callMcpConnectorTool>[3]["safeFetch"]> = (
      u,
      init,
      o,
    ) => safeConnectorFetch(u, init, { ...o, ...(fetchImpl ? { fetchImpl } : {}) });

    if (connector.kind === "mcp_server") {
      const res = await callMcpConnectorTool(connector, toolName, args, {
        buildHeaders: buildConnectorAuthHeaders,
        safeFetch: boundFetch,
      });
      return { ...res, durationMs: Date.now() - started };
    }
    if (connector.kind === "webhook") {
      const res = await executeWebhookTool(connector, toolName, args, {
        buildHeaders: buildConnectorAuthHeaders,
        safeFetch: boundFetch,
      });
      return { ...res, durationMs: Date.now() - started };
    }
    const res = await executeWebAllowlistTool(connector, toolName, args, {
      buildHeaders: buildConnectorAuthHeaders,
      safeFetch: boundFetch,
    });
    return { ...res, durationMs: Date.now() - started };
  } catch (err) {
    return {
      ok: false,
      error: err instanceof Error ? err.message : "Tool execution failed.",
      durationMs: Date.now() - started,
    };
  }
}
