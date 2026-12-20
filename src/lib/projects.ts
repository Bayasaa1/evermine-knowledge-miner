/**
 * Projects: a creator owns unlimited Projects, and each Project holds content of
 * two kinds:
 *   VISUAL_CONTENT — playable YouTube videos shown in the public TikTok-style feed.
 *   TRAINING_ONLY  — long-form training material that feeds the AI brain but never
 *                    appears in the public feed.
 */
import { supabase } from "@/integrations/supabase/client";
import { currentOwnerId, NOT_SIGNED_IN } from "@/lib/owner";
import type { Json } from "@/integrations/supabase/types";
import type { CreationCategory } from "@/lib/creation-category";
import { loadAccountHandles } from "@/lib/account-handles";
import { readFeedRows, withFeedDeadline, type FeedOrder } from "@/lib/feed-request";

export type ContentKind = "VISUAL_CONTENT" | "TRAINING_ONLY";
export type SubtitleCue = { timestamp: string; speech: string; speaker: string; role: string };

export type Project = {
  id: string;
  user_id: string;
  title: string;
  description: string;
  cover_url: string | null;
  creator_name: string;
  creator_avatar_url: string | null;
  price: number;
  currency: string;
  published: boolean;
  /** Creator-wide subscription lengths mirrored onto each project. */
  plan_tiers?: Json;
  persona_id: string | null;
  /** How much AI the owner allows in chat: where the slider starts, and its cap. */
  ai_level_default?: number;
  ai_level_max?: number;
  view_count: number;
  created_at: string;
  updated_at: string;
};

/** One mined moment aligned to the playing video. */
export type TimelineMark = {
  t: number;
  label: string;
  emotion?: string;
};

export type ProjectContent = {
  id: string;
  project_id: string;
  user_id: string;
  kind: ContentKind;
  /** Creation type this video was mined as (knowledge/robot/voice/sales/gaming). */
  category: CreationCategory;
  youtube_id: string;
  source_url: string;
  title: string;
  description: string;
  tags: string[];
  timeline: TimelineMark[];
  emotion_timeline: TimelineMark[];
  transcript: SubtitleCue[];
  mind_id: string;
  view_count: number;
  /** Creator-controlled order inside the project: earlier/older to later/newer. */
  sequence_index: number;
  created_at: string;
  updated_at: string;
};

const PROJECT_COLS =
  "id,user_id,title,description,cover_url,creator_name,creator_avatar_url,price,currency,published,persona_id,ai_level_default,ai_level_max,view_count,created_at,updated_at";
const CONTENT_COLS =
  "id,project_id,user_id,kind,category,youtube_id,source_url,title,description,tags,timeline,emotion_timeline,transcript,mind_id,view_count,sequence_index,source_type,created_at,updated_at";

export async function listMyProjects(userId: string): Promise<Project[]> {
  // My Vaults is not a public-project lookup. Refuse stale or caller-supplied
  // account ids even though published projects are readable in the news feed.
  const { data: auth } = await supabase.auth.getUser();
  if (!auth.user || auth.user.id !== userId) return [];
  const { data } = await supabase
    .from("projects")
    .select(PROJECT_COLS)
    .eq("user_id", userId)
    .order("created_at", { ascending: true });
  return (data as Project[] | null) ?? [];
}

export async function createProject(
  userId: string,
  input: {
    title: string;
    description?: string;
    creatorName?: string;
    creatorAvatarUrl?: string | null;
    price?: number;
    personaId?: string | null;
  },
): Promise<{ project: Project | null; error: string | null }> {
  const owner = await currentOwnerId();
  if (!owner || owner !== userId) return { project: null, error: NOT_SIGNED_IN };
  const { data, error } = await supabase
    .from("projects")
    .insert({
      user_id: userId,
      title: input.title.trim() || "Untitled Project",
      description: input.description?.trim() ?? "",
      creator_name: input.creatorName?.trim() || "Evermind creator",
      creator_avatar_url: input.creatorAvatarUrl ?? null,
      price: input.price ?? 0,
      persona_id: input.personaId ?? null,
      // Private until the creator deliberately shares it.
      published: false,
    })
    .select(PROJECT_COLS)
    .single();
  return { project: (data as Project | null) ?? null, error: error?.message ?? null };
}

