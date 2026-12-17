import { GuestCard } from "@/components/guest-card";
import { createFileRoute, Link, useNavigate, type SearchSchemaInput } from "@tanstack/react-router";
import { lazy, Suspense, useEffect, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Menu, Play, Plus } from "lucide-react";
import { Button } from "@/components/ui/button";
import { useSocialMore } from "@/components/social/use-social-more";
import { SocialSavedGrid } from "@/components/social/social-bookmarks";
import { socialGridPage } from "@/lib/social-grid";
import { EntityImage } from "@/components/entity-image";
import { profileSearch, type ProfileTab } from "@/lib/profile-search";
import { UX } from "@/lib/ux-copy";
import type { VaultPersonaSelection } from "@/components/vault-hub";
const VaultHub = lazy(() => import("@/components/vault-hub").then((m) => ({ default: m.VaultHub })));
const SavedMinds = lazy(() => import("@/components/saved-minds").then((m) => ({ default: m.SavedMinds })));
const CreatorProfileEditor = lazy(() => import("@/components/creator-profile-editor").then((m) => ({ default: m.CreatorProfileEditor })));
const VideoGrid = lazy(() => import("@/components/social/social-page-view").then((m) => ({ default: m.VideoGrid })));
const StoryArchive = lazy(() => import("@/components/story-archive").then((m) => ({ default: m.StoryArchive })));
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
  en: { minds: "Minds", views: "views", personas: "Personas", emptyPersonas: "No Personas yet.", more: "Load more", followers: "Followers", following: "Following", projects: "Projects", videos: "Videos", saved: "Saved", edit: "Edit profile", share: "Share profile", menu: "Settings & activity", create: "Create", newPersona: "New", emptyProjects: "No projects yet.", emptyVideos: "No videos yet.", savedHint: "Open your saved videos and Minds.", openSaved: "Open Saved", guest: "Sign in to see your profile.", draft: "Draft" },
  mn: { minds: "Майндүүд", views: "үзэлт", personas: "Персонууд", emptyPersonas: "Персона алга.", more: "Цааш үзэх", followers: "Дагагчид", following: "Дагасан", projects: "Төслүүд", videos: "Бичлэгүүд", saved: "Хадгалсан", edit: "Профайл засах", share: "Хуваалцах", menu: "Тохиргоо ба үйл ажиллагаа", create: "Үүсгэх", newPersona: "Шинэ", emptyProjects: "Төсөл алга.", emptyVideos: "Бичлэг алга.", savedHint: "Хадгалсан бичлэг ба Mind-үүдээ нээх.", openSaved: "Хадгалсан нээх", guest: "Профайлаа харахын тулд нэвтэрнэ үү.", draft: "Ноорог" },
  ko: { minds: "마인드", views: "조회", personas: "페르소나", emptyPersonas: "페르소나가 없습니다.", more: "더 보기", followers: "팔로워", following: "팔로잉", projects: "프로젝트", videos: "영상", saved: "저장됨", edit: "프로필 편집", share: "프로필 공유", menu: "설정 및 활동", create: "만들기", newPersona: "새로 만들기", emptyProjects: "프로젝트가 없습니다.", emptyVideos: "영상이 없습니다.", savedHint: "저장한 영상과 마인드를 엽니다.", openSaved: "저장됨 열기", guest: "프로필을 보려면 로그인하세요.", draft: "초안" },
} as const;

