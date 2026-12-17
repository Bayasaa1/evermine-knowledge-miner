import { lazy, Suspense, useEffect, useState } from "react";
import { Link, useNavigate, useRouter, type ErrorComponentProps } from "@tanstack/react-router";
import { useQueryClient } from "@tanstack/react-query";
import { ArrowLeft, Bookmark, Bot, Copy, DollarSign, ExternalLink, Flag, MessageCircle, MoreHorizontal, Play, Plus, Settings, Share2, Star, UserCheck, UserPlus } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { cryptoPaymentCopy } from "@/lib/crypto-payment-copy";
const CreatorCryptoPricing = lazy(() => import("@/components/crypto-payment-settings").then(m => ({ default: m.CreatorCryptoPricing })));
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { useSocialMore } from "@/components/social/use-social-more";
import { SocialCarousel } from "@/components/social/social-carousel";
import { BookmarkButton, SocialSavedGrid } from "@/components/social/social-bookmarks";
import { socialGridPage } from "@/lib/social-grid";
import { EntityImage } from "@/components/entity-image";
import { Localized } from "@/components/localized";
import { ShareModal } from "@/components/share-modal";
import { TalkToMindModal } from "@/components/talk-to-mind-modal";
import { AccountConnectionsSheet } from "@/components/social/account-connections-sheet";
import { AccountProfileEditor, type AccountEditResult } from "@/components/social/account-profile-editor";
const StoryArchive = lazy(() => import("@/components/story-archive").then((m) => ({ default: m.StoryArchive })));
import { StoryAvatar } from "@/components/story-avatar";
import { StoryHighlights } from "@/components/story-highlights";
import { useAuth } from "@/hooks/use-auth";
import { pickCopy, useLang } from "@/lib/i18n";
import { block, openDm, subscribe, unsubscribe } from "@/lib/friends";
import { purchaseMind } from "@/lib/purchases";
import { evermindShareUrl, type ShareContent } from "@/lib/share-content";
import { videoThumbnail } from "@/lib/avatar-image";
import { withAccountFollow, withAccountFollowingDelta, type SocialPage, type SocialProject, type SocialVideo } from "@/lib/social-page";
import type { ConnectionDirection } from "@/lib/social-connections";
import { hasInAppBack, socialParent, type SocialTab } from "@/lib/social-navigation";