/**
 * The creator's existing card for one YouTube video, if any. Re-mining a video
 * must refresh that card instead of creating a second project + duplicate feed
 * entry for the same source.
 */
export async function findContentByVideo(
  userId: string,
  youtubeId: string,
): Promise<ProjectContent | null> {
  if (!youtubeId) return null;
  const { data } = await supabase
    .from("project_content")
    .select(CONTENT_COLS)
    .eq("user_id", userId)
    .eq("youtube_id", youtubeId)
    .order("created_at", { ascending: true })
    .limit(1);
  const rows = normalizeMany(data);
  return rows[0] ?? null;
}

export async function updateProject(id: string, patch: Partial<Project>): Promise<string | null> {
  const owner = await currentOwnerId();
  if (!owner) return NOT_SIGNED_IN;
  const { error } = await supabase.from("projects").update(patch as never).eq("id", id).eq("user_id", owner);
  return error?.message ?? null;
}

export async function deleteProject(id: string): Promise<string | null> {
  const owner = await currentOwnerId();
  if (!owner) return NOT_SIGNED_IN;
  const { error } = await supabase.from("projects").delete().eq("id", id).eq("user_id", owner);
  return error?.message ?? null;
}

export async function listProjectContent(projectId: string): Promise<ProjectContent[]> {
  const { data } = await supabase
    .from("project_content")
    .select(CONTENT_COLS)
    .eq("project_id", projectId)
    .order("created_at", { ascending: false });
  return normalizeMany(data);
}

export async function addProjectContent(
  userId: string,
  input: {
    projectId: string;
    kind: ContentKind;
    youtubeId: string;
    sourceUrl: string;
    title: string;
    description?: string;
    tags?: string[];
    timeline?: TimelineMark[];
    emotionTimeline?: Json;
    transcript?: SubtitleCue[];
  },
): Promise<string | null> {
  const owner = await currentOwnerId();
  if (!owner || owner !== userId) return NOT_SIGNED_IN;
  const { error } = await supabase.from("project_content").insert({
    project_id: input.projectId,
    user_id: userId,
    kind: input.kind,
    youtube_id: input.youtubeId,
    source_url: input.sourceUrl,
    title: input.title.trim() || "Untitled clip",
    description: input.description?.trim() ?? "",
    tags: input.tags ?? [],
    timeline: input.timeline ?? [],
    emotion_timeline: input.emotionTimeline ?? [],
    transcript: input.transcript ?? [],
  });
  return error?.message ?? null;
}

/** Projects that belong to one persona (or the master account when null). */
export async function listProjectsByPersona(userId: string, personaId: string | null): Promise<Project[]> {
  const all = await listMyProjects(userId);
  return all.filter((p) => (p.persona_id ?? null) === personaId);
}

/** Edits the editable metadata of one mined video card. */
export async function updateProjectContent(
  id: string,
  patch: {
    title?: string;
    description?: string;
    tags?: string[];
    kind?: ContentKind;
    transcript?: SubtitleCue[];
    emotionTimeline?: Json;
  },
): Promise<string | null> {
  const { emotionTimeline, ...rest } = patch;
  const owner = await currentOwnerId();
  if (!owner) return NOT_SIGNED_IN;
  const { error } = await supabase
    .from("project_content")
    .update({
      ...rest,
      ...(patch.transcript ? { transcript: patch.transcript as unknown as NonNullable<Json> } : {}),
      ...(emotionTimeline ? { emotion_timeline: emotionTimeline as NonNullable<Json> } : {}),
    })
    .eq("id", id)
    .eq("user_id", owner);
  return error?.message ?? null;
}

