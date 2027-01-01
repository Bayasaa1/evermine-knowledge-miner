import { runtimeValue } from "../worker-context.server";
import type { ConnectorExecutionRecord } from "../connectors-db.server";
import { DRIVE_URL, driveTools } from "./drive";

const enc = new TextEncoder();
async function driveKey() {
  const secret = runtimeValue("DRIVE_ENCRYPTION_KEY") || runtimeValue("SUPABASE_SERVICE_ROLE_KEY");
  if (!secret) throw new Error("Drive unavailable");
  const material = await crypto.subtle.importKey("raw", enc.encode(secret), "HKDF", false, [
    "deriveKey",
  ]);
  return crypto.subtle.deriveKey(
    {
      name: "HKDF",
      salt: enc.encode("evermind-drive-v1"),
      info: enc.encode(DRIVE_URL),
      hash: "SHA-256",
    },
    material,
    { name: "AES-GCM", length: 256 },
    false,
    ["encrypt", "decrypt"],
  );
}
export async function sealDrive(userId: string, token: string) {
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const data = await crypto.subtle.encrypt(
    { name: "AES-GCM", iv, additionalData: enc.encode(userId) },
    await driveKey(),
    enc.encode(token),
  );
  return btoa(String.fromCharCode(...iv, ...new Uint8Array(data)));
}
export async function driveRequest(
  token: string,
  tool: string,
  args: Record<string, unknown>,
  transport: typeof fetch = fetch,
) {
  const name = typeof args["name"] === "string" ? args["name"].trim().slice(0, 200) : "";
  const write = tool === "drive_create_folder";
  if ((!write && tool !== "drive_list") || (write && !name))
    throw new Error("Invalid Drive action");
  const url = new URL(DRIVE_URL);
  const fields = "id,name,mimeType,webViewLink";
  url.searchParams.set("fields", write ? fields : "files(" + fields + ")");
  if (!write) {
    url.searchParams.set("pageSize", "50");
    url.searchParams.set(
      "q",
      "trashed = false" +
        (name
          ? " and name contains '" + name.replaceAll("\\", "\\\\").replaceAll("'", "\\'") + "'"
          : ""),
    );
  }
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 10000);
  try {
    const res = await transport(url, {
      method: write ? "POST" : "GET",
      headers: { Authorization: "Bearer " + token, "Content-Type": "application/json" },
      ...(write
        ? { body: JSON.stringify({ name, mimeType: "application/vnd.google-apps.folder" }) }
        : {}),
      signal: controller.signal,
      redirect: "manual",
      cache: "no-store",
    });
    if (!res.ok)
      throw new Error(
        res.status === 401
          ? "Reconnect Google Drive"
          : res.status === 403
            ? "Drive API or permission unavailable"
            : "Drive unavailable",
      );
    const data = (await res.json()) as { files?: unknown[]; id?: string };
    if (write ? !data.id : !Array.isArray(data.files)) throw new Error("Unexpected Drive response");
    return data;
  } finally {
    clearTimeout(timer);
  }
}
export async function executeDrive(
  c: ConnectorExecutionRecord,
  tool: string,
  args: Record<string, unknown>,
  transport?: typeof fetch,
) {
  if (c.endpointUrl !== DRIVE_URL || !c.authSecret) throw new Error("Reconnect Google Drive");
  const raw = Uint8Array.from(atob(c.authSecret), (ch) => ch.charCodeAt(0));
  const bytes = await crypto.subtle.decrypt(
    { name: "AES-GCM", iv: raw.slice(0, 12), additionalData: enc.encode(c.userId) },
    await driveKey(),
    raw.slice(12),
  );
  return driveRequest(new TextDecoder().decode(bytes), tool, args, transport);
}
export async function connectDrive(userId: string, value: unknown) {
  const db = await import("../connectors-db.server");
  const fail = (status: number) => Response.json({ error: "Drive unavailable" }, { status });
  if (!(await db.canUseExternalConnectors(userId))) return fail(403);
  if (typeof value !== "string" || !value || value.length > 2700 || /\s/.test(value))
    return fail(400);
  try {
    await driveRequest(value, "drive_list", {});
  } catch {
    return fail(424);
  }
  try {
    const authSecret = await sealDrive(userId, value);
    const old = (await db.listUserConnectors(userId)).find(
      (c) => c.endpointUrl === DRIVE_URL && c.kind === "mcp_server",
    );
    const input = {
      name: "Google Drive",
      authType: "bearer" as const,
      authSecret,
      allowedTools: driveTools,
      enabled: true,
      autoApprove: false,
    };
    const saved = old
      ? await db.updateUserConnector(userId, { ...input, id: old.id })
      : await db.createUserConnector(userId, {
          ...input,
          kind: "mcp_server",
          endpointUrl: DRIVE_URL,
        });
    await db.recordConnectorHealth(userId, saved.id, "ok", null, driveTools);
    return Response.json({ ok: true });
  } catch {
    return fail(500);
  }
}
