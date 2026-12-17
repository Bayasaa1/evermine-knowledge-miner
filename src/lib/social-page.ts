import { queryOptions } from "@tanstack/react-query";
import { readSocialPage } from "@/lib/social-page.functions";

export type SocialKind = "account" | "persona" | "project";

export type SocialAccount = {
  id: string;
  username: string;
  name: string;
  avatarUrl: string | null;
  bio: string;
  isOwner: boolean;
  isFollowing: boolean;
  isMutual: boolean;
  projects: number;
  followers: number;
  following: number;
};

export type SocialPersona = {
  price?: number;
  currency?: string;
  projectCount?: number;
  id: string;
  name: string;
  handle: string;
  bio: string;
  avatarUrl: string | null;
  tags: string[];
  ownerId: string;
};

export type SocialProject = {
  videoCount?: number;
  id: string;
  title: string;
  description: string;
  coverUrl: string | null;
  creatorName: string;
  creatorAvatarUrl: string | null;
  price: number;
  currency: string;
  published: boolean;
  personaId: string | null;
  ownerId: string;
  updatedAt: string;
};

export type SocialVideo = {
  id: string;
  projectId: string;
  title: string;
  description: string;
  youtubeId: string | null;
  thumbnailUrl: string | null;
  tags: string[];
  viewCount: number;
  sequenceIndex: number | null;
  createdAt: string;
};

export type SocialPage = {
  totals?: { personas: number; projects: number; videos: number };
  kind: SocialKind;
  account: SocialAccount;
  persona: SocialPersona | null;
  project: SocialProject | null;
  personas: SocialPersona[];
  projects: SocialProject[];
  videos: SocialVideo[];
};

export function socialPageQuery(kind: SocialKind, key: string) {
  return queryOptions({
    queryKey: ["social-page", kind, key],
    queryFn: async () => {
      const page = await readSocialPage({ data: { kind, key } });
      if (page === undefined) throw new Error("Invalid social page response");
      return page;
    },
    retry: false,
    staleTime: 60_000,
    gcTime: 5 * 60_000,
  });
}

export function withAccountFollow(page: SocialPage, isFollowing: boolean): SocialPage {
  const previous = page.account.isFollowing;
  const delta = previous === isFollowing ? 0 : isFollowing ? 1 : -1;
  return { ...page, account: { ...page.account, isFollowing, followers: Math.max(0, page.account.followers + delta) } };
}

export function withAccountFollowingDelta(page: SocialPage, delta: number): SocialPage {
  return { ...page, account: { ...page.account, following: Math.max(0, page.account.following + delta) } };
}

export function socialPageTitle(page: SocialPage | undefined): string {
  if (!page) return "Profile — Evermind";
  if (page.kind === "persona") return `${page.persona?.name ?? "Persona"} — Evermind`;
  if (page.kind === "project") return `${page.project?.title ?? "Project"} — Evermind`;
  return `${page.account.name} (@${page.account.username}) — Evermind`;
}

export function socialPageDescription(page: SocialPage | undefined): string {
  if (!page) return "Discover creators, AI Personas, projects and videos on Evermind.";
  if (page.kind === "persona") return page.persona?.bio || `Talk to ${page.persona?.name ?? "this AI Persona"} and explore their projects on Evermind.`;
  if (page.kind === "project") return page.project?.description || `Explore ${page.project?.title ?? "this project"} and ask its Project Mind on Evermind.`;
  return page.account.bio || `Explore ${page.account.name}'s AI Personas, projects and videos on Evermind.`;
}

export function socialPageImage(page: SocialPage | undefined): string | null {
  if (!page) return null;
  const video = page.videos[0];
  const candidate = page.kind === "project"
    ? page.project?.coverUrl ?? video?.thumbnailUrl ?? page.account.avatarUrl
    : page.kind === "persona"
      ? page.persona?.avatarUrl ?? video?.thumbnailUrl ?? page.account.avatarUrl
      : page.account.avatarUrl ?? video?.thumbnailUrl;
  if (candidate?.startsWith("https://")) return candidate;
  if (video?.youtubeId && /^[\w-]{11}$/.test(video.youtubeId)) return `https://i.ytimg.com/vi/${video.youtubeId}/hqdefault.jpg`;
  return null;
}
