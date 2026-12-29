import { createFileRoute } from "@tanstack/react-router";
import { guardApi, rateLimit } from "@/lib/api-guard.server";
import { aiErrorResponse } from "@/lib/user-ai.server";
import { mutateCouncilTask } from "@/lib/council-tasks.server";
import { NVIDIA_API_ROUTE_TIMEOUT_MS } from "@/lib/nvidia-council";
import {
  CouncilError,
  CouncilTimeout,
  runWithTimeout,
  councilRequest,
  assertCouncilFounder,
  clearCouncilThread,
  loadCouncilWorkspace,
  runNvidiaConnectionDiagnostic,
  sendCouncilMessage,
  type SendCouncilInput,
} from "@/lib/ai-council.server";

export const Route = createFileRoute("/api/ai-council")({
  server: {
    handlers: {
      GET: async ({ request }) => {
        const auth = await guardApi(request, "ai-council", 30);
        if (auth instanceof Response) return auth;
        const headers = { "Cache-Control": "private, no-store" };
        const fail = (status: number, code: string) => Response.json({ code }, { status, headers });
        let stage = "FOUNDER";
        try {
          const denied = await runWithTimeout(5000, () =>
            assertCouncilFounder(request, auth.userId),
          );
          if (denied)
            return fail(denied.status, denied.status === 503 ? "FOUNDER_ERROR" : "FOUNDER_DENIED");
          stage = "WORKSPACE";
          return Response.json(await loadCouncilWorkspace(auth.userId, councilRequest(request)), {
            headers,
          });
        } catch (err) {
          if (err instanceof CouncilTimeout) return fail(504, stage + "_TIMEOUT");
          if (err instanceof CouncilError) return fail(err.status, "PROVIDERS_UNAVAILABLE");
          return fail(500, stage + "_ERROR");
        }
      },
      POST: async ({ request }) => {
        const auth = await guardApi(request, "ai-council", 15);
        if (auth instanceof Response) return auth;
        const denied = await assertCouncilFounder(request, auth.userId);
        if (denied) return denied;
        let body: SendCouncilInput | null = null;
        try {
          body = (await request.json()) as SendCouncilInput;
        } catch {
          return Response.json({ error: "Invalid JSON body" }, { status: 400 });
        }
        try {
          const deps = councilRequest(request);
          if (body?.action === "test_nvidia") {
            const limited = rateLimit("ai-council-nvidia-test", auth.userId, 6);
            if (limited) return limited;
            const diagnostic = await runNvidiaConnectionDiagnostic(auth.userId, {
              ...deps,
              signal: request.signal,
            });
            return Response.json(diagnostic, {
              headers: { "Cache-Control": "private, no-store" },
            });
          }
          const isSingleNvidiaTurn =
            body?.mode !== "roundtable" &&
            body?.mode !== "debate" &&
            (body?.retryMemberId === "nvidia" ||
              (Array.isArray(body?.selectedMembers) &&
                body.selectedMembers.length === 1 &&
                body.selectedMembers[0] === "nvidia"));
          const runSend = () =>
            sendCouncilMessage(auth.userId, body, { ...deps, signal: request.signal });
          const result = isSingleNvidiaTurn
            ? await runWithTimeout(NVIDIA_API_ROUTE_TIMEOUT_MS, runSend)
            : await runSend();
          // The saved agent message ID is also the immutable task ID. No
          // client-provided title or prompt can replace the plan on approval.
          for (const message of result.messages) {
            const plan = message.meta?.actionPlan;
            if (plan && message.role === "agent" && message.meta?.status === "ok") {
              await mutateCouncilTask(
                auth.userId,
                { ...plan, action: "create_pending", taskId: message.id },
                deps.db,
              );
            }
          }
          return Response.json(result, { headers: { "Cache-Control": "private, no-store" } });
        } catch (err) {
          if (err instanceof CouncilTimeout) {
            return Response.json(
              { error: err.message, code: "API_ROUTE_TIMEOUT" },
              { status: 504, headers: { "Cache-Control": "private, no-store" } },
            );
          }
          if (err instanceof CouncilError) {
            return Response.json({ error: err.message }, { status: err.status });
          }
          return aiErrorResponse(err);
        }
      },
      DELETE: async ({ request }) => {
        const auth = await guardApi(request, "ai-council", 10);
        if (auth instanceof Response) return auth;
        const denied = await assertCouncilFounder(request, auth.userId);
        if (denied) return denied;
        try {
          return Response.json(await clearCouncilThread(auth.userId, councilRequest(request)));
        } catch (err) {
          if (err instanceof CouncilError) {
            return Response.json({ error: err.message }, { status: err.status });
          }
          return aiErrorResponse(err);
        }
      },
    },
  },
});
