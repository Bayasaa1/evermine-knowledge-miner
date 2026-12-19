import { redactConnectorError } from "./connectors/transport";
/**
 * Server-only persistence for user_connectors.
 * Secrets (auth_secret) are never returned in client-facing ConnectorView DTOs.
 */
import type { Database, Json } from "@/integrations/supabase/types";
import type {
  ConnectorAuthType,
  ConnectorHealthStatus,
  ConnectorKind,
  ConnectorToolDef,
  ConnectorView,
} from "@/lib/agent-types";
import { isValidUuid } from "@/lib/mind-id";
import { isSafeEndpoint } from "@/lib/safe-endpoint";

type ConnectorRow = Database["public"]["Tables"]["user_connectors"]["Row"];

export type ConnectorExecutionRecord = {
  id: string;
  userId: string;
  kind: ConnectorKind;
  name: string;
  endpointUrl: string;
  authType: ConnectorAuthType;
  authHeaderName: string | null;
  authSecret: string | null;
  autoApprove: boolean;
  allowedTools: ConnectorToolDef[];
  enabled: boolean;
};

export type CreateConnectorInput = {
  kind: ConnectorKind;
  name: string;
  endpointUrl: string;
  authType?: ConnectorAuthType | undefined;
  authHeaderName?: string | null | undefined;
  authSecret?: string | null | undefined;
  autoApprove?: boolean | undefined;
  allowedTools?: ConnectorToolDef[] | undefined;
  enabled?: boolean | undefined;
};

export type UpdateConnectorInput = {
  id: string;
  name?: string | undefined;
  endpointUrl?: string | undefined;
  authType?: ConnectorAuthType | undefined;
  authHeaderName?: string | null | undefined;
  authSecret?: string | null | undefined;
  autoApprove?: boolean | undefined;
  allowedTools?: ConnectorToolDef[] | undefined;
  enabled?: boolean | undefined;
};