/** Moves one video one place earlier or later in its creator-defined sequence. */
export async function moveProjectContentSequence(
  id: string,
  direction: "earlier" | "later",
): Promise<string | null> {
  const owner = await currentOwnerId();
  if (!owner) return NOT_SIGNED_IN;
  const { error } = await supabase.rpc("swap_project_content_sequence", {
    _content_id: id,
    _direction: direction,
  });
  return error?.message ?? null;
}

/** Moves one mined video card into another project of the same owner. */
export async function moveProjectContent(id: string, projectId: string): Promise<string | null> {
  const owner = await currentOwnerId();
  if (!owner) return NOT_SIGNED_IN;
  const { error } = await supabase
    .from("project_content")
    .update({ project_id: projectId })
    .eq("id", id)
    .eq("user_id", owner);
  return error?.message ?? null;
}

export async function deleteProjectContent(id: string): Promise<string | null> {
  const owner = await currentOwnerId();
  if (!owner) return NOT_SIGNED_IN;
  const { error } = await supabase.from("project_content").delete().eq("id", id).eq("user_id", owner);
  return error?.message ?? null;
}

/** Public playable clips for the vertical feed, newest first. */
export async function listPublicVisualContent(limit = 60): Promise<
  Array<ProjectContent & { project: Pick<Project, "id" | "title" | "creator_name" | "creator_avatar_url" | "price" | "currency"> | null }>
> {
  const { data, error } = await supabase
    .from("project_content")
    // Only clips whose parent project is published reach the public feed.
    .select(`${CONTENT_COLS},projects!inner(id,user_id,title,creator_name,creator_avatar_url,price,currency,published,plan_tiers)`)
    .eq("kind", "VISUAL_CONTENT")
    .eq("projects.published", true)
    .order("created_at", { ascending: false })
    .limit(limit);
  if (error) throw error;
  const rows = (data as unknown as Array<Record<string, unknown>> | null) ?? [];
  return rows.map((row) => ({
    ...(normalizeOne(row) as ProjectContent),
    project: (row["projects"] as Project | null) ?? null,
  }));
}

/**
 * Feed listing without the heavy mined arrays. Transcripts alone can be
 * hundreds of lines per video, so the scroll list stays light and each card
 * pulls its own subtitles/timeline only when it is the one being watched.
 */
const BASE_CONTENT =
  "id,project_id,user_id,kind,youtube_id,source_url,title,description,tags,mind_id,view_count,created_at,updated_at";
const BASE_PROJECT =
  "id,user_id,title,creator_name,creator_avatar_url,price,currency,published,persona_id";

export type PublicFeedRow = Omit<ProjectContent, "timeline" | "emotion_timeline" | "transcript"> & {
  project: (Pick<Project, "id" | "title" | "creator_name" | "creator_avatar_url" | "price" | "currency" | "plan_tiers" | "persona_id"> & { user_id?: string; account_handle?: string }) | null;
};

export async function listPublicVisualContentLight(
  limit = 200,
  signal?: AbortSignal,
): Promise<PublicFeedRow[]> {
  const rows = await readFeedRows(
    (orderBy, request) => publicClips({ orderBy, limit, signal: request }),
    signal,
  );
  if (!rows.length) return [];
  // Handles are optional. A slow or missing RPC must not block playable clips.
  const owners = rows.map((row) => row.project?.user_id ?? row.user_id);
  const handles = await withFeedDeadline(
    (request) => loadAccountHandles(owners, request),
    1200,
    signal,
  ).catch(() => new Map<string, string>());
  if (signal?.aborted) throw signal.reason;
  return rows.map((row) => {
    const handle = handles.get(row.project?.user_id ?? row.user_id);
    if (!row.project || !handle) return row;
    return { ...row, project: { ...row.project, account_handle: handle } };
  });
}

/** Every published episode of one project, in the creator's sequence order. */
export async function listProjectEpisodesLight(projectId: string): Promise<PublicFeedRow[]> {
  return publicClips({ projectId });
}

type ClipQuery = { orderBy: FeedOrder; limit: number; signal: AbortSignal } | { projectId: string };