const COPY = {
  en: {
    back: "Back", share: "Share", copy: "Copy link", copied: "Link copied", projects: "Projects", videos: "Videos",
    followers: "Followers", following: "Following", follow: "Follow", followed: "Following", subscribe: "Subscribe",
    chat: "Chat", edit: "Edit Profile", talkPersona: "Talk to Mind", talkProject: "Ask Project Mind",
    personas: "Personas", draft: "Draft", emptyProjects: "No projects here yet.", emptyVideos: "No videos here yet.", explore: "Explore creators", create: "Create a project",
    signin: "Sign in to continue.", notMutual: "Chat opens when you both follow each other.", failed: "That action could not be completed.",
    account: "Account", persona: "Persona", project: "Project", views: "views",
    shareProfile: "Share Profile", reportBlock: "Report / Block", confirmBlock: "Block this account? Follows and direct chat access both ways are removed.", blocked: "Account blocked",
    settings: "Settings", storyArchive: "Story Archive", storySoon: "Story Archive is coming in Step 3.", newPersona: "New Persona", mind: "Mind",
    saved: "Saved", savedMinds: "Saved Minds", savedDesc: "Open your saved videos and Minds.", reviews: "Reviews", reviewsDesc: "Read and manage written Mind reviews.",
  },
  mn: {
    back: "Буцах", share: "Хуваалцах", copy: "Холбоос хуулах", copied: "Холбоос хуулагдлаа", projects: "Төслүүд", videos: "Бичлэгүүд",
    followers: "Дагагчид", following: "Дагасан", follow: "Дагах", followed: "Дагасан", subscribe: "Захиалах",
    chat: "Чат", edit: "Профайл засах", talkPersona: "Mind-тай ярих", talkProject: "Төслийн Mind-ээс асуух",
    personas: "Персонууд", draft: "Ноорог", emptyProjects: "Энд одоогоор төсөл алга.", emptyVideos: "Энд одоогоор бичлэг алга.", explore: "Бүтээгчид хайх", create: "Төсөл үүсгэх",
    signin: "Үргэлжлүүлэхийн тулд нэвтрэнэ үү.", notMutual: "Та хоёр бие биеэ дагахад чат нээгдэнэ.", failed: "Үйлдэл хийгдсэнгүй.",
    account: "Бүртгэл", persona: "Персона", project: "Төсөл", views: "үзэлт",
    shareProfile: "Профайл хуваалцах", reportBlock: "Мэдэгдэх / Блоклох", confirmBlock: "Энэ бүртгэлийг блоклох уу? Хоёр талын дагалт ба шууд чат хаагдана.", blocked: "Бүртгэл блоклогдлоо",
    settings: "Тохиргоо", storyArchive: "Стори архив", storySoon: "Стори архив Step 3-д нээгдэнэ.", newPersona: "Шинэ Персона", mind: "Mind",
    saved: "Хадгалсан", savedMinds: "Хадгалсан Mind-үүд", savedDesc: "Хадгалсан бичлэг ба Mind-үүдээ нээх.", reviews: "Сэтгэгдэл", reviewsDesc: "Mind-д бичсэн сэтгэгдлээ уншиж, удирдах.",
  },
  ko: {
    back: "뒤로", share: "공유", copy: "링크 복사", copied: "링크가 복사되었습니다", projects: "프로젝트", videos: "영상",
    followers: "팔로워", following: "팔로잉", follow: "팔로우", followed: "팔로잉", subscribe: "구독",
    chat: "채팅", edit: "프로필 편집", talkPersona: "마인드와 대화", talkProject: "프로젝트 마인드에게 질문",
    personas: "AI 페르소나", draft: "초안", emptyProjects: "아직 프로젝트가 없습니다.", emptyVideos: "아직 영상이 없습니다.", explore: "크리에이터 탐색", create: "프로젝트 만들기",
    signin: "계속하려면 로그인하세요.", notMutual: "서로 팔로우하면 채팅이 열립니다.", failed: "작업을 완료하지 못했습니다.",
    account: "계정", persona: "페르소나", project: "프로젝트", views: "조회",
    shareProfile: "프로필 공유", reportBlock: "신고 / 차단", confirmBlock: "이 계정을 차단할까요? 양방향 팔로우와 다이렉트 채팅이 해제됩니다.", blocked: "계정을 차단했습니다",
    settings: "설정", storyArchive: "스토리 보관함", storySoon: "스토리 보관함은 3단계에서 제공됩니다.", newPersona: "새 페르소나", mind: "마인드",
    saved: "저장됨", savedMinds: "저장한 마인드", savedDesc: "저장한 영상과 마인드를 엽니다.", reviews: "리뷰", reviewsDesc: "작성한 마인드 리뷰를 읽고 관리합니다.",
  },
} as const;

