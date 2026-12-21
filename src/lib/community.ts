/**
 * Everyone is a creator: personal posts, 24-hour stories and profile pictures.
 * Posts/stories stay in private user-media; profile photos use the shared photo uploader.
 */
import { supabase } from "@/integrations/supabase/client";
import { changePhoto } from "@/lib/photo-upload";

const BUCKET = "user-media";
/** Long-lived read link — the bucket stays private, the link is unguessable. */
const LINK_SECONDS = 60 * 60 * 24 * 365;

export type UserPost = {
  id: string;
  userId: string;
  authorName: string;
  authorAvatar: string | null;
  body: string;
  mediaUrl: string | null;
  mediaKind: string;
  createdAt: string;
};

export type UserStory = {
  id: string;
  userId: string;
  authorName: string;
  authorAvatar: string | null;
  caption: string;
  mediaUrl: string | null;
  mediaKind: string;
  createdAt: string;
  expiresAt: string;
  isFeatured: boolean;
};

type StoryRow = {
  id: string;
  user_id: string;
  author_name: string;
  author_avatar: string | null;
  caption: string;
  media_path: string;
  media_kind: string;
  created_at: string;
  expires_at: string;
  is_featured: boolean;
};

function toStory(row: StoryRow, mediaUrl: string | null): UserStory {
  return {
    id: row.id,
    userId: row.user_id,
    authorName: row.author_name,
    authorAvatar: row.author_avatar,
    caption: row.caption,
    mediaUrl,
    mediaKind: row.media_kind,
    createdAt: row.created_at,
    expiresAt: row.expires_at,
    isFeatured: row.is_featured,
  };
}

async function linkedStories(rows: StoryRow[]): Promise<UserStory[]> {
  const linked = await withLinks(rows, STORY_LINK_SECONDS);
  return linked.map(({ row, url }) => toStory(row, url));
}

/** Upload a picture or clip into the signed-in person's own folder. */
export function validateUserMediaFile(file: { type: string; size: number }) {
  if (!/^(image|video)\/[a-z0-9.+_-]+$/i.test(file.type) || file.type.toLowerCase() === "image/svg+xml")
    throw new Error("Unsupported media type");
  if (!(file.size >= 0 && file.size <= 50 * 1024 * 1024)) throw new Error("Invalid media size (50 MB maximum)");
}

export async function uploadUserMedia(file: File): Promise<string> {
  validateUserMediaFile(file);
  const { data: auth } = await supabase.auth.getUser();
  const uid = auth.user?.id;
  if (!uid) throw new Error("Sign in first");
  const ext = file.name.split(".").pop()?.toLowerCase().replace(/[^a-z0-9]/g, "") || "bin";
  const path = `${uid}/${crypto.randomUUID()}.${ext}`;
  const { error } = await supabase.storage.from(BUCKET).upload(path, file, {
    contentType: file.type || "application/octet-stream",
    upsert: false,
  });
  if (error) throw new Error(error.message);
  return path;
}

/** Short-lived media links are refreshed while active bars and archives are open. */
const STORY_LINK_SECONDS = 2 * 60;

export async function mediaLink(path: string | null, seconds = LINK_SECONDS): Promise<string | null> {
  if (!path) return null;
  const { data } = await supabase.storage.from(BUCKET).createSignedUrl(path, seconds);
  return data?.signedUrl ?? null;
}

async function withLinks<T extends { media_path: string | null }>(rows: T[], seconds = LINK_SECONDS) {
  return Promise.all(rows.map(async (row) => ({ row, url: await mediaLink(row.media_path, seconds) })));
}

/** Replace the signed-in person's profile picture. */
export async function setProfilePicture(file: File): Promise<string> {
  const { data: auth } = await supabase.auth.getUser();
  if (!auth.user) throw new Error("Sign in first");
  return (await changePhoto(file, { kind: "user", id: auth.user.id })).url;
}

export async function insertWithMedia(mediaPath: string | null,
  insert: () => PromiseLike<{ error: { message: string } | null }>,
  remove = (path: string) => supabase.storage.from(BUCKET).remove([path])) {
  try {
    const { error } = await insert();
    if (error) throw new Error(error.message);
  } catch (error) {
    if (mediaPath) {
      try {
        await remove(mediaPath);
      } catch {
        // Best-effort cleanup after a failed database insert.
      }
    }
    throw error;
  }
}

