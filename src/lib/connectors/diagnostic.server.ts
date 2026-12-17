import * as store from "../connectors-db.server";
import { isValidUuid } from "../mind-id";
import { testConnectorConnection } from "./registry";
export async function runConnectorDiagnostic(
  userId: string,
  body: unknown,
  db: Pick<typeof store, "getConnectorForExecution" | "recordConnectorHealth"> = store,
  fetchImpl?: typeof fetch,
) {
  const input = body as { connectorId?: unknown; id?: unknown } | null;
  const id = input?.connectorId ?? input?.id;
  if (typeof id !== "string" || !isValidUuid(id))
    return Response.json({ error: "Invalid connector ID" }, { status: 400 });
  try {
    const connector = await db.getConnectorForExecution(userId, id);
    if (!connector || connector.userId !== userId)
      return Response.json({ error: "Connector not found" }, { status: 404 });
    const result = await testConnectorConnection(connector, fetchImpl);
    await db.recordConnectorHealth(
      userId,
      id,
      result.status,
      result.error ?? null,
      result.ok ? result.tools : undefined,
    );
    return Response.json(result);
  } catch {
    return Response.json({ error: "Connector diagnostic failed" }, { status: 500 });
  }
}