export function SocialPageView({ page, selectedTab = "personas", onTabChange }: { page: SocialPage; selectedTab?: SocialTab; onTabChange?: (tab: SocialTab) => void }) {
  const { lang } = useLang();
  const t = pickCopy(COPY, lang);
  const paymentT = pickCopy(cryptoPaymentCopy, lang);
  const { userId } = useAuth();
  const navigate = useNavigate();
  const router = useRouter();
  const queryClient = useQueryClient();
  const tab = selectedTab === "saved" && !page.account.isOwner ? "personas" : selectedTab;
  const [gridPage, setGridPage] = useState(1);
  useEffect(() => setGridPage(1), [tab]);
  const setTab = (value: SocialTab) => onTabChange?.(value);
  const [sharing, setSharing] = useState(false);
  const [talk, setTalk] = useState(false);
  const [editing, setEditing] = useState(false);
  const [pricingOpen, setPricingOpen] = useState(false);
  const [archiveOpen, setArchiveOpen] = useState(false);
  const [connectionTab, setConnectionTab] = useState<ConnectionDirection | null>(null);
  const [busy, setBusy] = useState(false);
  const { account } = page;
  const imageKind = page.kind === "account" ? "user" : page.kind;
  const name = page.kind === "account" ? account.name : page.kind === "persona" ? page.persona?.name ?? t.persona : page.project?.title ?? t.project;
  const image = page.kind === "account" ? account.avatarUrl : page.kind === "persona" ? page.persona?.avatarUrl : page.project?.coverUrl;
  const bio = page.kind === "account" ? account.bio : page.kind === "persona" ? page.persona?.bio ?? "" : page.project?.description ?? "";
  const mindId = page.kind === "persona" ? `persona:${page.persona?.id ?? ""}` : page.kind === "project" ? `project:${page.project?.id ?? ""}` : null;
  const content: ShareContent = page.kind === "account"
    ? { kind: "mind", id: account.id, title: account.name, handle: account.username, image: account.avatarUrl, url: `/u/${account.username}` }
    : page.kind === "persona"
      ? { kind: "mind", id: page.persona?.id ?? "", mindId, title: name, handle: account.username, image, url: `/persona/${page.persona?.id ?? ""}` }
      : { kind: "project", id: page.project?.id ?? "", mindId, title: name, creator: page.project?.creatorName, handle: account.username, image, personaId: page.project?.personaId, projectId: page.project?.id, url: `/project/${page.project?.id ?? ""}` };
  const paidProject = page.projects.find((project) => Number(project.price) > 0);
  const paidTarget = page.kind === "persona" && Number(page.persona?.price) > 0
    ? { mindId: `persona:${page.persona?.id}`, title: page.persona?.name ?? name }
    : paidProject ? { mindId: `project:${paidProject.id}`, title: paidProject.title } : null;
  const pageKey = page.kind === "account" ? account.username : page.kind === "persona" ? page.persona?.id : page.project?.id;

  const more = useSocialMore(page, pageKey ?? "");
  const queryKey = ["social-page", page.kind, pageKey] as const;
  const refresh = () => queryClient.invalidateQueries({ queryKey });
  const patchPage = (update: (current: SocialPage) => SocialPage) => queryClient.setQueryData<SocialPage>(queryKey, (current) => current ? update(current) : current);
  useEffect(() => {
    // Public SSR has no browser session; refresh once auth is known so owner and Follow state are current.
    if (userId) void queryClient.invalidateQueries({ queryKey: ["social-page", page.kind, pageKey] });
  }, [userId, queryClient, page.kind, pageKey]);
  const socialAction = async () => {
    if (!userId) { toast.error(t.signin); await navigate({ to: "/auth" }); return; }
    if (busy) return;
    const previous = page;
    const next = !account.isFollowing;
    setBusy(true);
    patchPage((current) => withAccountFollow(current, next));
    try {
      if (next) await subscribe(account.id); else await unsubscribe(account.id);
      await refresh();
    } catch { queryClient.setQueryData(queryKey, previous); toast.error(t.failed); }
    finally { setBusy(false); }
  };
  const subscribeToPaid = async () => {
    if (!userId) { toast.error(t.signin); await navigate({ to: "/auth" }); return; }
    if (!paidTarget || busy) return;
    setBusy(true);
    try {
      const result = await purchaseMind({ mindId: paidTarget.mindId, category: "knowledge", plan: "month" });
      if (result.error) throw new Error(result.error);
      toast.success(`${t.subscribe} — ${paidTarget.title}`);
    } catch { toast.error(t.failed); }
    finally { setBusy(false); }
  };
  const blockAccount = async () => {
    if (!userId) { toast.error(t.signin); await navigate({ to: "/auth" }); return; }
    if (busy || !window.confirm(t.confirmBlock)) return;
    setBusy(true);
    try { await block(account.id); toast.success(t.blocked); await refresh(); }
    catch { toast.error(t.failed); }
    finally { setBusy(false); }
  };
  const accountEdited = (value: AccountEditResult) => {
    const oldHandle = account.username;
    patchPage((current) => ({ ...current, account: { ...current.account, name: value.name, username: value.username, bio: value.bio, avatarUrl: value.avatarUrl } }));
    if (value.username && value.username !== oldHandle) void navigate({ to: "/u/$handle", params: { handle: value.username } });
  };
  const startChat = async () => {
    if (!userId) { toast.error(t.signin); await navigate({ to: "/auth" }); return; }
    if (busy) return;
    setBusy(true);
    try { const roomId = await openDm(account.id); await navigate({ to: "/chats/$roomId", params: { roomId } }); }
    catch (error) { toast.error(error instanceof Error && error.message === "not_mutual" ? t.notMutual : t.failed); }
    finally { setBusy(false); }
  };
  const copyLink = () => {
    const url = evermindShareUrl(content, window.location.origin);
    void navigator.clipboard.writeText(url).then(() => toast.success(t.copied)).catch(() => toast.error(t.failed));
  };

  return <main className="min-h-screen bg-background pb-[calc(env(safe-area-inset-bottom)+112px)] text-foreground">
    <div className="mx-auto max-w-3xl px-4 pt-[calc(env(safe-area-inset-top)+8px)]">
      <header className="sticky top-0 z-30 -mx-4 flex min-h-14 items-center gap-2 border-b border-border bg-background/95 px-3 py-2">
        <Button variant="ghost" size="icon" aria-label={t.back} onClick={() => { if (hasInAppBack(window.history.length, router.state.location.state.__TSR_index)) router.history.back(); else void navigate({ ...socialParent(page), replace: true }); }}><ArrowLeft /></Button>
        <div className="min-w-0 flex-1 truncate text-center text-sm font-semibold">{page.kind === "account" ? `@${account.username}` : name}</div>
        <DropdownMenu><DropdownMenuTrigger asChild><Button variant="ghost" size="icon" aria-label={t.share}><MoreHorizontal /></Button></DropdownMenuTrigger>
          <DropdownMenuContent align="end">
            <DropdownMenuItem onSelect={() => setSharing(true)}><Share2 />{page.kind === "account" ? t.shareProfile : t.share}</DropdownMenuItem>
            <DropdownMenuItem onSelect={copyLink}><Copy />{t.copy}</DropdownMenuItem>
            {page.kind === "account" && (account.isOwner ? <>
              <DropdownMenuItem onSelect={() => void navigate({ to: "/settings" })}><Settings />{t.settings}</DropdownMenuItem>
              <DropdownMenuItem onSelect={() => setArchiveOpen(true)}><Bookmark />{t.storyArchive}</DropdownMenuItem>
            </> : <DropdownMenuItem onSelect={() => void blockAccount()}><Flag />{t.reportBlock}</DropdownMenuItem>)}
          </DropdownMenuContent>
        </DropdownMenu>
      </header>

      <section className="py-6">
        <div className="flex items-start gap-4">
          {page.kind === "account" ? <StoryAvatar userId={account.id} name={name} src={image} owner={account.isOwner} className="size-20 text-xl font-semibold sm:size-24" onChanged={refresh} /> : <EntityImage kind={imageKind} entityId={page.kind === "persona" ? page.persona?.id : page.project?.id} src={image} thumbnail={videoThumbnail(page.videos[0]?.youtubeId, page.videos[0]?.thumbnailUrl)} ownerAvatar={account.avatarUrl} name={name} className={`size-20 text-xl font-semibold sm:size-24 ${page.kind === "project" ? "rounded-2xl" : "rounded-full"}`} />}
          <div className="min-w-0 flex-1 pt-1">
            <h1 className="break-words text-2xl font-bold tracking-tight"><Localized text={name} /></h1>
            <p className="mt-1 break-words text-sm text-muted-foreground">{page.kind === "account" ? `@${account.username}` : page.kind === "persona" ? page.persona?.handle : page.project?.creatorName}</p>
            {page.kind === "account" && <div className="mt-4 grid grid-cols-3 gap-1.5">
              <button type="button" onClick={() => setTab("projects")} className="rounded-xl border border-border bg-card px-1 py-2 text-center transition-colors hover:border-primary/60"><strong className="block text-sm">{account.projects}</strong><span className="block text-[10px] leading-4 text-muted-foreground">{t.projects}</span></button>
              {(["followers", "following"] as const).map((item) => <button type="button" key={item} disabled={busy} onClick={() => setConnectionTab(item)} className="rounded-xl border border-border bg-card px-1 py-2 text-center transition-colors hover:border-primary/60 disabled:opacity-60"><strong className="block text-sm">{account[item]}</strong><span className="block text-[10px] leading-4 text-muted-foreground">{t[item]}</span></button>)}
            </div>}
          </div>
        </div>
        {bio && <p className="mt-4 whitespace-pre-wrap break-words text-sm leading-6 text-muted-foreground"><Localized text={bio} /></p>}
        {page.kind !== "account" && <div className="mt-4 flex flex-wrap gap-2">
          {page.project?.personaId && <Link to="/persona/$id" params={{ id: page.project.personaId }} className="inline-flex items-center gap-1.5 rounded-full border border-border bg-card px-3 py-1.5 text-xs"><Bot className="size-3.5" />{page.project.creatorName}</Link>}
          {account.username && <Link to="/u/$handle" params={{ handle: account.username }} className="inline-flex items-center gap-1.5 rounded-full border border-border bg-card px-3 py-1.5 text-xs"><EntityImage kind="user" entityId={account.id} src={account.avatarUrl} name={account.name} className="size-5 rounded-full text-[8px]" />{account.name}</Link>}
        </div>}
        <div className="mt-5 grid grid-cols-[minmax(0,1fr)_auto] gap-2 sm:flex [&>button]:min-w-0 [&>button]:h-auto [&>button]:min-h-10 [&>button]:whitespace-normal">
          {page.kind === "account" ? account.isOwner ? <>
            <Button variant="secondary" className="flex-1" onClick={() => setEditing(true)}>{t.edit}</Button>
            <Button className="flex-1" onClick={() => setSharing(true)}><Share2 />{t.share}</Button>
          </> : <>
            <Button className="flex-1" disabled={busy} onClick={() => void socialAction()}>{account.isFollowing ? <UserCheck /> : <UserPlus />}{account.isFollowing ? t.followed : t.follow}</Button>
            {paidTarget && <Button variant="outline" className="flex-1" disabled={busy} onClick={() => void subscribeToPaid()}>{t.subscribe}</Button>}
            <Button variant="secondary" className="flex-1" disabled={busy} onClick={() => void startChat()}><MessageCircle />{t.chat}</Button>
          </> : <>
            <Button className="flex-1" onClick={() => setTalk(true)}><MessageCircle />{page.kind === "persona" ? t.talkPersona : t.talkProject}</Button>
            {paidTarget && !account.isOwner && <Button variant="outline" disabled={busy} onClick={() => void subscribeToPaid()}>{t.subscribe}</Button>}
            {account.isOwner && <Button variant="outline" size="icon" aria-label={paymentT.pricing} title={paymentT.pricing} onClick={() => setPricingOpen(true)}><DollarSign /></Button>}
            <Button variant="secondary" onClick={() => setSharing(true)}><Share2 />{t.share}</Button>
            <BookmarkButton item={{ kind: page.kind === "persona" ? "persona" : "project", id: pageKey ?? "", title: name, image }} />
          </>}
        </div>
        {page.kind === "account" && <StoryHighlights userId={account.id} />}
      </section>

      {page.kind === "account" ? <>
        <div role="tablist" className={`grid border-b border-border ${account.isOwner ? "grid-cols-3" : "grid-cols-2"}`}>
          {(["personas", "projects", ...(account.isOwner ? ["saved"] : [])] as SocialTab[]).map((item) => <Button key={item} variant="ghost" role="tab" aria-selected={tab === item} onClick={() => setTab(item)} className={`rounded-none border-b-2 text-xs ${tab === item ? "border-foreground" : "border-transparent text-muted-foreground"}`}>{t[item === "videos" ? "projects" : item]}</Button>)}
        </div>
        <section className="pt-1">{tab === "saved" && account.isOwner ? <SocialSavedGrid /> : tab === "projects" ? <ProjectGrid projects={socialGridPage(page.projects, gridPage)} videos={page.videos} accountAvatar={account.avatarUrl} empty={t.emptyProjects} draft={t.draft} mind={t.mind} /> : <div className="grid grid-cols-3 gap-0.5">{socialGridPage(page.personas, gridPage).map((p) => <Link key={p.id} to="/persona/$id" params={{ id: p.id }} aria-label={p.name} className="relative min-w-0">
          <EntityImage kind="persona" entityId={p.id} src={p.avatarUrl} ownerAvatar={account.avatarUrl} name={p.name} className="aspect-square w-full" />
          <span className="absolute inset-x-0 bottom-0 truncate bg-background/85 p-1 text-[10px]">{p.name} · {p.projectCount ?? page.projects.filter((project) => project.personaId === p.id).length} {t.projects}</span>
        </Link>)}</div>}
        {tab !== "saved" && (tab === "projects" ? page.totals?.projects ?? page.projects.length : page.totals?.personas ?? page.personas.length) > gridPage * 24 && <Button variant="outline" className="my-4" disabled={more.busy} onClick={async () => { if (await more.loadMore()) setGridPage((p) => p + 1); }}>{pickCopy({ en: "Load more", mn: "Цааш үзэх", ko: "더 보기" }, lang)}</Button>}
        </section>
      </> : <>
        <h2 className="mb-3 text-sm font-semibold">{page.kind === "persona" ? t.projects : t.videos}</h2>
        <SocialCarousel id={`${page.kind}:${pageKey}`} items={page.kind === "persona" ? page.projects.map((project) => <div className="relative">
          <Link to="/project/$id" params={{ id: project.id }} aria-label={project.title} className="block"><EntityImage kind="project" entityId={project.id} src={project.coverUrl} thumbnail={videoThumbnail(page.videos.find((v) => v.projectId === project.id)?.youtubeId)} ownerAvatar={account.avatarUrl} name={project.title} className="aspect-[4/3] w-full" /><h3 className="p-3 text-sm font-semibold">{project.title} · {project.videoCount ?? page.videos.filter((v) => v.projectId === project.id).length} {t.videos}</h3></Link>
          <div className="absolute bottom-12 right-3"><BookmarkButton item={{ kind: "project", id: project.id, title: project.title, image: project.coverUrl }} /></div>
        </div>) : page.videos.map((video) => <div className="relative"><Link to="/" search={{ video: video.id, project: video.projectId }} aria-label={video.title} className="block"><EntityImage kind="video" src={videoThumbnail(video.youtubeId, video.thumbnailUrl)} name={video.title} className="aspect-[4/3] w-full" /><h3 className="p-3 text-sm font-semibold">{video.title}</h3></Link><div className="absolute bottom-12 right-3"><BookmarkButton item={{ kind: "video", id: video.id, title: video.title, image: videoThumbnail(video.youtubeId, video.thumbnailUrl), projectId: video.projectId }} /></div></div>)} />
        {(page.kind === "persona" ? page.totals?.projects ?? page.projects.length : page.totals?.videos ?? page.videos.length) > (page.kind === "persona" ? page.projects.length : page.videos.length) && <Button variant="outline" disabled={more.busy} onClick={() => void more.loadMore()}>{pickCopy({ en: "Load more", mn: "Цааш үзэх", ko: "더 보기" }, lang)}</Button>}
        {!(page.kind === "persona" ? page.projects.length : page.videos.length) && <p className="py-12 text-center text-sm text-muted-foreground">{page.kind === "persona" ? t.emptyProjects : t.emptyVideos}</p>}
      </>}

    </div>
    {account.isOwner && mindId && pricingOpen && <Dialog open onOpenChange={setPricingOpen}><DialogContent className="max-w-md"><DialogHeader><DialogTitle>{paymentT.pricing}</DialogTitle></DialogHeader><Suspense fallback={null}><CreatorCryptoPricing lang={lang} target={{ id: pageKey ?? "", type: page.kind === "persona" ? "persona" : "project", title: name, price: Number(page.kind === "persona" ? page.persona?.price ?? 0 : page.project?.price ?? 0) }} onSaved={() => { setPricingOpen(false); void refresh(); }} /></Suspense></DialogContent></Dialog>}
    {sharing && <ShareModal open onClose={() => setSharing(false)} content={content} />}
    {mindId && <TalkToMindModal open={talk} onClose={() => setTalk(false)} mindId={mindId} mindName={name} />}
    {page.kind === "account" && <AccountConnectionsSheet accountId={account.id} accountName={account.name} open={connectionTab !== null} initialTab={connectionTab ?? "followers"} onOpenChange={(open) => { if (!open) setConnectionTab(null); }} onFollowChange={(_id, following) => {
      if (account.isOwner) patchPage((current) => withAccountFollowingDelta(current, following ? 1 : -1));
    }} />}
    {page.kind === "account" && account.isOwner && userId && archiveOpen && <Suspense fallback={null}><StoryArchive open={archiveOpen} onOpenChange={setArchiveOpen} /></Suspense>}
    {page.kind === "account" && account.isOwner && userId && <AccountProfileEditor userId={userId} open={editing} onClose={() => setEditing(false)} fallbackName={account.name} fallbackHandle={account.username} fallbackAvatar={account.avatarUrl} fallbackBio={account.bio} onSaved={accountEdited} />}
  </main>;
}