export async function createPost(input: {
  body: string;
  file?: File | null;
  authorName: string;
  authorAvatar?: string | null | undefined;
}): Promise<void> {
  const { data: auth } = await supabase.auth.getUser();
  const uid = auth.user?.id;
  if (!uid) throw new Error("Sign in first");
  let mediaPath: string | null = null;
  let mediaKind = "none";
  if (input.file) {
    mediaPath = await uploadUserMedia(input.file);
    mediaKind = input.file.type.startsWith("video") ? "video" : "image";
  }
  await insertWithMedia(mediaPath, () => supabase.from("user_posts").insert({
    user_id: uid,
    author_name: input.authorName,
    author_avatar: input.authorAvatar ?? null,
    body: input.body.trim(),
    media_path: mediaPath,
    media_kind: mediaKind,
  }));
}

export async function listPosts(limit = 50): Promise<UserPost[]> {
  const { data, error } = await supabase
    .from("user_posts")
    .select("*")
    .order("created_at", { ascending: false })
    .limit(limit);
  if (error) throw new Error(error.message);
  // Post media links last two minutes, so deleted posts or banned authors stop being viewable almost immediately.
  const linked = await withLinks(data ?? [], STORY_LINK_SECONDS);
  return linked.map(({ row, url }) => ({
    id: row.id,
    userId: row.user_id,
    authorName: row.author_name,
    authorAvatar: row.author_avatar,
    body: row.body,
    mediaUrl: url,
    mediaKind: row.media_kind,
    createdAt: row.created_at,
  }));
}

export async function deletePost(id: string, client = supabase): Promise<void> {
  const { data, error } = await client.from("user_posts").delete().eq("id", id).select("id");
  if (error) throw error;
  if (!data?.length) throw new Error("Post not found");
}

export async function createStory(input: {
  file: File;
  caption?: string;
  authorName: string;
  authorAvatar?: string | null | undefined;
}): Promise<void> {
  const { data: auth } = await supabase.auth.getUser();
  const uid = auth.user?.id;
  if (!uid) throw new Error("Sign in first");
  const path = await uploadUserMedia(input.file);
  await insertWithMedia(path, () => supabase.from("user_stories").insert({
    user_id: uid,
    author_name: input.authorName,
    author_avatar: input.authorAvatar ?? null,
    caption: (input.caption ?? "").trim(),
    media_path: path,
    media_kind: input.file.type.startsWith("video") ? "video" : "image",
  }));
}

/** One active-story query shared by Profile, Chats and Community. */
export async function listActiveStories(userId?: string): Promise<UserStory[]> {
  let query = supabase
    .from("user_stories")
    .select("*")
    .gt("expires_at", new Date().toISOString())
    .order("created_at", { ascending: false })
    .limit(60);
  if (userId) query = query.eq("user_id", userId);
  const { data, error } = await query;
  if (error) throw new Error(error.message);
  return linkedStories(data ?? []);
}

/** Backward-compatible Community caller; all surfaces use this same active query. */
export async function listStories(): Promise<UserStory[]> {
  return listActiveStories();
}

/** The signed-in owner's complete history, including expired stories. */
export async function listStoryArchive(): Promise<UserStory[]> {
  const { data: auth } = await supabase.auth.getUser();
  const uid = auth.user?.id;
  if (!uid) throw new Error("Sign in first");
  const { data, error } = await supabase
    .from("user_stories")
    .select("*")
    .eq("user_id", uid)
    .order("created_at", { ascending: false });
  if (error) throw new Error(error.message);
  return linkedStories(data ?? []);
}

/** Owner-pinned stories remain available after their active 24 hours. */
export async function listFeaturedStories(userId: string): Promise<UserStory[]> {
  const { data, error } = await supabase
    .from("user_stories")
    .select("*")
    .eq("user_id", userId)
    .eq("is_featured", true)
    .order("created_at", { ascending: false })
    .limit(12);
  if (error) throw new Error(error.message);
  return linkedStories(data ?? []);
}

export async function setStoryFeatured(id: string, featured: boolean): Promise<void> {
  const { data: auth } = await supabase.auth.getUser();
  const uid = auth.user?.id;
  if (!uid) throw new Error("Sign in first");
  const { data, error } = await supabase
    .from("user_stories")
    .update({ is_featured: featured })
    .eq("id", id)
    .eq("user_id", uid)
    .select("id");
  if (error) throw new Error(error.message);
  if (!data?.length) throw new Error("Story not found");
}

export async function deleteStory(id: string): Promise<void> {
  const { data: auth } = await supabase.auth.getUser();
  const uid = auth.user?.id;
  if (!uid) throw new Error("Sign in first");
  const { data, error } = await supabase.from("user_stories").delete().eq("id", id).eq("user_id", uid).select("id,media_path").single();
  if (error) throw new Error(error.message);
  if (!data) throw new Error("Story not found");
  await supabase.storage.from(BUCKET).remove([data.media_path]);
}
