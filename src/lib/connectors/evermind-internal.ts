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
import { isPersonaMindId, isProjectMindId, isValidUuid } from "@/lib/mind-id";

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

  {
    name: "evermind.search_vault_knowledge",
    description: "Find cited knowledge across owned Minds or one project:<uuid> / persona:<uuid>.",
    readOnly: true,
    inputSchema: {
      type: "object",
      properties: {
        query: { type: "string" },
        mindId: { type: "string" },
        limit: { type: "integer", minimum: 1, maximum: 8, default: 6 },
      },
      required: ["query"],
    },
  },
  {
    name: "evermind.compare_minds",
    description: "Compare owned Minds' beliefs, decisions and evidence by topic.",
    readOnly: true,
    inputSchema: {
      type: "object",
      properties: {
        mindIds: {
          type: "array",
          minItems: 2,
          maxItems: 4,
          uniqueItems: true,
          items: { type: "string", description: "project:<uuid> or persona:<uuid>" },
        },
        topic: { type: "string" },
      },
      required: ["mindIds"],
    },
  },
  {
    name: "evermind.get_mining_health",
    description: "Count recent mining jobs and list failures, optionally by project UUID.",
    readOnly: true,
    inputSchema: { type: "object", properties: { projectId: { type: "string" } } },
  },
];