function ProjectGrid({ projects, videos, accountAvatar, empty, draft, mind }: { projects: SocialProject[]; videos: SocialVideo[]; accountAvatar: string | null; empty: string; draft: string; mind: string }) {
  if (!projects.length) return <p className="py-16 text-center text-sm text-muted-foreground">{empty}</p>;
  return <div className="grid grid-cols-3 gap-0.5">{projects.map((project) => {
    const projectVideos = videos.filter((video) => video.projectId === project.id);
    const firstVideo = projectVideos[0];
    return <Link key={project.id} to="/project/$id" params={{ id: project.id }} className="group min-w-0 overflow-hidden bg-card">
      <div className="relative"><EntityImage kind="project" entityId={project.id} src={project.coverUrl} thumbnail={videoThumbnail(firstVideo?.youtubeId, firstVideo?.thumbnailUrl)} ownerAvatar={accountAvatar} name={project.title} className="aspect-square w-full" /><ExternalLink className="absolute bottom-3 right-3 size-4 text-background opacity-0 transition-opacity group-hover:opacity-100" />{!project.published && <span className="absolute left-3 top-3 rounded-full bg-background/90 px-2 py-1 text-[10px] font-semibold text-foreground">{draft}</span>}</div>
      <div className="p-1"><h3 className="line-clamp-2 text-[10px] font-semibold"><Localized text={project.title} /></h3><div className="mt-1 flex flex-wrap items-center justify-between gap-1 text-[10px] text-muted-foreground"><span>{project.videoCount ?? projectVideos.length} · <Play className="inline size-3" /></span><span className="inline-flex items-center gap-1 rounded-full border border-border px-2 py-0.5"><Bot className="size-3" />{mind}</span></div></div>
    </Link>;
  })}</div>;
}

