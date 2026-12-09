import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Menu, Play, Plus } from "lucide-react";
import { Button } from "@/components/ui/button";
import { EntityImage } from "@/components/entity-image";
import { StoryArchive } from "@/components/story-archive";
import { StoryAvatar } from "@/components/story-avatar";
import { StoryHighlights } from "@/components/story-highlights";
import { pickCopy, useLang } from "@/lib/i18n";
import { useAuth } from "@/hooks/use-auth";
import { getMyUsername } from "@/lib/friends";
import { videoThumbnail } from "@/lib/avatar-image";
import { AccountConnectionsSheet } from "@/components/social/account-connections-sheet";
import { AccountProfileEditor, type AccountEditResult } from "@/components/social/account-profile-editor";
import { ShareModal } from "@/components/share-modal";
import { socialPageQuery, withAccountFollowingDelta, type SocialPage } from "@/lib/social-page";
import type { ConnectionDirection } from "@/lib/social-connections";

const copy = {
  en: { followers: "Followers", following: "Following", projects: "Projects", videos: "Videos", saved: "Saved", edit: "Edit profile", share: "Share profile", menu: "Settings & activity", create: "Create", newPersona: "New", emptyProjects: "No projects yet.", emptyVideos: "No videos yet.", savedHint: "Open your saved videos and Minds.", openSaved: "Open Saved", guest: "Sign in to see your profile.", draft: "Draft" },
  mn: { followers: "Дагагчид", following: "Дагасан", projects: "Төслүүд", videos: "Бичлэгүүд", saved: "Хадгалсан", edit: "Профайл засах", share: "Хуваалцах", menu: "Тохиргоо ба үйл ажиллагаа", create: "Үүсгэх", newPersona: "Шинэ", emptyProjects: "Төсөл алга.", emptyVideos: "Бичлэг алга.", savedHint: "Хадгалсан бичлэг ба Mind-үүдээ нээх.", openSaved: "Хадгалсан нээх", guest: "Профайлаа харахын тулд нэвтэрнэ үү.", draft: "Ноорог" },
  ko: { followers: "팔로워", following: "팔로잉", projects: "프로젝트", videos: "영상", saved: "저장됨", edit: "프로필 편집", share: "프로필 공유", menu: "설정 및 활동", create: "만들기", newPersona: "새로 만들기", emptyProjects: "프로젝트가 없습니다.", emptyVideos: "영상이 없습니다.", savedHint: "저장한 영상과 마인드를 엽니다.", openSaved: "저장됨 열기", guest: "프로필을 보려면 로그인하세요.", draft: "초안" },
} as const;