async function publicClips(input: ClipQuery): Promise<PublicFeedRow[]> {
  // The Supabase migration set predates Drizzle's category, sequence, thumbnail and tier columns.
  const read = (base: boolean) => {
    const fields = base
      ? `${BASE_CONTENT},projects!inner(${BASE_PROJECT})`
      : `${BASE_CONTENT},category,sequence_index,thumbnail_url,projects!inner(${BASE_PROJECT},plan_tiers)`;
    const query = supabase
      .from("project_content")
      .select(fields)
      .eq("kind", "VISUAL_CONTENT")
      .eq("projects.published", true);
    if ("projectId" in input) {
      query.eq("project_id", input.projectId);
      if (!base) query.order("sequence_index", { ascending: true, nullsFirst: false });
      return query.order("created_at", { ascending: true }).limit(1000);
    }
    return query
      .order(input.orderBy, { ascending: false, nullsFirst: false })
      .limit(input.limit)
      .abortSignal(input.signal)
      .retry(false);
  };
  let response = await read(false);
  if (
    response.error &&
    ["42703", "PGRST204"].includes(response.error.code) &&
    /\b(category|sequence_index|thumbnail_url|plan_tiers)\b/i.test(response.error.message)
  ) {
    response = await read(true);
  }
  const { data, error, status } = response;
  if (error) throw Object.assign(new Error(error.message), { status, code: error.code });
  const rows = (data as unknown as Array<Record<string, unknown>> | null) ?? [];
  return rows.map((row) => ({
    ...(row as unknown as PublicFeedRow),
    category: (row["category"] ?? "knowledge") as CreationCategory,
    sequence_index: Number(row["sequence_index"] ?? 0),
    tags: Array.isArray(row["tags"]) ? (row["tags"] as string[]) : [],
    project: (row["projects"] as Project | null) ?? null,
  }));
}

/** Subtitles + mined moments for one clip, fetched only when it is watched. */
export async function getPublicContentTracks(contentId: string): Promise<{
  timeline: TimelineMark[];
  emotion_timeline: TimelineMark[];
  transcript: SubtitleCue[];
}> {
  const { data, error } = await supabase
    .from("project_content")
    .select("timeline,emotion_timeline,transcript")
    .eq("id", contentId)
    .maybeSingle();
  if (error) throw error;
  const row = (data as Record<string, unknown> | null) ?? {};
  return {
    timeline: marks(row["timeline"]),
    emotion_timeline: marks(row["emotion_timeline"]),
    transcript: subtitleCues(row["transcript"]),
  };
}


function normalizeMany(data: unknown): ProjectContent[] {
  return (Array.isArray(data) ? data : []).map((row) => normalizeOne(row as Record<string, unknown>));
}

function normalizeOne(row: Record<string, unknown>): ProjectContent {
  return {
    ...(row as unknown as ProjectContent),
    category: (row["category"] as CreationCategory) ?? "knowledge",
    tags: Array.isArray(row["tags"]) ? (row["tags"] as string[]) : [],
    timeline: marks(row["timeline"]),
    emotion_timeline: marks(row["emotion_timeline"]),
    transcript: subtitleCues(row["transcript"]),
  };
}

function subtitleCues(value: unknown): SubtitleCue[] {
  if (!Array.isArray(value)) return [];
  return value
    .map((entry) => {
      const cue = (entry ?? {}) as Record<string, unknown>;
      return {
        timestamp: String(cue["timestamp"] ?? ""),
        speech: String(cue["speech"] ?? ""),
        speaker: String(cue["speaker"] ?? ""),
        role: String(cue["role"] ?? "unknown"),
      };
    })
    .filter((cue) => cue.speech.length > 0);
}

