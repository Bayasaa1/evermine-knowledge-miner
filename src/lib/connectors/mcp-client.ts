import { withReadOnlyRetry, redactConnectorError, type Sleep } from "./transport";
/**
 * Outbound MCP JSON-RPC 2.0 client adapter over HTTPS.
 * Tools default to readOnly=false unless the server explicitly advertises readOnlyHint=true.
 */
import type { ConnectorToolDef } from "@/lib/agent-types";
import type { ConnectorExecutionRecord } from "@/lib/connectors-db.server";

export type McpCallOptions = {
  sleep?: Sleep | undefined;
  buildHeaders: (connector: ConnectorExecutionRecord) => Record<string, string>;
  safeFetch: (
    url: string,
    init: RequestInit,
    opts?: {
      timeoutMs?: number;
      maxBytes?: number;
      allowAuthHeader?: boolean;
      allowRedirect?: boolean;
      isAllowedRedirectUrl?: (nextUrl: string) => boolean;
    },
  ) => Promise<{ status: number; headers: Headers; text: string }>;
};

type JsonRpcResponse = {
  jsonrpc?: string;
  id?: string | number | null;
  result?: unknown;
  error?: { code?: number; message?: string; data?: unknown };
};

function parseRpcBody(text: string, contentType: string): JsonRpcResponse {
  if (contentType.includes("text/event-stream")) {
    const lines = text.split(/\r?\n/);
    let last: JsonRpcResponse | null = null;
    for (const line of lines) {
      if (!line.startsWith("data:")) continue;
      const payload = line.slice(5).trim();
      if (!payload || payload === "[DONE]") continue;
      try {
        last = JSON.parse(payload) as JsonRpcResponse;
      } catch {
        // ignore non-JSON SSE heartbeats
      }
    }
    if (last) return last;
  }
  return JSON.parse(text) as JsonRpcResponse;
}

async function rpcCall(
  connector: ConnectorExecutionRecord,
  method: string,
  params: Record<string, unknown>,
  opts: McpCallOptions,
  retry: boolean,
  sessionId?: string,
): Promise<{ rpc: JsonRpcResponse; sessionId: string | undefined }> {
  const headers: Record<string, string> = {
    ...opts.buildHeaders(connector),
    "Content-Type": "application/json",
    Accept: "application/json, text/event-stream",
    ...(sessionId ? { "Mcp-Session-Id": sessionId } : {}),
  };

  const request = () =>
    opts.safeFetch(
      connector.endpointUrl,
      {
        method: "POST",
        headers,
        body: JSON.stringify({
          jsonrpc: "2.0",
          id: `${method}-${Date.now()}`,
          method,
          params,
        }),
      },
      { timeoutMs: 10_000, maxBytes: 512 * 1024, allowAuthHeader: true, allowRedirect: false },
    );

  const res = retry ? await withReadOnlyRetry(request, opts.sleep) : await request();
  if (res.status < 200 || res.status >= 300) {
    throw new Error(`MCP server HTTP ${res.status}`);
  }
  const nextSession = res.headers.get("mcp-session-id") ?? sessionId;
  const contentType = (res.headers.get("content-type") ?? "").toLowerCase();
  const rpc = parseRpcBody(res.text, contentType);
  if (!rpc || typeof rpc !== "object" || !("result" in rpc || rpc.error))
    throw new Error("Invalid MCP response");
  if (rpc.error) {
    throw new Error(
      redactConnectorError(
        "MCP error: " + (rpc.error.message ?? "RPC failed"),
        connector.authSecret,
      ),
    );
  }
  return { rpc, sessionId: nextSession };
}

async function initSession(
  connector: ConnectorExecutionRecord,
  opts: McpCallOptions,
  retry: boolean,
): Promise<string | undefined> {
  const { sessionId } = await rpcCall(
    connector,
    "initialize",
    {
      protocolVersion: "2025-03-26",
      capabilities: {},
      clientInfo: { name: "evermind-agent", version: "1.0.0" },
    },
    opts,
    retry,
  );
  return sessionId;
}

export function normalizeMcpTools(rawResult: unknown): ConnectorToolDef[] {
  const rec = (rawResult && typeof rawResult === "object" ? rawResult : {}) as { tools?: unknown };
  if (!Array.isArray(rec.tools)) return [];
  const out: ConnectorToolDef[] = [];
  for (const item of rec.tools) {
    if (!item || typeof item !== "object") continue;
    const t = item as Record<string, unknown>;
    const name = typeof t["name"] === "string" ? t["name"].trim().slice(0, 120) : "";
    if (!name) continue;
    const description =
      typeof t["description"] === "string" ? t["description"].trim().slice(0, 400) : "";
    const annotations =
      t["annotations"] && typeof t["annotations"] === "object"
        ? (t["annotations"] as Record<string, unknown>)
        : {};
    // Safe default: external MCP tools require explicit readOnlyHint === true to run without approval.
    const readOnly = annotations["readOnlyHint"] === true;
    const inputSchema =
      t["inputSchema"] && typeof t["inputSchema"] === "object" && !Array.isArray(t["inputSchema"])
        ? (t["inputSchema"] as Record<string, unknown>)
        : undefined;
    out.push({ name, description, readOnly, ...(inputSchema ? { inputSchema } : {}) });
  }
  return out.slice(0, 64);
}

export async function listMcpConnectorTools(
  connector: ConnectorExecutionRecord,
  opts: McpCallOptions,
): Promise<ConnectorToolDef[]> {
  const sessionId = await initSession(connector, opts, true);
  const { rpc } = await rpcCall(connector, "tools/list", {}, opts, true, sessionId);
  if (!Array.isArray((rpc.result as { tools?: unknown } | null)?.tools))
    throw new Error("Invalid MCP tools response");
  if (connector.authSecret && JSON.stringify(rpc.result).includes(connector.authSecret))
    throw new Error("Invalid MCP response: credential echoed");
  return normalizeMcpTools(rpc.result);
}

export async function callMcpConnectorTool(
  connector: ConnectorExecutionRecord,
  toolName: string,
  args: Record<string, unknown>,
  opts: McpCallOptions,
): Promise<{ ok: boolean; data?: unknown; error?: string }> {
  if (
    connector.allowedTools.length &&
    !connector.allowedTools.some((tool) => tool.name === toolName)
  ) {
    return { ok: false, error: "MCP tool is not in allowedTools." };
  }
  const retry = connector.allowedTools.find((t) => t.name === toolName)?.readOnly === true;
  const sessionId = await initSession(connector, opts, retry);
  const { rpc } = await rpcCall(
    connector,
    "tools/call",
    { name: toolName, arguments: args },
    opts,
    retry,
    sessionId,
  );
  const res = rpc.result as
    { isError?: boolean; content?: unknown; structuredContent?: unknown } | undefined;
  if (res?.isError) {
    return {
      ok: false,
      error: redactConnectorError(JSON.stringify(res.content ?? res), connector.authSecret).slice(
        0,
        1000,
      ),
    };
  }
  return { ok: true, data: res?.structuredContent ?? res?.content ?? rpc.result };
}