export function VideoGrid({ videos, empty, views }: { videos: SocialVideo[]; empty: string; views: string }) {
  if (!videos.length) return <p className="py-16 text-center text-sm text-muted-foreground">{empty}</p>;
  return <div className="grid grid-cols-3 gap-1">{videos.map((video) => <Link key={video.id} to="/" search={{ video: video.id, project: video.projectId }} aria-label={video.title} className="group relative min-w-0 overflow-hidden rounded-md border border-border bg-card">
    <EntityImage kind="video" src={videoThumbnail(video.youtubeId, video.thumbnailUrl)} name={video.title} className="aspect-[3/4] w-full" />
    <span className="absolute inset-x-0 bottom-0 flex items-center gap-1 bg-gradient-to-t from-background/90 to-transparent px-2 pb-2 pt-8 text-[10px] font-medium text-foreground"><Play className="size-3 fill-current" />{video.viewCount} <span className="hidden min-[380px]:inline">{views}</span></span>
  </Link>)}</div>;
}

function OwnerSavedPanel({ savedMinds, savedDesc, reviews, reviewsDesc }: { savedMinds: string; savedDesc: string; reviews: string; reviewsDesc: string }) {
  return <div className="grid gap-3 sm:grid-cols-2">
    <Link to="/profile" search={{ tab: "saved" }} className="rounded-2xl border border-border bg-card p-4 transition-colors hover:border-primary/60"><Bookmark className="size-5 text-muted-foreground" /><h3 className="mt-3 text-sm font-semibold">{savedMinds}</h3><p className="mt-1 text-xs leading-5 text-muted-foreground">{savedDesc}</p></Link>
    <Link to="/profile" search={{ tab: "personas" }} className="rounded-2xl border border-border bg-card p-4 transition-colors hover:border-primary/60"><Star className="size-5 text-muted-foreground" /><h3 className="mt-3 text-sm font-semibold">{reviews}</h3><p className="mt-1 text-xs leading-5 text-muted-foreground">{reviewsDesc}</p></Link>
  </div>;
}