function marks(value: unknown): TimelineMark[] {
  if (!Array.isArray(value)) return [];
  return value
    .map((entry) => {
      const e = entry as Record<string, unknown>;
      const t = Number(e["t"] ?? e["start"] ?? e["timestamp"] ?? 0);
      const label = String(e["label"] ?? e["summary"] ?? e["facial_trigger"] ?? e["primary_emotion"] ?? "");
      const emotion = e["primary_emotion"] ? String(e["primary_emotion"]) : undefined;
      return { t: Number.isFinite(t) ? t : 0, label, ...(emotion ? { emotion } : {}) };
    })
    .filter((m) => m.label.length > 0)
    .sort((a, b) => a.t - b.t);
}

/**
 * Files an existing project (and every Mind saved inside it) under one persona.
 * Videos mined before a persona was chosen ended up "unfiled" and vanished from
 * the profile — this puts them back where the creator expects them.
 */
export async function assignProjectToPersona(
  projectId: string,
  personaId: string | null,
  branding?: { creatorName?: string; creatorAvatarUrl?: string | null },
): Promise<string | null> {
  const owner = await currentOwnerId();
  if (!owner) return NOT_SIGNED_IN;
  const { error } = await supabase
    .from("projects")
    .update({
      persona_id: personaId,
      ...(branding?.creatorName ? { creator_name: branding.creatorName } : {}),
      ...(branding?.creatorAvatarUrl !== undefined ? { creator_avatar_url: branding.creatorAvatarUrl } : {}),
    })
    .eq("id", projectId)
    .eq("user_id", owner);
  if (error) return error.message;
  const { error: vaultError } = await supabase
    .from("mind_vaults")
    .update({ persona_id: personaId })
    .eq("project_id", projectId)
    .eq("user_id", owner);
  if (vaultError) return vaultError.message;
  return null;
}

/** Projects of this owner that are not filed under any persona yet. */
export async function listUnfiledProjects(userId: string): Promise<Project[]> {
  const { data } = await supabase
    .from("projects")
    .select(PROJECT_COLS)
    .eq("user_id", userId)
    .is("persona_id", null)
    .order("created_at", { ascending: false });
  const all = (data as Project[] | null) ?? [];
  // Empty folders have nothing to file — hide them (display only, nothing deleted).
  const empty = await Promise.all(all.map((p) => projectIsEmpty(p.id)));
  return all.filter((_, i) => !empty[i]);
}

/** True when a project holds no videos and no saved minds (shown as "Empty"; never auto-deleted). */
export async function isProjectEmpty(projectId: string): Promise<boolean> {
  return projectIsEmpty(projectId);
}

/** Every feed card of one YouTube video owned by the user (repeat minings included). */
export async function listContentByVideo(userId: string, youtubeId: string): Promise<ProjectContent[]> {
  if (!youtubeId) return [];
  const { data } = await supabase
    .from("project_content")
    .select(CONTENT_COLS)
    .eq("user_id", userId)
    .eq("youtube_id", youtubeId);
  return normalizeMany(data);
}

async function projectIsEmpty(projectId: string): Promise<boolean> {
  const [{ count: c }, { count: v }] = await Promise.all([
    supabase.from("project_content").select("id", { count: "exact", head: true }).eq("project_id", projectId),
    supabase.from("mind_vaults").select("id", { count: "exact", head: true }).eq("project_id", projectId),
  ]);
  return (c ?? 0) === 0 && (v ?? 0) === 0;
}

/**
 * Kept for old callers only: projects are never removed automatically.
 * Only the creator deletes a project, with their own confirm.
 */
export async function deleteProjectIfEmpty(projectId: string | null | undefined): Promise<void> {
  if (!projectId) return;
  void projectIsEmpty;
}

async function moveIntoProject(owner: string, targetId: string, ids: string[]) {
  return ids.length ? moveProjectRows(supabase, owner, targetId, ids) : null;
}

