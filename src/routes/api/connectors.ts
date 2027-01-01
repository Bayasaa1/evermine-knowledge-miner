/**
 * Connectors CRUD & health-check API route.
 * Secrets are write-only; GET and POST responses always return masked summaries.
 */
import { createFileRoute } from "@tanstack/react-router";
import { guardApi } from "@/lib/api-guard.server";
import { isValidUuid } from "@/lib/mind-id";

export const Route = createFileRoute("/api/connectors")({
  server: {
    handlers: {
      GET: async ({ request }) => {
        const auth = await guardApi(request, "connectors", 30);
        if (auth instanceof Response) return auth;
        try {
          const { listUserConnectors } = await import("@/lib/connectors-db.server");
          const connectors = await listUserConnectors(auth.userId);
          return Response.json({ connectors });
        } catch (err) {
          const msg = err instanceof Error ? err.message : "Failed to load connectors.";
          return Response.json({ error: msg }, { status: 500 });
        }
      },
      POST: async ({ request }) => {
        const auth = await guardApi(request, "connectors", 30);
        if (auth instanceof Response) return auth;

        let body: Record<string, unknown>;
        try {
          body = (await request.json()) as Record<string, unknown>;
        } catch {
          return Response.json({ error: "Invalid JSON body" }, { status: 400 });
        }

        if (!body) return Response.json({ error: "Invalid body" }, { status: 400 });
        const action = typeof body["action"] === "string" ? body["action"] : "";
        if (action === "googleDrive") {
          if (body["owner"] !== auth.userId)
            return Response.json({ error: "Account changed" }, { status: 409 });
          const { connectDrive } = await import("@/lib/connectors/drive.server");
          return connectDrive(auth.userId, body["providerToken"]);
        }
        if (action === "test") {
          const { runConnectorDiagnostic } = await import("@/lib/connectors/diagnostic.server");
          return runConnectorDiagnostic(auth.userId, body);
        }
        const db = await import("@/lib/connectors-db.server");

        try {
          const autoApprove = body["autoApprove"];
          if (autoApprove !== undefined && typeof autoApprove !== "boolean")
            return Response.json({ error: "Invalid autoApprove" }, { status: 400 });
          if (action === "create") {
            const connector = await db.createUserConnector(auth.userId, {
              autoApprove,
              kind: body["kind"] as never,
              name: typeof body["name"] === "string" ? body["name"] : "",
              endpointUrl: typeof body["endpointUrl"] === "string" ? body["endpointUrl"] : "",
              authType: body["authType"] as never,
              authHeaderName:
                typeof body["authHeaderName"] === "string" ? body["authHeaderName"] : null,
              authSecret: typeof body["authSecret"] === "string" ? body["authSecret"] : null,
              allowedTools: Array.isArray(body["allowedTools"])
                ? (body["allowedTools"] as never)
                : undefined,
              enabled: typeof body["enabled"] === "boolean" ? body["enabled"] : true,
            });
            return Response.json({ connector }, { status: 201 });
          }

          const id = typeof body["id"] === "string" ? body["id"] : "";
          if (!isValidUuid(id)) {
            return Response.json({ error: "Invalid connector id" }, { status: 400 });
          }

          if (action === "update") {
            const connector = await db.updateUserConnector(auth.userId, {
              autoApprove,
              id,
              ...(typeof body["name"] === "string" ? { name: body["name"] } : {}),
              ...(typeof body["endpointUrl"] === "string"
                ? { endpointUrl: body["endpointUrl"] }
                : {}),
              ...(body["authType"] !== undefined ? { authType: body["authType"] as never } : {}),
              ...(body["authHeaderName"] !== undefined
                ? {
                    authHeaderName:
                      typeof body["authHeaderName"] === "string" ? body["authHeaderName"] : null,
                  }
                : {}),
              ...(body["authSecret"] !== undefined
                ? { authSecret: typeof body["authSecret"] === "string" ? body["authSecret"] : null }
                : {}),
              ...(Array.isArray(body["allowedTools"])
                ? { allowedTools: body["allowedTools"] as never }
                : {}),
              ...(typeof body["enabled"] === "boolean" ? { enabled: body["enabled"] } : {}),
            });
            return Response.json({ connector });
          }

          if (action === "toggleAutoApprove") {
            if (typeof autoApprove !== "boolean")
              return Response.json({ error: "Expected boolean autoApprove" }, { status: 400 });
            return Response.json({
              connector: await db.setConnectorAutoApprove(auth.userId, id, autoApprove),
            });
          }
          if (action === "toggle") {
            const enabled = body["enabled"] === true;
            const connector = await db.setConnectorEnabled(auth.userId, id, enabled);
            return Response.json({ connector });
          }

          if (action === "delete") {
            await db.deleteUserConnector(auth.userId, id);
            return Response.json({ deleted: true });
          }

          return Response.json({ error: "Unknown action" }, { status: 400 });
        } catch (err) {
          const msg = err instanceof Error ? err.message : "Connector request failed.";
          const status =
            msg === db.CONNECTOR_ADMIN_ONLY
              ? 403
              : /invalid|required|unsupported|not found/i.test(msg)
                ? 400
                : 500;
          return Response.json({ error: msg }, { status });
        }
      },
    },
  },
});