export function SocialPageNotFound() {
  const { lang } = useLang();
  return <main className="flex min-h-screen flex-col items-center justify-center bg-background px-6 pb-28 text-center text-foreground"><Bot className="size-8 text-muted-foreground" /><h1 className="mt-4 text-xl font-semibold">{pickCopy({ en: "This page is unavailable", mn: "Энэ хуудас олдсонгүй", ko: "이 페이지를 찾을 수 없습니다" }, lang)}</h1><p className="mt-2 text-sm text-muted-foreground">{pickCopy({ en: "It may have been removed or is not public.", mn: "Устгасан эсвэл нийтэд нээлттэй биш байж болно.", ko: "삭제되었거나 공개되지 않은 페이지일 수 있습니다." }, lang)}</p><Button asChild className="mt-5"><Link to="/search" search={{ q: "" }}>{pickCopy({ en: "Back to Search", mn: "Хайлт руу буцах", ko: "검색으로 돌아가기" }, lang)}</Link></Button></main>;
}

export function SocialPageError({ reset }: ErrorComponentProps) {
  const router = useRouter();
  const { lang } = useLang();
  return <main className="flex min-h-screen flex-col items-center justify-center bg-background px-6 pb-28 text-center text-foreground"><p role="alert" className="text-sm text-muted-foreground">{pickCopy({ en: "Could not load this page. Please try again.", mn: "Хуудсыг ачаалж чадсангүй. Дахин оролдоно уу.", ko: "페이지를 불러오지 못했습니다. 다시 시도하세요." }, lang)}</p><Button className="mt-5" onClick={() => { void router.invalidate({ sync: true }).then(reset); }}>{pickCopy({ en: "Try again", mn: "Дахин оролдох", ko: "다시 시도" }, lang)}</Button></main>;
}