export const Route = createFileRoute("/profile")({
  validateSearch: (search: Record<string, unknown> & SearchSchemaInput) => profileSearch(search),
  head: () => ({
    meta: [
      { title: "Profile — Evermind" },
      { name: "description", content: "Your Evermind Personas, projects and saved videos." },
      { property: "og:title", content: "Profile — Evermind" },
      { property: "og:description", content: "Explore your Personas, projects and saved items on Evermind." },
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
  const tab = search.tab ?? "minds";
  const [persona, setPersona] = useState<VaultPersonaSelection>(null);
  useEffect(() => { if (search.create) setPersona(null); }, [search.create]);
  const setTab = (tab: ProfileTab) => void navigate({ to: "/profile", search: { tab }, replace: true, resetScroll: false });
  const [gridPage, setGridPage] = useState(1);
  useEffect(() => setGridPage(1), [tab]);
  const [publicHandle, setPublicHandle] = useState<string | null>(null);
  const [editing, setEditing] = useState(false);
  const [archiveOpen, setArchiveOpen] = useState(false);
  const [sharing, setSharing] = useState(false);
  const [connectionTab, setConnectionTab] = useState<ConnectionDirection | null>(null);
  const [ownerDetails, setOwnerDetails] = useState<AccountEditResult | null>(null);
  const { data: page } = useQuery({ ...socialPageQuery("account", publicHandle ?? "pending"), enabled: Boolean(publicHandle) });
  const account = page?.account;
  const more = useSocialMore(page ?? undefined, publicHandle ?? "pending");
  useEffect(() => {
    setPublicHandle(null);
    setOwnerDetails(null);
    if (!userId) return;
    void getMyUsername().then(setPublicHandle).catch(() => {});
  }, [userId]);
  const ownerName =
    ownerDetails?.name ??
    account?.name ??
    profile?.displayName ??
    (lang === "mn" ? "Зочин" : lang === "ko" ? "게스트" : "Guest");
  const ownerAvatar = ownerDetails?.avatarUrl ?? account?.avatarUrl ?? profile?.avatarUrl ?? null;
  const ownerBio = ownerDetails?.bio ?? account?.bio ?? "";
  const accountEdited = (value: AccountEditResult) => {
    setOwnerDetails(value);
    setPublicHandle(value.username);
    void queryClient.invalidateQueries({ queryKey: ["social-page"] });
  };
  const projects = page?.projects ?? [];
  const videos = page?.videos ?? [];
  const stats: { key: "projects" | ConnectionDirection; value: number }[] = [
    { key: "projects", value: account?.projects ?? projects.length },
    { key: "followers", value: account?.followers ?? 0 },
    { key: "following", value: account?.following ?? 0 },
  ];

  return (
    <div className="min-h-screen bg-background pb-28 lg:pb-12 text-foreground">
      <header className="sticky top-0 z-20 grid grid-cols-[auto_minmax(0,1fr)_auto] items-center bg-background/95 px-2 py-1.5 backdrop-blur">
        <Link to="/creator" aria-label={t.create} className="flex size-11 items-center justify-center rounded-full hover:bg-muted"><Plus className="size-6" /></Link>
        <h1 className="truncate text-center text-base font-semibold">{publicHandle ? `@${publicHandle}` : ownerName}</h1>
        <Link to="/settings" aria-label={t.menu} className="flex size-11 items-center justify-center rounded-full hover:bg-muted"><Menu className="size-6" /></Link>
      </header>
      <div className="mx-auto max-w-5xl">
        {!isAuthenticated ? <GuestCard page="profile" description={t.guest} /> : <>
          <section className="px-4 pt-2">
            <div className="flex items-center gap-5">
              {profile && <StoryAvatar userId={profile.id} name={ownerName} src={ownerAvatar} owner className="size-20 shrink-0 text-xl font-semibold" onChanged={() => { void queryClient.invalidateQueries({ queryKey: ["stories"] }); }} />}
              <div className="min-w-0 flex-1">
                <p className="truncate text-sm font-semibold">{ownerName}</p>
                <div className="mt-1.5 grid grid-cols-3 text-center">
                  {stats.map((s) => {
                    const body = <><span className="block text-base font-semibold leading-tight">{s.value}</span><span className="block truncate text-[11px] text-muted-foreground">{t[s.key]}</span></>;
                    return s.key === "projects" ? <button key={s.key} type="button" onClick={() => setTab("minds")} className="min-w-0 py-1">{body}</button>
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
          <div role="tablist" className="sticky top-14 z-10 grid grid-cols-3 border-b border-border bg-background">
            {(["minds", "personas", "saved"] as const).map((k) => <button key={k} role="tab" aria-selected={tab === k} type="button" onClick={() => setTab(k)} className={`py-2.5 text-xs font-semibold ${tab === k ? "border-b-2 border-foreground text-foreground" : "text-muted-foreground"}`}>{t[k]}</button>)}
          </div>
          {tab === "minds" && <>
          <h2 className="p-3 text-sm font-semibold">{t.projects}</h2>
          {(projects.length ? <div className="grid grid-cols-3 gap-0.5">{socialGridPage(projects, gridPage).map((p) => {
            const first = videos.find((v) => v.projectId === p.id);
            return <Link key={p.id} to="/project/$id" params={{ id: p.id }} aria-label={p.title} className="relative block">
              <EntityImage kind="project" entityId={p.id} src={p.coverUrl} thumbnail={videoThumbnail(first?.youtubeId, first?.thumbnailUrl)} ownerAvatar={ownerAvatar} name={p.title} className="aspect-square w-full" />
              {!p.published && <span className="absolute left-1 top-1 rounded bg-background/85 px-1.5 py-0.5 text-[10px] font-semibold">{t.draft}</span>}
              <span className="absolute inset-x-0 bottom-0 truncate bg-linear-to-t from-background/85 to-transparent px-1.5 pb-1 pt-5 text-[10px] font-medium">{p.title} · {p.videoCount ?? videos.filter((v) => v.projectId === p.id).length} <Play className="inline size-3" /></span>
            </Link>;
          })}</div> : <p className="py-16 text-center text-sm text-muted-foreground">{t.emptyProjects}</p>)}
          <h2 className="p-3 text-sm font-semibold">{t.videos}</h2>
          <Suspense fallback={null}><VideoGrid videos={socialGridPage(videos, gridPage)} empty={t.emptyVideos} views={t.views} /></Suspense>
          </>}
          {tab === "personas" && <Suspense fallback={null}>
            <div className="space-y-5 p-4">
              <VaultHub key={search.create ?? "list"} lang={lang} startCreating={search.create === "persona"} selected={persona} onSelect={setPersona} />
              <CreatorProfileEditor personaId={persona?.id ?? null} lang={lang} />
              {persona && <details><summary className="cursor-pointer py-3">{pickCopy(UX, lang).advanced}</summary>
                <SavedMinds lang={lang} forcedPersona={persona} />
              </details>}
            </div>
          </Suspense>}
          {tab === "saved" && <div className="space-y-5 p-4"><SocialSavedGrid /><Suspense fallback={null}><SavedMinds lang={lang} /></Suspense></div>}
          {tab === "minds" && more.failed && <Button variant="outline" onClick={() => void more.loadMore()}>{t.more}</Button>}
          {tab === "minds" && Math.max(page?.totals?.projects ?? projects.length, page?.totals?.videos ?? videos.length) > gridPage * 24 && <Button variant="outline" className="my-4" disabled={more.busy} onClick={async () => { if (await more.loadMore()) setGridPage((p) => p + 1); }}>{t.more}</Button>}
        </>}
      </div>
      {userId && archiveOpen && <Suspense fallback={null}><StoryArchive open={archiveOpen} onOpenChange={setArchiveOpen} /></Suspense>}
      {userId && <AccountProfileEditor userId={userId} open={editing} onClose={() => setEditing(false)} fallbackName={ownerName} fallbackHandle={publicHandle ?? ""} fallbackAvatar={ownerAvatar} fallbackBio={ownerBio} onSaved={accountEdited} />}
      {userId && publicHandle && <AccountConnectionsSheet accountId={userId} accountName={ownerName} open={connectionTab !== null} initialTab={connectionTab ?? "followers"} onOpenChange={(open) => { if (!open) setConnectionTab(null); }} onFollowChange={(_id, following) => { queryClient.setQueryData<SocialPage>(["social-page", "account", publicHandle], (current) => current ? withAccountFollowingDelta(current, following ? 1 : -1) : current); }} />}
      {publicHandle && sharing && <ShareModal open onClose={() => setSharing(false)} content={{ kind: "mind", id: userId ?? "", title: ownerName, handle: publicHandle, image: ownerAvatar, url: `/u/${publicHandle}` }} />}
    </div>
  );
}
