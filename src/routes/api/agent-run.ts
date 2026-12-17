import { agentRunErrorResponse } from "@/lib/agent-run-error";
/**
 * Autonomous Evermind Agent API route.
 * Handles run creation, bounded stepping, human approval/rejection, and cancellation.
 */
import { createFileRoute } from "@tanstack/react-router";
import { guardApi } from "@/lib/api-guard.server";
import { isValidUuid } from "@/lib/mind-id";

export const Route = createFileRoute("/api/agent-run")({
  server: {
    handlers: {
      GET: async ({ request }) => {
        const auth = await guardApi(request, "agent-run", 30);
        if (auth instanceof Response) return auth;

        const url = new URL(request.url);
        const runId = url.searchParams.get("runId");
        const runsDb = await import("@/lib/agent-runs-db.server");

        try {
          if (runId !== null) {
            if (!isValidUuid(runId)) {
              return Response.json({ error: "Invalid runId" }, { status: 400 });
            }
            const trace = await runsDb.loadAgentRunTrace(auth.userId, runId);
            if (!trace) {
              return Response.json({ error: "Agent run not found" }, { status: 404 });
            }
            return Response.json(trace);
          }
          const requested = Number(url.searchParams.get("limit")?.trim() || 20);
          const limit = Number.isFinite(requested)
            ? Math.max(1, Math.min(50, Math.trunc(requested)))
            : 20;
          const runs = await runsDb.listAgentRuns(auth.userId, limit);
          return Response.json({ runs });
        } catch (err) {
          const msg = err instanceof Error ? err.message : "Failed to load agent runs.";
          return Response.json({ error: msg }, { status: 500 });
        }
      },
      POST: async ({ request }) => {
        const auth = await guardApi(request, "agent-run", 20);
        if (auth instanceof Response) return auth;

        let body: Record<string, unknown>;
        try {
          body = (await request.json()) as Record<string, unknown>;
        } catch {
          return Response.json({ error: "Invalid JSON body" }, { status: 400 });
        }

        if (!body || typeof body !== "object" || Array.isArray(body)) {
          return Response.json({ error: "Invalid JSON body" }, { status: 400 });
        }
        const action = typeof body["action"] === "string" ? body["action"] : "";
        const rawLang = typeof body["lang"] === "string" ? body["lang"] : "en";
        const lang = rawLang === "mn" || rawLang === "ko" ? rawLang : "en";

        try {
          const { parseAiSelection } = await import("@/lib/user-ai.server");
          const selection = parseAiSelection(body["providerId"], body["modelOverride"]);
          if (!selection) return Response.json({ error: "Invalid AI selection" }, { status: 400 });
          const agent = await import("@/lib/evermind-agent.server");

          const connectorIds = Array.isArray(body["connectorIds"])
            ? body["connectorIds"].filter((id): id is string => typeof id === "string")
            : undefined;
          const selectedMindIds = body["selectedMindIds"];
          if (
            (action === "start" || action === "rerun") &&
            selectedMindIds !== undefined &&
            (!Array.isArray(selectedMindIds) ||
              selectedMindIds.length > 4 ||
              selectedMindIds.some((id) => typeof id !== "string" || !id.trim()))
          )
            return Response.json({ error: "Invalid Mind selection" }, { status: 400 });
          if (action === "start") {
            const goal = typeof body["goal"] === "string" ? body["goal"].trim() : "";
            if (!goal) {
              return Response.json({ error: "Agent goal is required" }, { status: 400 });
            }
            const operatorMindId =
              typeof body["operatorMindId"] === "string" ? body["operatorMindId"] : undefined;
            const bundle = await agent.startAutonomousRun(auth.userId, {
              ...selection,
              goal,
              operatorMindId,
              connectorIds,
              selectedMindIds: selectedMindIds as string[] | undefined,
              lang,
            });
            return Response.json(bundle, { status: 201 });
          }

          const runId = typeof body["runId"] === "string" ? body["runId"] : "";
          if (!isValidUuid(runId)) {
            return Response.json({ error: "Invalid runId" }, { status: 400 });
          }

          if (action === "rerun") {
            const bundle = await agent.rerunAutonomousRun(auth.userId, runId, {
              ...selection,
              lang,
              connectorIds,
              selectedMindIds: selectedMindIds as string[] | undefined,
            });
            return Response.json(bundle, { status: 201 });
          }

          if (action === "step") {
            const bundle = await agent.stepAutonomousRun(auth.userId, runId, lang, selection);
            return Response.json(bundle);
          }

          if (action === "approve") {
            const stepIndex =
              typeof body["stepIndex"] === "number" ? body["stepIndex"] : Number.NaN;
            if (!Number.isInteger(stepIndex) || stepIndex < 0) {
              return Response.json({ error: "Invalid stepIndex" }, { status: 400 });
            }
            const bundle = await agent.approveAgentAction(
              auth.userId,
              runId,
              stepIndex,
              lang,
              selection,
            );
            return Response.json(bundle);
          }

          if (action === "reject") {
            const stepIndex =
              typeof body["stepIndex"] === "number" ? body["stepIndex"] : Number.NaN;
            if (!Number.isInteger(stepIndex) || stepIndex < 0) {
              return Response.json({ error: "Invalid stepIndex" }, { status: 400 });
            }
            const reason = typeof body["reason"] === "string" ? body["reason"] : "";
            const bundle = await agent.rejectAgentAction(
              auth.userId,
              runId,
              stepIndex,
              reason,
              lang,
              selection,
            );
            return Response.json(bundle);
          }

          if (action === "cancel") {
            const run = await agent.cancelAutonomousRun(auth.userId, runId);
            if (!run) {
              return Response.json({ error: "Agent run not found" }, { status: 404 });
            }
            if (run.status !== "cancelled") {
              return Response.json({ error: "Agent run cannot be cancelled." }, { status: 409 });
            }
            return Response.json({ run });
          }

          return Response.json({ error: "Unknown action" }, { status: 400 });
        } catch (err) {
          const { aiErrorResponse } = await import("@/lib/user-ai.server");
          return agentRunErrorResponse(err, aiErrorResponse);
        }
      },
    },
  },
});
