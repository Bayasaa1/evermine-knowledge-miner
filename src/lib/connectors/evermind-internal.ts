/**
 * Internal Evermind connector: exposes strictly read-only owner-scoped tools
 * for listing Minds, searching saved project outlines, and inspecting health.
 */
import type { ConnectorToolDef } from "@/lib/agent-types";
import {
  analyzeBrainHealth,
  attachedMindChoices,
  inspectAttachedMinds,
} from "@/lib/architect.server";
import { isValidUuid } from "@/lib/mind-id";

export const EVERMIND_INTERNAL_CONNECTOR_ID = "evermind:internal";
export const EVERMIND_INTERNAL_CONNECTOR_NAME = "Evermind Vault & Minds";

export const EVERMIND_INTERNAL_TOOLS: ConnectorToolDef[] = [
  {
    name: "evermind.list_minds",
    description: "List the signed-in user's owned Personas and Projects.",
    readOnly: true,
    inputSchema: { type: "object", properties: {}, additionalProperties: false },
  },
  {
    name: "evermind.search_knowledge",
    description:
      "Search the user's indexed project outlines (scope, keywords, chapters) by query string.",
    readOnly: true,
    inputSchema: {
      type: "object",
      properties: {
        query: { type: "string", description: "Search keywords" },
        projectId: { type: "string", description: "Optional project UUID filter" },
      },
      required: ["query"],
    },
  },
  {
    name: "evermind.inspect_health",
    description:
      "Inspect read-only brain health metrics for a project or attached Mind IDs (e.g. project:<uuid> or persona:<uuid>).",
    readOnly: true,
    inputSchema: {
      type: "object",
      properties: {
        projectId: { type: "string", description: "Optional owned project UUID" },
        attachedMindIds: {
          type: "array",
          items: { type: "string" },
          description: "Optional list of persona:<id> or project:<id>",
        },
      },
    },
  },
];

export async function executeEvermindInternalTool(
  userId: string,
  toolName: string,
  args: Record<string, unknown>,
): Promise<{ ok: boolean; data?: unknown; error?: string }> {
  if (toolName === "evermind.list_minds") {
    const minds = await attachedMindChoices(userId);
    return { ok: true, data: { minds } };
  }

  if (toolName === "evermind.search_knowledge") {
    const rawQuery = typeof args["query"] === "string" ? args["query"].trim().toLowerCase() : "";
    const projectId =
      typeof args["projectId"] === "string" && isValidUuid(args["projectId"])
        ? args["projectId"]
        : null;
    if (!rawQuery) {
      return { ok: false, error: "query is required" };
    }
    const terms = rawQuery
      .split(/\s+/)
      .filter((t) => t.length >= 2)
      .slice(0, 8);
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");

    // Read indexed project_outlines (never scan mind_vaults.payload with LIKE).
    let q = supabaseAdmin
      .from("project_outlines")
      .select("project_id, keywords, outline, updated_at")
      .eq("user_id", userId)
      .order("updated_at", { ascending: false })
      .limit(30);
    if (projectId) q = q.eq("project_id", projectId);

    const { data, error } = await q;
    if (error) return { ok: false, error: error.message };

    const matches = (data ?? [])
      .map((row) => {
        const keywords = Array.isArray(row.keywords) ? row.keywords.map(String) : [];
        const outlineObj =
          row.outline && typeof row.outline === "object" && !Array.isArray(row.outline)
            ? (row.outline as { videos?: Record<string, { title?: string; summary?: string }> })
            : {};
        const videoSummaries = Object.values(outlineObj.videos ?? {})
          .slice(0, 6)
          .map((v) => `${v?.title ?? ""}: ${v?.summary ?? ""}`.trim())
          .filter(Boolean);
        const haystack = `${keywords.join(" ")} ${JSON.stringify(row.outline ?? {})}`.toLowerCase();
        const score = terms.reduce((acc, term) => acc + (haystack.includes(term) ? 1 : 0), 0);
        return {
          projectId: row.project_id,
          summaries: videoSummaries.map((s) => s.slice(0, 200)),
          keywords: keywords.slice(0, 20),
          score,
        };
      })
      .filter((item) => item.score > 0 || terms.length === 0)
      .sort((a, b) => b.score - a.score)
      .slice(0, 8);

    return { ok: true, data: { query: rawQuery, matches } };
  }

  if (toolName === "evermind.inspect_health") {
    const projectId =
      typeof args["projectId"] === "string" && isValidUuid(args["projectId"])
        ? args["projectId"]
        : null;
    if (projectId) {
      const health = await analyzeBrainHealth(userId, projectId);
      return { ok: true, data: health };
    }
    const attachedIds = Array.isArray(args["attachedMindIds"])
      ? args["attachedMindIds"].filter((v): v is string => typeof v === "string").slice(0, 10)
      : [];
    const directives = await inspectAttachedMinds(userId, attachedIds);
    return { ok: true, data: { directives } };
  }

  return { ok: false, error: `Unknown internal tool: ${toolName}` };
}