// A source project means a whole-project transfer. Selected rows carry only their own evidence.
export async function moveProjectRows(db: typeof supabase, owner: string, targetId: string,
  selection: string[] | string, expectedPersona?: string | null): Promise<string | null> {
  const { data: target, error } = await db.from("projects").select("persona_id")
    .eq("id", targetId).eq("user_id", owner).maybeSingle();
  if (!target || error) return error?.message ?? "Project not found";
  if (expectedPersona !== undefined && target.persona_id !== expectedPersona) return "Persona mismatch";
  const destination = { project_id: targetId, persona_id: target.persona_id };
  const tail = await db.from("project_content").select("sequence_index")
    .eq("user_id", owner).eq("project_id", targetId)
    .order("sequence_index", { ascending: false, nullsFirst: false }).limit(1).maybeSingle();
  if (tail.error) return tail.error.message;
  let index = tail.data?.sequence_index ?? -1;
  const query = db.from("project_content").select("id,project_id,youtube_id,mind_id", { count: "exact" })
    .eq("user_id", owner).order("sequence_index").order("created_at").order("id");
  const rows = await (typeof selection === "string" ? query.eq("project_id", selection) : query.in("id", selection));
  if (rows.error) return rows.error.message;
  if (rows.count != null && rows.count !== rows.data.length) return "Too many videos to move";
  const sources = new Set(rows.data.map(r => r.project_id));
  if (typeof selection === "string") sources.add(selection);
  for (const source of sources) {
    if (!source || source === targetId) continue;
    let vaultIds: string[] | undefined;
    let jobIds: string[] | undefined;
    if (typeof selection === "string") {
      for (const kind of ["topics", "core_brain"]) {
        const result = await db.from("mind_vaults").delete().eq("user_id", owner)
          .eq("kind", kind).eq("title", kind + ":" + source);
        if (result.error) return result.error.message;
      }
    } else {
      const items = rows.data.filter(r => r.project_id === source);
      const videos = new Set(items.map(r => r.youtube_id).filter(Boolean));
      const vaults = await db.from("mind_vaults")
        .select("id,videoId:payload->video->>videoId,videoUrl:payload->video->>url,sourceUrl:payload->source->>url", { count: "exact" })
        .eq("user_id", owner).eq("project_id", source);
      if (vaults.error) return vaults.error.message;
      if (vaults.count != null && vaults.count !== vaults.data.length) return "Too many vaults to move";
      const hasVideo = (value: unknown) => typeof value === "string" && value.split(/[^a-zA-Z0-9_-]+/).some(token => videos.has(token));
      vaultIds = vaults.data.filter(v => items.some(r => r.mind_id === "vault:" + v.id)
        || videos.has(v.videoId ?? "") || hasVideo(v.videoUrl) || hasVideo(v.sourceUrl)).map(v => v.id);
      const jobs = await db.from("mining_jobs").select("id,vault_id,source_url", { count: "exact" })
        .eq("user_id", owner).eq("project_id", source);
      if (jobs.error) return jobs.error.message;
      if (jobs.count != null && jobs.count !== jobs.data.length) return "Too many jobs to move";
      jobIds = jobs.data.filter(j => vaultIds?.includes(j.vault_id ?? "")
        || j.source_url?.split(/[^a-zA-Z0-9_-]+/).some(token => videos.has(token))).map(j => j.id);
    }
    for (const [table, ids] of [["mind_vaults", vaultIds], ["mining_jobs", jobIds]] as const) {
      if (ids && !ids.length) continue;
      const update = db.from(table).update(destination).eq("project_id", source).eq("user_id", owner);
      const result = await (ids ? update.in("id", ids) : update);
      if (result.error) return result.error.message;
    }
  }
  for (const row of rows.data) {
    if (row.project_id === targetId) continue;
    const result = await db.from("project_content").update({ project_id: targetId, sequence_index: ++index })
      .eq("id", row.id).eq("user_id", owner).eq("project_id", row.project_id);
    if (result.error) return result.error.message;
  }
  return null;
}

/**
 * Moves videos into another persona's space. Content rows have no persona
 * column — persona lives on the project — so the videos move into a project
 * owned by that persona (created automatically when the persona has none).
 */
