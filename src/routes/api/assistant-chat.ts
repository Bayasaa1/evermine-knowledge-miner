import { createFileRoute } from "@tanstack/react-router";
import { guardApi } from "@/lib/api-guard.server";
import { aiErrorResponse } from "@/lib/user-ai.server";
import {
  AssistantError,
  loadAssistantWorkspace,
  sendAssistantMessage,
  clearAssistantThread,
} from "@/lib/assistant-chat.server";
function handler(limit: number, action: (id: string, request: Request) => Promise<unknown>) {
  return async ({ request }: { request: Request }) => {
    const auth = await guardApi(request, "assistant-chat", limit);
    if (auth instanceof Response) return auth;
    try {
      return Response.json(await action(auth.userId, request));
    } catch (e) {
      if (e instanceof AssistantError)
        return Response.json({ error: e.message }, { status: e.status });
      return aiErrorResponse(e);
    }
  };
}
export const Route = createFileRoute("/api/assistant-chat")({
  server: {
    handlers: {
      GET: handler(30, (id) => loadAssistantWorkspace(id)),
      POST: handler(20, async (id, r) =>
        sendAssistantMessage(id, await r.json().catch(() => null)),
      ),
      DELETE: handler(10, (id) => clearAssistantThread(id)),
    },
  },
});