export const Route = createFileRoute("/profile")({
  validateSearch: (search: Record<string, unknown>): { create?: "persona" } => ({ ...(search["create"] === "persona" ? { create: "persona" as const } : {}) }),
  head: () => ({
    meta: [
      { title: "Profile — Evermind" },
      { name: "description", content: "Your Evermind profile: friends, subscribers, Mind vaults and your own AI keys." },
      { property: "og:title", content: "Profile — Evermind" },
      { property: "og:description", content: "Manage friends, vaults and API keys in Evermind." },
      { property: "og:type", content: "profile" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: ProfilePage,
});

function ProfilePage() {
  const { profile, isAuthenticated, userId } = useAuth();
  const { lang } = useLang();
  const t = pickCopy(copy, lang);
  const search = Route.useSearch();
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const [tab, setTab] = useState<"projects" | "videos" | "saved">("projects");
  const [publicHandle, setPublicHandle] = useState<string | null>(null);
  const [editing, setEditing] = useState(false);
  const [archiveOpen, setArchiveOpen] = useState(false);
  const [sharing, setSharing] = useState(false);
  const [connectionTab, setConnectionTab] = useState<ConnectionDirection | null>(null);
  const [ownerDetails, setOwnerDetails] = useState<AccountEditResult | null>(null);
  const { data: page } = useQuery({ ...socialPageQuery("account", publicHandle ?? "pending"), enabled: Boolean(publicHandle) });
  const account = page?.account;
  useEffect(() => {
    if (search.create === "persona") void navigate({ to: "/settings", search: { panel: "vault", create: "persona" }, replace: true });
  }, [search.create, navigate]);
  useEffect(() => {
    setPublicHandle(null);
    setOwnerDetails(null);
    if (!userId) return;
    void getMyUsername().then(setPublicHandle).catch(() => {});
  }, [userId]);
  const ownerName = ownerDetails?.name ?? account?.name ?? profile?.displayName ?? "Guest";
  const ownerAvatar = ownerDetails?.avatarUrl ?? account?.avatarUrl ?? profile?.avatarUrl ?? null;
  const ownerBio = ownerDetails?.bio ?? account?.bio ?? "";
  const accountEdited = (value: AccountEditResult) => {
    setOwnerDetails(value);
    setPublicHandle(value.username);
    void queryClient.invalidateQueries({ queryKey: ["social-page"] });
  };
  const personas = page?.personas ?? [];
  const projects = page?.projects ?? [];
  const videos = page?.videos ?? [];
  const stats: { key: "projects" | ConnectionDirection; value: number }[] = [
    { key: "projects", value: account?.projects ?? projects.length },
    { key: "followers", value: account?.followers ?? 0 },
    { key: "following", value: account?.following ?? 0 },
  ];

  return (
    <div className="min-h-screen bg-background pb-28 text-foreground">
      <header className="sticky top-0 z-20 grid grid-cols-[auto_minmax(0,1fr)_auto] items-center bg-background/95 px-2 py-1.5 backdrop-blur">
        <Link to="/settings" search={{ panel: "vault" }} aria-label={t.create} className="flex size-11 items-center justify-center rounded-full hover:bg-muted"><Plus className="size-6" /></Link>
        <h1 className="truncate text-center text-base font-semibold">{publicHandle ? `@${publicHandle}` : ownerName}</h1>
        <Link to="/settings" aria-label={t.menu} className="flex size-11 items-center justify-center rounded-full hover:bg-muted"><Menu className="size-6" /></Link>
      </header>
      <div className="mx-auto max-w-2xl">
        {!isAuthenticated ? <p className="px-4 py-16 text-center text-sm text-muted-foreground">{t.guest}</p> : <>
          <section className="px-4 pt-2">
            <div className="flex items-center gap-5">
              {profile && <StoryAvatar userId={profile.id} name={ownerName} src={ownerAvatar} owner className="size-20 shrink-0 text-xl font-semibold" onChanged={() => { void queryClient.invalidateQueries({ queryKey: ["stories"] }); }} />}
              <div className="min-w-0 flex-1">
                <p className="truncate text-sm font-semibold">{ownerName}</p>
                <div className="mt-1.5 grid grid-cols-3 text-center">
                  {stats.map((s) => {
                    const body = <><span className="block text-base font-semibold leading-tight">{s.value}</span><span className="block truncate text-[11px] text-muted-foreground">{t[s.key]}</span></>;
                    return s.key === "projects" ? <button key={s.key} type="button" onClick={() => setTab("projects")} className="min-w-0 py-1">{body}</button>
                      : <button key={s.key} type="button" onClick={() => setConnectionTab(s.key as ConnectionDirection)} className="min-w-0 py-1">{body}</button>;
                  })}
                </div>
              </div>
            </div>
            {ownerBio && <p className="mt-3 line-clamp-3 whitespace-pre-line text-sm leading-5">{ownerBio}</p>}
            <div className="mt-3 grid grid-cols-2 gap-2">
              <Button variant="secondary" size="sm" onClick={() => setEditing(true)}>{t.edit}</Button>
              <Button variant="secondary" size="sm" disabled={!publicHandle} onClick={() => setSharing(true)}>{t.share}</Button>
            </div>
          </section>
          {userId && <div className="px-4"><StoryHighlights userId={userId} /></div>}
          <section className="flex gap-4 overflow-x-auto px-4 py-3" aria-label="Personas">
            {personas.map((p) => <Link key={p.id} to="/persona/$id" params={{ id: p.id }} className="flex w-16 shrink-0 flex-col items-center gap-1">
              <EntityImage kind="persona" entityId={p.id} src={p.avatarUrl} ownerAvatar={ownerAvatar} name={p.name} className="size-16 rounded-full border border-border" />
              <span className="w-full truncate text-center text-[11px]">{p.name}</span>
            </Link>)}
            <Link to="/settings" search={{ panel: "vault", create: "persona" }} className="flex w-16 shrink-0 flex-col items-center gap-1">
              <span className="flex size-16 items-center justify-center rounded-full border border-dashed border-border text-muted-foreground"><Plus className="size-6" /></span>
              <span className="w-full truncate text-center text-[11px] text-muted-foreground">{t.newPersona}</span>
            </Link>
          </section>
          <div role="tablist" className="sticky top-14 z-10 grid grid-cols-3 border-b border-border bg-background">
            {(["projects", "videos", "saved"] as const).map((k) => <button key={k} role="tab" aria-selected={tab === k} type="button" onClick={() => setTab(k)} className={`py-2.5 text-xs font-semibold ${tab === k ? "border-b-2 border-foreground text-foreground" : "text-muted-foreground"}`}>{t[k]}</button>)}
          </div>
          {tab === "projects" && (projects.length ? <div className="grid grid-cols-3 gap-0.5">{projects.map((p) => {
            const first = videos.find((v) => v.projectId === p.id);
            return <Link key={p.id} to="/project/$id" params={{ id: p.id }} aria-label={p.title} className="relative block">
              <EntityImage kind="project" entityId={p.id} src={p.coverUrl} thumbnail={videoThumbnail(first?.youtubeId, first?.thumbnailUrl)} ownerAvatar={ownerAvatar} name={p.title} className="aspect-square w-full" />
              {!p.published && <span className="absolute left-1 top-1 rounded bg-background/85 px-1.5 py-0.5 text-[10px] font-semibold">{t.draft}</span>}
              <span className="absolute inset-x-0 bottom-0 truncate bg-linear-to-t from-background/85 to-transparent px-1.5 pb-1 pt-5 text-[10px] font-medium">{p.title}</span>
            </Link>;
          })}</div> : <p className="py-16 text-center text-sm text-muted-foreground">{t.emptyProjects}</p>)}
          {tab === "videos" && (videos.length ? <div className="grid grid-cols-3 gap-0.5">{videos.map((v) => <Link key={v.id} to="/" search={{ video: v.id, project: v.projectId }} aria-label={v.title} className="relative block">
            <EntityImage kind="video" src={videoThumbnail(v.youtubeId, v.thumbnailUrl)} name={v.title} className="aspect-[3/4] w-full" />
            <span className="absolute bottom-1 left-1.5 flex items-center gap-1 text-[10px] font-medium text-foreground drop-shadow"><Play className="size-3 fill-current" />{v.viewCount}</span>
          </Link>)}</div> : <p className="py-16 text-center text-sm text-muted-foreground">{t.emptyVideos}</p>)}
          {tab === "saved" && <div className="py-12 text-center"><p className="text-sm text-muted-foreground">{t.savedHint}</p><Button asChild variant="secondary" size="sm" className="mt-3"><Link to="/vaults">{t.openSaved}</Link></Button></div>}
        </>}
      </div>
      {userId && <StoryArchive open={archiveOpen} onOpenChange={setArchiveOpen} />}
      {userId && <AccountProfileEditor userId={userId} open={editing} onClose={() => setEditing(false)} fallbackName={ownerName} fallbackHandle={publicHandle ?? ""} fallbackAvatar={ownerAvatar} fallbackBio={ownerBio} onSaved={accountEdited} />}
      {userId && publicHandle && <AccountConnectionsSheet accountId={userId} accountName={ownerName} open={connectionTab !== null} initialTab={connectionTab ?? "followers"} onOpenChange={(open) => { if (!open) setConnectionTab(null); }} onFollowChange={(_id, following) => { queryClient.setQueryData<SocialPage>(["social-page", "account", publicHandle], (current) => current ? withAccountFollowingDelta(current, following ? 1 : -1) : current); }} />}
      {publicHandle && sharing && <ShareModal open onClose={() => setSharing(false)} content={{ kind: "mind", id: userId ?? "", title: ownerName, handle: publicHandle, image: ownerAvatar, url: `/u/${publicHandle}` }} />}
    </div>
  );
}