export async function moveContentToPersona(
  contentIds: string[],
  personaId: string | null,
  personaName: string,
): Promise<{ projectId: string | null; error: string | null }> {
  const owner = await currentOwnerId();
  if (!owner) return { projectId: null, error: NOT_SIGNED_IN };
  const mine = await listMyProjects(owner);
  let target = mine.find((p) => (p.persona_id ?? null) === personaId) ?? null;
  if (!target) {
    const { project, error } = await createProject(owner, {
      title: personaName,
      creatorName: personaName,
      personaId,
    });
    if (error || !project) return { projectId: null, error: error ?? "Could not create the project" };
    target = project;
  }
  const error = await moveIntoProject(owner, target.id, contentIds);
  return { projectId: error ? null : target.id, error };
}

/**
 * Takes videos out of their project without deleting anything. They land in a
 * private "Unsorted" holder project (never published, so they leave the public
 * feed) and show up in the "Not filed" strip until the creator files them.
 */
export async function unfileContent(contentIds: string[]): Promise<{ projectId: string | null; error: string | null }> {
  const owner = await currentOwnerId();
  if (!owner) return { projectId: null, error: NOT_SIGNED_IN };
  const mine = await listMyProjects(owner);
  let holder =
    mine.find((p) => p.title === "Unsorted" && p.persona_id === null) ?? null;
  if (!holder) {
    const { project, error } = await createProject(owner, { title: "Unsorted", personaId: null });
    if (error || !project) return { projectId: null, error: error ?? "Could not create the holding project" };
    holder = project;
  }
  const error = await moveIntoProject(owner, holder.id, contentIds);
  return { projectId: error ? null : holder.id, error };
}

/**
 * Merges one project into another of the same persona: every video and saved
 * mind moves over, then the emptied project is removed. Topics are derived
 * data — the caller rebuilds the map for the target afterwards.
 */
export async function mergeProjects(sourceId: string, targetId: string): Promise<string | null> {
  const owner = await currentOwnerId();
  if (!owner) return NOT_SIGNED_IN;
  if (sourceId === targetId) return "Pick two different projects";
  const mine = await listMyProjects(owner);
  const source = mine.find((p) => p.id === sourceId);
  const target = mine.find((p) => p.id === targetId);
  if (!source || !target) return "Project not found";
  if ((source.persona_id ?? null) !== (target.persona_id ?? null)) {
    return "Projects of two different personas cannot be merged";
  }
  const moveError = await moveProjectRows(supabase, owner, targetId, sourceId, source.persona_id);
  return moveError ?? deleteProject(sourceId);
}

/**
 * Files a whole unfiled project into a chosen persona + project: every video,
 * saved mind and mining job moves over, then the emptied project is removed.
 * Unlike mergeProjects this works across personas — that is the point.
 */
export async function fileProjectInto(
  sourceId: string,
  target: { personaId: string; projectId: string },
): Promise<string | null> {
  const owner = await currentOwnerId();
  if (!owner) return NOT_SIGNED_IN;
  if (sourceId === target.projectId) return "Pick a different project";
  const moveError = await moveProjectRows(supabase, owner, target.projectId, sourceId, target.personaId);
  return moveError ?? deleteProject(sourceId);
}

/** Peels the selected videos off into a brand-new project of the same persona. */
export async function splitProject(
  sourceId: string,
  contentIds: string[],
  newTitle: string,
): Promise<{ projectId: string | null; error: string | null }> {
  const owner = await currentOwnerId();
  if (!owner) return { projectId: null, error: NOT_SIGNED_IN };
  const mine = await listMyProjects(owner);
  const source = mine.find((p) => p.id === sourceId);
  if (!source) return { projectId: null, error: "Project not found" };
  const { project, error } = await createProject(owner, {
    title: newTitle,
    creatorName: source.creator_name,
    creatorAvatarUrl: source.creator_avatar_url,
    personaId: source.persona_id ?? null,
  });
  if (error || !project) return { projectId: null, error: error ?? "Could not create the project" };
  const moveError = await moveIntoProject(owner, project.id, contentIds);
  return { projectId: moveError ? null : project.id, error: moveError };
}