export async function executeEvermindInternalTool(
  userId: string,
  toolName: string,
  args: Record<string, unknown>,
  deps?: { db?: Db },
): Promise<{ ok: boolean; data?: unknown; error?: string }> {
  if (
    [
      "evermind.search_vault_knowledge",
      "evermind.compare_minds",
      "evermind.get_mining_health",
    ].includes(toolName)
  ) {
    const db = deps?.db ?? (await import("@/integrations/supabase/client.server")).supabaseAdmin;
    try {
      return toolName === "evermind.get_mining_health"
        ? await miningHealth(db, userId, args["projectId"])
        : await knowledge(db, userId, args, toolName === "evermind.compare_minds");
    } catch {
      return { ok: false, error: "Could not read owned Evermind data." };
    }
  }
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

type Db = typeof import("@/integrations/supabase/client.server").supabaseAdmin;
const clean = (v: unknown) => (typeof v === "string" ? v.trim() : "");
const valid = (id: unknown): id is string =>
  typeof id === "string" && (isProjectMindId(id) || isPersonaMindId(id));
const fail = (error: string) => ({ ok: false, error });

async function miningHealth(db: Db, userId: string, id: unknown) {
  let q = db
    .from("mining_jobs")
    .select("id,status,source_label,source_url,attempts,last_error,project_id,updated_at")
    .eq("user_id", userId)
    .order("updated_at", { ascending: false })
    .limit(200);
  if (id !== undefined) {
    if (!isValidUuid(id)) return fail("Invalid projectId");
    q = q.eq("project_id", id);
  }
  const { data: jobs } = await q.throwOnError();
  const count = (...statuses: string[]) => jobs.filter((j) => statuses.includes(j.status)).length;
  const counts = {
    active: count("running"),
    queued: count("queued"),
    paused: count("paused_quota", "paused_user"),
    completed: count("done"),
    failed: count("error", "abandoned"),
    stopped: count("stopped"),
    total: jobs.length,
  };
  const recentFailures = jobs
    .filter((j) => ["error", "abandoned"].includes(j.status))
    .slice(0, 8)
    .map((j) => ({
      id: j.id,
      sourceLabel: j.source_label,
      status: j.status,
      attempts: j.attempts,
      lastError: j.last_error?.slice(0, 200) ?? null,
      projectId: j.project_id,
      updatedAt: j.updated_at,
    }));
  return { ok: true, data: { counts, recentFailures } };
}

type Mind = { mindId: string; name: string; kind: "project" | "persona" };
type Category = "beliefs" | "decisionLogic" | "keywords" | "keyPoints";
function record(v: unknown): Record<string, unknown> {
  return v && typeof v === "object" && !Array.isArray(v) ? (v as Record<string, unknown>) : {};
}
function videoLink(video: Record<string, unknown>, source: Record<string, unknown>) {
  for (const url of [clean(video["url"]), clean(source["url"])]) {
    if (/^https?:\/\/[^\s]+$/i.test(url) && url.length <= 220) return url;
  }
  const id = clean(video["videoId"]);
  return /^[\w-]{1,100}$/.test(id) ? "https://www.youtube.com/watch?v=" + id : null;
}

async function knowledge(db: Db, userId: string, args: Record<string, unknown>, compare: boolean) {
  const query = clean(args[compare ? "topic" : "query"]);
  const filter = args["mindId"];
  const raw = compare ? args["mindIds"] : filter === undefined ? [] : [filter];
  if (!Array.isArray(raw) || raw.length > 4 || !raw.every(valid))
    return fail("Expected valid project:<uuid> or persona:<uuid> Mind IDs (maximum 4).");
  const ids = [...new Set(raw.map((id) => id.toLowerCase()))];
  if (compare && ids.length < 2) return fail("At least 2 distinct Minds are required.");
  if (!compare && !query) return fail("query is required");
  const terms = [...new Set(query.toLowerCase().split(/\s+/).filter(Boolean))].slice(0, 16);
  const score = (value: string) => {
    const lower = value.toLowerCase();
    return terms.filter((t) => lower.includes(t)).length;
  };
  const owned = new Map<string, Mind>();
  let projects = db.from("projects").select("id,title,persona_id").eq("user_id", userId);
  let personas = db.from("creator_personas").select("id,name").eq("user_id", userId);
  const projectIds = ids.filter(isProjectMindId).map((id) => id.slice(8));
  const personaIds = ids.filter(isPersonaMindId).map((id) => id.slice(8));
  if (ids.length) {
    projects = projects.in("id", projectIds);
    personas = personas.in("id", personaIds);
  }
  if (!ids.length || projectIds.length)
    for (const p of (await projects.throwOnError()).data) {
      const mindId = "project:" + p.id;
      owned.set(mindId, { mindId, name: p.title.slice(0, 220), kind: "project" });
    }
  if (!ids.length || personaIds.length)
    for (const p of (await personas.throwOnError()).data) {
      const mindId = "persona:" + p.id;
      owned.set(mindId, { mindId, name: p.name.slice(0, 220), kind: "persona" });
    }
  const resolved = ids.flatMap((id) => owned.get(id) ?? []);
  if (compare && resolved.length < 2)
    return fail("At least 2 owned Minds are required to compare.");

  async function evidence(scope?: Mind) {
    const items: {
      mindId: string;
      mindName: string;
      projectId: string | null;
      titleClipped: boolean;
      sourceTitle: string;
      videoUrl: string | null;
      snippet: string;
      score: number;
      category: Category;
    }[] = [];
    const id = scope?.mindId.slice(8);
    const linked =
      scope?.kind === "persona" && id
        ? (
            await db
              .from("projects")
              .select("id")
              .eq("user_id", userId)
              .eq("persona_id", id)
              .limit(40)
              .throwOnError()
          ).data.map((p) => p.id)
        : id
          ? [id]
          : [];
    function collect(
      mind: Mind,
      projectId: string | null,
      title: string,
      videoUrl: string | null,
      value: unknown,
    ) {
      const sourceTitle = title.slice(0, 120);
      let remaining = 4000;
      function visit(v: unknown, category: Category, depth: number) {
        if (--remaining < 0 || depth > 10) return;
        if (typeof v === "string") {
          const snippet = v.trim();
          if (snippet)
            items.push({
              mindId: mind.mindId,
              mindName: mind.name,
              projectId,
              titleClipped: title.length > 120,
              sourceTitle,
              videoUrl,
              snippet,
              score: score(title + " " + snippet),
              category,
            });
          return;
        }
        if (!v || typeof v !== "object") return;
        for (const [key, child] of Object.entries(v)) {
          if (remaining <= 0) break;
          if (/^(id|url|videoId|vaultId|sourceUrl|thumbnail|kind|type)$/i.test(key)) continue;
          visit(
            child,
            key === "beliefs" || key === "decisionLogic" || key === "keywords" ? key : category,
            depth + 1,
          );
        }
      }
      visit(value, "keyPoints", 0);
    }
    if (!scope || linked.length) {
      let outlines = db
        .from("project_outlines")
        .select("project_id,keywords,outline")
        .eq("user_id", userId)
        .order("updated_at", { ascending: false })
        .limit(30);
      if (scope) outlines = outlines.in("project_id", linked);
      for (const row of (await outlines.throwOnError()).data) {
        const mind = scope ?? owned.get("project:" + row.project_id);
        if (!mind) continue;
        const { videos, ...rest } = record(row.outline);
        collect(mind, row.project_id, mind.name, null, { keywords: row.keywords, ...rest });
        for (const video of Object.values(record(videos)).slice(0, 60)) {
          const v = record(video);
          collect(mind, row.project_id, clean(v["title"]) || mind.name, videoLink(v, {}), v);
        }
      }
      if (compare && scope) {
        const { data } = await db
          .from("mind_qa")
          .select("project_id,question,answer")
          .eq("user_id", userId)
          .in("project_id", linked)
          .order("updated_at", { ascending: false })
          .limit(30)
          .throwOnError();
        for (const row of data)
          collect(scope, row.project_id, scope.name, null, row.question + " — " + row.answer);
      }
    }
    let vaults = db
      .from("mind_vaults")
      .select("title,project_id,persona_id,payload")
      .eq("user_id", userId)
      .in("kind", compare ? ["mine", "core_brain"] : ["mine", "core_brain", "topics"])
      .order("updated_at", { ascending: false })
      .limit(30);
    if (scope && id) vaults = vaults.eq(scope.kind === "project" ? "project_id" : "persona_id", id);
    for (const row of (await vaults.throwOnError()).data) {
      const mind =
        scope ?? owned.get("project:" + row.project_id) ?? owned.get("persona:" + row.persona_id);
      if (!mind) continue;
      const p = record(row.payload),
        video = record(p["video"]),
        source = record(p["source"]),
        result = record(p["result"]);
      const body = [
        "summary",
        "knowledge",
        "knowledgeNodes",
        "topics",
        "core_brain",
        "beliefs",
        "decisionLogic",
        "keywords",
        "subconsciousness",
        "ownerBrain",
        "deepBrain",
        "keyPoints",
      ].flatMap((k) => [{ [k]: result[k] }, { [k]: p[k] }]);
      collect(
        mind,
        row.project_id,
        clean(video["title"]) || clean(source["label"]) || row.title || mind.name,
        videoLink(video, source),
        body,
      );
    }
    return items.sort((a, b) => b.score - a.score);
  }
  if (compare) {
    const minds = [];
    for (const mind of resolved) {
      const items = await evidence(mind);
      const take = (category: Category, max: number) =>
        [
          ...new Set(
            items.filter((i) => i.category === category).map((i) => i.snippet.slice(0, 220)),
          ),
        ].slice(0, max);
      const citations = Array.from(
        new Map(
          items.map((i) => [
            JSON.stringify([i.sourceTitle, i.videoUrl]),
            { title: i.sourceTitle, url: i.videoUrl },
          ]),
        ).values(),
      ).slice(0, 4);
      minds.push({
        ...mind,
        beliefs: take("beliefs", 5),
        decisionLogic: take("decisionLogic", 4),
        keywords: take("keywords", 10),
        keyPoints: take("keyPoints", 6),
        citations,
      });
    }
    return {
      ok: true,
      data: { topic: query || null, minds, missingMindIds: ids.filter((id) => !owned.has(id)) },
    };
  }
  const limit =
    typeof args["limit"] === "number" && Number.isFinite(args["limit"])
      ? Math.max(1, Math.min(8, Math.floor(args["limit"])))
      : 6;
  const matches =
    ids.length && !resolved.length ? [] : (await evidence(resolved[0])).filter((i) => i.score);
  const snippets = [];
  let truncated = matches.length > limit;
  for (const { category, titleClipped, snippet, ...item } of matches.slice(0, limit)) {
    const lower = snippet.toLowerCase();
    const hits = terms.map((term) => lower.indexOf(term)).filter((pos) => pos >= 0);
    const start = hits.length
      ? Math.max(0, Math.min(Math.min(...hits) - 80, snippet.length - 300))
      : 0;
    const next = { ...item, snippet: snippet.slice(start, start + 300) };
    if (JSON.stringify([...snippets, next]).length > 6000) {
      truncated = true;
      break;
    }
    if (titleClipped || snippet.length > 300) truncated = true;
    snippets.push(next);
  }
  return { ok: true, data: { query, totalMatches: matches.length, snippets, truncated } };
}