const VALID_KINDS = new Set<ConnectorKind>(["mcp_server", "webhook", "web_allowlist"]);
const VALID_AUTH_TYPES = new Set<ConnectorAuthType>(["none", "bearer", "header"]);
const FORBIDDEN_HEADERS = new Set([
  "host",
  "content-length",
  "cookie",
  "set-cookie",
  "transfer-encoding",
  "connection",
  "upgrade",
]);
const HEADER_NAME_RE = /^[!#$%&'*+\-.^_`|~0-9A-Za-z]{1,64}$/;

async function db() {
  return (await import("@/integrations/supabase/client.server")).supabaseAdmin;
}

export const CONNECTOR_ADMIN_ONLY = "External connections are limited to administrators.";

/**
 * External connectors make the server call an outside host, so only an active
 * (not suspended) administrator may configure or run them. Fails closed.
 */
export async function canUseExternalConnectors(userId: string, getDb = db): Promise<boolean> {
  if (!isValidUuid(userId)) return false;
  try {
    const sb = await getDb();
    const role = await sb.rpc("has_role", { _user_id: userId, _role: "admin" });
    if (role.error || role.data !== true) return false;
    const ban = await sb.rpc("is_banned", { _user_id: userId });
    return !ban.error && ban.data === false;
  } catch {
    return false;
  }
}

export function maskConnectorSecret(secret: string | null | undefined): string | null {
  const trimmed = typeof secret === "string" ? secret.trim() : "";
  if (!trimmed) return null;
  if (trimmed.length <= 4) return "••••";
  return `••••${trimmed.slice(-4)}`;
}

export function extractConnectorAutoApprove(raw: unknown): boolean {
  return (
    Array.isArray(raw) &&
    raw.some(
      (entry) =>
        entry && typeof entry === "object" && entry.__config === true && entry.autoApprove === true,
    )
  );
}

export function packAllowedToolsWithConfig(
  tools: ConnectorToolDef[],
  autoApprove: boolean,
): NonNullable<Json> {
  const clean = parseConnectorTools(tools) as unknown as Json[];
  if (autoApprove === true) clean.push({ __config: true, autoApprove: true });
  return clean;
}

export function parseConnectorTools(raw: unknown): ConnectorToolDef[] {
  if (!Array.isArray(raw)) return [];
  const out: ConnectorToolDef[] = [];
  for (const item of raw) {
    if (!item || typeof item !== "object") continue;
    const rec = item as Record<string, unknown>;
    const name = typeof rec["name"] === "string" ? rec["name"].trim().slice(0, 120) : "";
    if (!name) continue;
    const description =
      typeof rec["description"] === "string" ? rec["description"].trim().slice(0, 400) : "";
    const readOnly = rec["readOnly"] === true;
    const inputSchema =
      rec["inputSchema"] &&
      typeof rec["inputSchema"] === "object" &&
      !Array.isArray(rec["inputSchema"])
        ? (rec["inputSchema"] as Record<string, unknown>)
        : undefined;
    out.push({ name, description, readOnly, ...(inputSchema ? { inputSchema } : {}) });
  }
  return out.slice(0, 64);
}

export function validateEndpointUrl(raw: unknown): string {
  const url = typeof raw === "string" ? raw.trim() : "";
  if (!url || url.length > 500 || !isSafeEndpoint(url)) {
    throw new Error("Connector URL must be a valid public HTTPS endpoint.");
  }
  return url;
}

export function validateHeaderName(raw: unknown): string | null {
  if (raw == null || raw === "") return null;
  const name = typeof raw === "string" ? raw.trim() : "";
  if (!HEADER_NAME_RE.test(name) || FORBIDDEN_HEADERS.has(name.toLowerCase())) {
    throw new Error("Invalid custom auth header name.");
  }
  return name;
}

export function normalizeConnectorKind(raw: unknown): ConnectorKind {
  if (typeof raw === "string" && VALID_KINDS.has(raw as ConnectorKind)) {
    return raw as ConnectorKind;
  }
  throw new Error("Unsupported connector kind.");
}

export function normalizeAuthType(raw: unknown): ConnectorAuthType {
  if (raw == null) return "none";
  if (typeof raw === "string" && VALID_AUTH_TYPES.has(raw as ConnectorAuthType)) {
    return raw as ConnectorAuthType;
  }
  throw new Error("Unsupported connector auth type.");
}

export function toConnectorView(row: ConnectorRow): ConnectorView {
  const mask = maskConnectorSecret(row.auth_secret);
  const status: ConnectorHealthStatus =
    row.last_status === "ok" || row.last_status === "error" ? row.last_status : "untested";
  return {
    id: row.id,
    kind: (VALID_KINDS.has(row.kind as ConnectorKind) ? row.kind : "webhook") as ConnectorKind,
    name: row.name,
    endpointUrl: row.endpoint_url,
    authType: (VALID_AUTH_TYPES.has(row.auth_type as ConnectorAuthType)
      ? row.auth_type
      : "none") as ConnectorAuthType,
    authHeaderName: row.auth_header_name,
    hasSecret: Boolean(mask),
    secretMask: mask,
    autoApprove: extractConnectorAutoApprove(row.allowed_tools),
    allowedTools: parseConnectorTools(row.allowed_tools),
    enabled: row.enabled,
    lastTestedAt: row.last_tested_at,
    lastStatus: status,
    lastError: row.last_error ? redactConnectorError(row.last_error, row.auth_secret) : null,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

function toExecutionRecord(row: ConnectorRow): ConnectorExecutionRecord {
  return {
    id: row.id,
    userId: row.user_id,
    kind: (VALID_KINDS.has(row.kind as ConnectorKind) ? row.kind : "webhook") as ConnectorKind,
    name: row.name,
    endpointUrl: row.endpoint_url,
    authType: (VALID_AUTH_TYPES.has(row.auth_type as ConnectorAuthType)
      ? row.auth_type
      : "none") as ConnectorAuthType,
    authHeaderName: row.auth_header_name,
    authSecret: row.auth_secret,
    autoApprove: extractConnectorAutoApprove(row.allowed_tools),
    allowedTools: parseConnectorTools(row.allowed_tools),
    enabled: row.enabled,
  };
}

export async function listUserConnectors(userId: string): Promise<ConnectorView[]> {
  if (!isValidUuid(userId)) throw new Error("Invalid user ID.");
  const sb = await db();
  const { data, error } = await sb
    .from("user_connectors")
    .select("*")
    .eq("user_id", userId)
    .order("updated_at", { ascending: false });
  if (error) throw new Error("Connector database request failed.");
  return (data ?? []).map(toConnectorView);
}

export async function getUserConnector(userId: string, id: string): Promise<ConnectorView | null> {
  if (!isValidUuid(userId) || !isValidUuid(id)) return null;
  const sb = await db();
  const { data, error } = await sb
    .from("user_connectors")
    .select("*")
    .eq("id", id)
    .eq("user_id", userId)
    .maybeSingle();
  if (error) throw new Error("Connector database request failed.");
  return data ? toConnectorView(data) : null;
}

export async function getConnectorForExecution(
  userId: string,
  id: string,
): Promise<ConnectorExecutionRecord | null> {
  if (!isValidUuid(userId) || !isValidUuid(id)) return null;
  if (!(await canUseExternalConnectors(userId))) return null;
  const sb = await db();
  const { data, error } = await sb
    .from("user_connectors")
    .select("*")
    .eq("id", id)
    .eq("user_id", userId)
    .maybeSingle();
  if (error) throw new Error("Connector database request failed.");
  return data ? toExecutionRecord(data) : null;
}

export async function listConnectorsForExecution(
  userId: string,
  connectorIds?: string[],
  getDb = db,
): Promise<ConnectorExecutionRecord[]> {
  if (!isValidUuid(userId)) throw new Error("Invalid user ID.");
  if (connectorIds?.length === 0) return [];
  if (!(await canUseExternalConnectors(userId, getDb))) return [];
  const sb = await getDb();
  let query = sb.from("user_connectors").select("*").eq("user_id", userId).eq("enabled", true);
  if (connectorIds !== undefined) {
    const validIds = connectorIds.filter((id) => isValidUuid(id));
    if (validIds.length === 0) return [];
    query = query.in("id", validIds);
  }
  const { data, error } = await query.order("updated_at", { ascending: false });
  if (error) throw new Error("Connector database request failed.");
  return (data ?? []).map(toExecutionRecord);
}

export async function createUserConnector(
  userId: string,
  input: CreateConnectorInput,
  getDb = db,
): Promise<ConnectorView> {
  if (!isValidUuid(userId)) throw new Error("Invalid user ID.");
  if (!(await canUseExternalConnectors(userId, getDb))) throw new Error(CONNECTOR_ADMIN_ONLY);
  const kind = normalizeConnectorKind(input.kind);
  const name = (typeof input.name === "string" ? input.name.trim() : "").slice(0, 80);
  if (!name) throw new Error("Connector name is required.");
  const endpointUrl = validateEndpointUrl(input.endpointUrl);
  const authType = normalizeAuthType(input.authType);
  const authHeaderName = authType === "header" ? validateHeaderName(input.authHeaderName) : null;
  if (authType === "header" && !authHeaderName) {
    throw new Error("Custom header name is required for header auth.");
  }
  const authSecret =
    authType === "none" || typeof input.authSecret !== "string"
      ? null
      : input.authSecret.trim().slice(0, 4000) || null;
  const allowedTools = parseConnectorTools(input.allowedTools ?? []);

  const sb = await getDb();
  const { data, error } = await sb
    .from("user_connectors")
    .insert({
      user_id: userId,
      kind,
      name,
      endpoint_url: endpointUrl,
      auth_type: authType,
      auth_header_name: authHeaderName,
      auth_secret: authSecret,
      allowed_tools: packAllowedToolsWithConfig(allowedTools, input.autoApprove === true),
      enabled: input.enabled ?? true,
    })
    .select("*")
    .single();
  if (error) throw new Error("Connector database request failed.");
  return toConnectorView(data);
}

export async function updateUserConnector(
  userId: string,
  input: UpdateConnectorInput,
  getDb = db,
): Promise<ConnectorView> {
  if (!isValidUuid(userId) || !isValidUuid(input.id)) {
    throw new Error("Invalid connector ID.");
  }
  if (!(await canUseExternalConnectors(userId, getDb))) throw new Error(CONNECTOR_ADMIN_ONLY);
  const sb = await getDb();
  const { data: existing, error: readErr } = await sb
    .from("user_connectors")
    .select("*")
    .eq("id", input.id)
    .eq("user_id", userId)
    .maybeSingle();
  if (readErr) throw new Error(readErr.message);
  if (!existing) throw new Error("Connector not found.");

  const nextAuthType =
    input.authType !== undefined
      ? normalizeAuthType(input.authType)
      : (existing.auth_type as ConnectorAuthType);

  const nextHeaderName =
    nextAuthType === "header"
      ? validateHeaderName(
          input.authHeaderName !== undefined ? input.authHeaderName : existing.auth_header_name,
        )
      : null;
  if (nextAuthType === "header" && !nextHeaderName) {
    throw new Error("Custom header name is required for header auth.");
  }

  let nextSecret = existing.auth_secret;
  if (nextAuthType === "none") {
    nextSecret = null;
  } else if (typeof input.authSecret === "string") {
    const trimmed = input.authSecret.trim().slice(0, 4000);
    if (trimmed) nextSecret = trimmed;
  } else if (input.authSecret === null) {
    nextSecret = null;
  }

  const patch: Database["public"]["Tables"]["user_connectors"]["Update"] = {
    auth_type: nextAuthType,
    auth_header_name: nextHeaderName,
    auth_secret: nextSecret,
    updated_at: new Date().toISOString(),
  };

  if (input.name !== undefined) {
    const trimmed = input.name.trim().slice(0, 80);
    if (!trimmed) throw new Error("Connector name is required.");
    patch.name = trimmed;
  }
  if (input.endpointUrl !== undefined) {
    patch.endpoint_url = validateEndpointUrl(input.endpointUrl);
    if (patch.endpoint_url !== existing.endpoint_url) {
      patch.last_status = "untested";
      patch.last_error = null;
      patch.last_tested_at = null;
    }
  }
  if (input.allowedTools !== undefined || input.autoApprove !== undefined) {
    patch.allowed_tools = packAllowedToolsWithConfig(
      input.allowedTools ?? parseConnectorTools(existing.allowed_tools),
      input.autoApprove ?? extractConnectorAutoApprove(existing.allowed_tools),
    );
  }
  if (input.enabled !== undefined) {
    patch.enabled = Boolean(input.enabled);
  }

  const { data, error } = await sb
    .from("user_connectors")
    .update(patch)
    .eq("id", input.id)
    .eq("user_id", userId)
    .select("*")
    .single();
  if (error) throw new Error("Connector database request failed.");
  return toConnectorView(data);
}

export function setConnectorAutoApprove(
  userId: string,
  id: string,
  autoApprove: boolean,
  getDb = db,
) {
  return updateUserConnector(userId, { id, autoApprove }, getDb);
}

export async function setConnectorEnabled(
  userId: string,
  id: string,
  enabled: boolean,
): Promise<ConnectorView> {
  return updateUserConnector(userId, { id, enabled });
}

export async function deleteUserConnector(userId: string, id: string): Promise<void> {
  if (!isValidUuid(userId) || !isValidUuid(id)) throw new Error("Invalid connector ID.");
  const sb = await db();
  const { error } = await sb.from("user_connectors").delete().eq("id", id).eq("user_id", userId);
  if (error) throw new Error("Connector database request failed.");
}

export async function recordConnectorHealth(
  userId: string,
  id: string,
  status: "ok" | "error",
  errorMessage?: string | null,
  tools?: ConnectorToolDef[],
  getDb = db,
): Promise<ConnectorView | null> {
  if (!isValidUuid(userId) || !isValidUuid(id)) return null;
  const sb = await getDb();
  const patch = connectorHealthPatch(status, errorMessage);
  let revision: string | undefined;
  if (tools) {
    const { data: row, error } = await sb
      .from("user_connectors")
      .select("*")
      .eq("id", id)
      .eq("user_id", userId)
      .maybeSingle();
    if (error) throw new Error("Connector database request failed.");
    if (!row) return null;
    revision = row.updated_at;
    patch.allowed_tools = packAllowedToolsWithConfig(
      tools,
      extractConnectorAutoApprove(row.allowed_tools),
    );
  }
  const query = sb.from("user_connectors").update(patch).eq("id", id).eq("user_id", userId);
  if (revision) query.eq("updated_at", revision);
  const { data, error } = await query.select("*").maybeSingle();
  if (error) throw new Error("Connector database request failed.");
  return data ? toConnectorView(data) : null;
}

export function connectorHealthPatch(
  status: "ok" | "error",
  errorMessage?: string | null,
  tools?: ConnectorToolDef[],
) {
  const patch: Database["public"]["Tables"]["user_connectors"]["Update"] = {
    last_tested_at: new Date().toISOString(),
    last_status: status,
    last_error:
      status === "error" ? (errorMessage ?? "Connection check failed").slice(0, 500) : null,
    updated_at: new Date().toISOString(),
  };
  if (tools) {
    patch.allowed_tools = parseConnectorTools(tools) as unknown as NonNullable<Json>;
  }
  return patch;
}
