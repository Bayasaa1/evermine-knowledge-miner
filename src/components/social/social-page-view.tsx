import { useEffect, useState } from "react";
import { Link, useNavigate, useRouter, type ErrorComponentProps } from "@tanstack/react-router";
import { useQueryClient } from "@tanstack/react-query";
import { ArrowLeft, Bot, Copy, ExternalLink, MessageCircle, MoreHorizontal, Play, Share2, UserCheck, UserPlus } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { EntityImage } from "@/components/entity-image";
import { Localized } from "@/components/localized";
import { ShareModal } from "@/components/share-modal";
import { TalkToMindModal } from "@/components/talk-to-mind-modal";
import { useAuth } from "@/hooks/use-auth";
import { pickCopy, useLang } from "@/lib/i18n";
import { openDm, subscribe, unsubscribe } from "@/lib/friends";
import { purchaseMind } from "@/lib/purchases";
import { evermindShareUrl, type ShareContent } from "@/lib/share-content";
import { videoThumbnail } from "@/lib/avatar-image";
import type { SocialPage, SocialProject, SocialVideo } from "@/lib/social-page";

const COPY = {
  en: {
    back: "Back", share: "Share", copy: "Copy link", copied: "Link copied", projects: "Projects", videos: "Videos",
    followers: "Followers", following: "Following", follow: "Follow", followed: "Following", subscribe: "Subscribe",
    chat: "Chat", edit: "Edit Profile", talkPersona: "Talk to Mind", talkProject: "Ask Project Mind",
    personas: "AI Personas", draft: "Draft", emptyProjects: "No projects here yet.", emptyVideos: "No videos here yet.",
    signin: "Sign in to continue.", notMutual: "Chat opens when you both follow each other.", failed: "That action could not be completed.",
    account: "Account", persona: "Persona", project: "Project", views: "views",
  },
  mn: {
    back: "Буцах", share: "Хуваалцах", copy: "Холбоос хуулах", copied: "Холбоос хуулагдлаа", projects: "Төслүүд", videos: "Бичлэгүүд",
    followers: "Дагагчид", following: "Дагасан", follow: "Дагах", followed: "Дагасан", subscribe: "Захиалах",
    chat: "Чат", edit: "Профайл засах", talkPersona: "Mind-тай ярих", talkProject: "Төслийн Mind-ээс асуух",
    personas: "AI Персонууд", draft: "Ноорог", emptyProjects: "Энд одоогоор төсөл алга.", emptyVideos: "Энд одоогоор бичлэг алга.",
    signin: "Үргэлжлүүлэхийн тулд нэвтрэнэ үү.", notMutual: "Та хоёр бие биеэ дагахад чат нээгдэнэ.", failed: "Үйлдэл хийгдсэнгүй.",
    account: "Бүртгэл", persona: "Персона", project: "Төсөл", views: "үзэлт",
  },
  ko: {
    back: "뒤로", share: "공유", copy: "링크 복사", copied: "링크가 복사되었습니다", projects: "프로젝트", videos: "영상",
    followers: "팔로워", following: "팔로잉", follow: "팔로우", followed: "팔로잉", subscribe: "구독",
    chat: "채팅", edit: "프로필 편집", talkPersona: "마인드와 대화", talkProject: "프로젝트 마인드에게 질문",
    personas: "AI 페르소나", draft: "초안", emptyProjects: "아직 프로젝트가 없습니다.", emptyVideos: "아직 영상이 없습니다.",
    signin: "계속하려면 로그인하세요.", notMutual: "서로 팔로우하면 채팅이 열립니다.", failed: "작업을 완료하지 못했습니다.",
    account: "계정", persona: "페르소나", project: "프로젝트", views: "조회",
  },
} as const;

export function SocialPageView({ page }: { page: SocialPage }) {
  const { lang } = useLang();
  const t = pickCopy(COPY, lang);
  const { userId } = useAuth();
  const navigate = useNavigate();
  const router = useRouter();
  const queryClient = useQueryClient();
  const [tab, setTab] = useState<"projects" | "videos">(page.kind === "project" ? "videos" : "projects");
  const [sharing, setSharing] = useState(false);
  const [talk, setTalk] = useState(false);
  const [busy, setBusy] = useState(false);
  const { account } = page;
  const imageKind = page.kind === "account" ? "user" : page.kind;
  const name = page.kind === "account" ? account.name : page.kind === "persona" ? page.persona?.name ?? "Persona" : page.project?.title ?? "Project";
  const image = page.kind === "account" ? account.avatarUrl : page.kind === "persona" ? page.persona?.avatarUrl : page.project?.coverUrl;
  const bio = page.kind === "account" ? account.bio : page.kind === "persona" ? page.persona?.bio ?? "" : page.project?.description ?? "";
  const mindId = page.kind === "persona" ? `persona:${page.persona?.id ?? ""}` : page.kind === "project" ? `project:${page.project?.id ?? ""}` : null;
  const content: ShareContent = page.kind === "account"
    ? { kind: "mind", id: account.id, title: account.name, handle: account.username, image: account.avatarUrl, url: `/u/${account.username}` }
    : page.kind === "persona"
      ? { kind: "mind", id: page.persona?.id ?? "", mindId, title: name, handle: account.username, image, url: `/persona/${page.persona?.id ?? ""}` }
      : { kind: "project", id: page.project?.id ?? "", mindId, title: name, creator: page.project?.creatorName, handle: account.username, image, personaId: page.project?.personaId, projectId: page.project?.id, url: `/project/${page.project?.id ?? ""}` };
  const paidProject = page.projects.find((project) => Number(project.price) > 0);
  const pageKey = page.kind === "account" ? account.username : page.kind === "persona" ? page.persona?.id : page.project?.id;

  const refresh = () => queryClient.invalidateQueries({ queryKey: ["social-page", page.kind, pageKey] });
  useEffect(() => {
    // Public SSR has no browser session; refresh once auth is known so owner and Follow state are current.
    if (userId) void queryClient.invalidateQueries({ queryKey: ["social-page", page.kind, pageKey] });
  }, [userId, queryClient, page.kind, pageKey]);
  const socialAction = async () => {
    if (!userId) { toast.error(t.signin); await navigate({ to: "/auth" }); return; }
    if (busy) return;
    setBusy(true);
    try {
      if (paidProject) {
        const result = await purchaseMind({ mindId: `project:${paidProject.id}`, category: "knowledge", plan: "lifetime" });
        if (result.error) throw new Error(result.error);
        toast.success(`${t.subscribe} — ${paidProject.title}`);
      } else {
        if (account.isFollowing) await unsubscribe(account.id); else await subscribe(account.id);
        await refresh();
      }
    } catch (error) { toast.error(error instanceof Error ? error.message : t.failed); }
    finally { setBusy(false); }
  };
  const startChat = async () => {
    if (!userId) { toast.error(t.signin); await navigate({ to: "/auth" }); return; }
    if (busy) return;
    setBusy(true);
    try { const roomId = await openDm(account.id); await navigate({ to: "/chats/$roomId", params: { roomId } }); }
    catch (error) { toast.error(error instanceof Error && error.message === "not_mutual" ? t.notMutual : error instanceof Error ? error.message : t.failed); }
    finally { setBusy(false); }
  };
  const copyLink = () => {
    const url = evermindShareUrl(content, window.location.origin);
    void navigator.clipboard.writeText(url).then(() => toast.success(t.copied));
  };

  return <main className="min-h-screen bg-background pb-32 text-foreground">
    <div className="mx-auto max-w-3xl px-4 pt-[calc(env(safe-area-inset-top)+8px)]">
      <header className="sticky top-0 z-30 -mx-4 flex min-h-14 items-center gap-2 border-b border-border bg-background/95 px-3 py-2 backdrop-blur">
        <Button variant="ghost" size="icon" aria-label={t.back} onClick={() => { if (window.history.length > 1) router.history.back(); else void navigate({ to: "/" }); }}><ArrowLeft /></Button>
        <div className="min-w-0 flex-1 truncate text-center text-sm font-semibold">{page.kind === "account" ? `@${account.username}` : name}</div>
        <DropdownMenu><DropdownMenuTrigger asChild><Button variant="ghost" size="icon" aria-label={t.share}><MoreHorizontal /></Button></DropdownMenuTrigger>
          <DropdownMenuContent align="end"><DropdownMenuItem onSelect={() => setSharing(true)}><Share2 />{t.share}</DropdownMenuItem><DropdownMenuItem onSelect={copyLink}><Copy />{t.copy}</DropdownMenuItem></DropdownMenuContent>
        </DropdownMenu>
      </header>

      <section className="py-6">
        <div className="flex items-start gap-4">
          <EntityImage kind={imageKind} entityId={page.kind === "account" ? account.id : page.kind === "persona" ? page.persona?.id : page.project?.id} src={image} thumbnail={videoThumbnail(page.videos[0]?.youtubeId, page.videos[0]?.thumbnailUrl)} ownerAvatar={account.avatarUrl} name={name} className={`size-20 text-xl font-semibold sm:size-24 ${page.kind === "project" ? "rounded-2xl" : "rounded-full"}`} />
          <div className="min-w-0 flex-1 pt-1">
            <h1 className="break-words text-2xl font-bold tracking-tight"><Localized text={name} /></h1>
            <p className="mt-1 text-sm text-muted-foreground">{page.kind === "account" ? `@${account.username}` : page.kind === "persona" ? page.persona?.handle : page.project?.creatorName}</p>
            {page.kind === "account" && <div className="mt-4 grid grid-cols-3 gap-2">
              {[[account.projects, t.projects], [account.followers, t.followers], [account.following, t.following]].map(([value, label]) => <div key={label} className="rounded-xl border border-border bg-card px-2 py-2 text-center"><strong className="block text-sm">{value}</strong><span className="block truncate text-[11px] text-muted-foreground">{label}</span></div>)}
            </div>}
          </div>
        </div>
        {bio && <p className="mt-4 whitespace-pre-wrap break-words text-sm leading-6 text-muted-foreground"><Localized text={bio} /></p>}
        {page.kind !== "account" && <div className="mt-4 flex flex-wrap gap-2">
          {page.project?.personaId && <Link to="/persona/$id" params={{ id: page.project.personaId }} className="inline-flex items-center gap-1.5 rounded-full border border-border bg-card px-3 py-1.5 text-xs"><Bot className="size-3.5" />{page.project.creatorName}</Link>}
          {account.username && <Link to="/u/$handle" params={{ handle: account.username }} className="inline-flex items-center gap-1.5 rounded-full border border-border bg-card px-3 py-1.5 text-xs"><EntityImage kind="user" entityId={account.id} src={account.avatarUrl} name={account.name} className="size-5 rounded-full text-[8px]" />{account.name}</Link>}
        </div>}
        <div className="mt-5 flex gap-2">
          {page.kind === "account" ? account.isOwner ? <>
            <Link to="/profile" className="flex-1"><Button variant="secondary" className="w-full">{t.edit}</Button></Link>
            <Button className="flex-1" onClick={() => setSharing(true)}><Share2 />{t.share}</Button>
          </> : <>
            <Button className="flex-1" disabled={busy} onClick={() => void socialAction()}>{account.isFollowing && !paidProject ? <UserCheck /> : <UserPlus />}{paidProject ? t.subscribe : account.isFollowing ? t.followed : t.follow}</Button>
            <Button variant="secondary" className="flex-1" disabled={busy} onClick={() => void startChat()}><MessageCircle />{t.chat}</Button>
          </> : <>
            <Button className="flex-1" onClick={() => setTalk(true)}><MessageCircle />{page.kind === "persona" ? t.talkPersona : t.talkProject}</Button>
            <Button variant="secondary" onClick={() => setSharing(true)}><Share2 />{t.share}</Button>
          </>}
        </div>
      </section>

      {page.kind === "account" && page.personas.length > 0 && <section aria-label={t.personas} className="pb-6">
        <h2 className="mb-3 text-sm font-semibold">{t.personas}</h2>
        <div className="flex gap-3 overflow-x-auto pb-2">{page.personas.map((persona) => <Link key={persona.id} to="/persona/$id" params={{ id: persona.id }} className="w-40 shrink-0 rounded-2xl border border-border bg-card p-3 transition-colors hover:border-primary/60">
          <EntityImage kind="persona" entityId={persona.id} src={persona.avatarUrl} name={persona.name} className="size-12 rounded-full text-sm" />
          <span className="mt-3 block truncate text-sm font-semibold">{persona.name}</span><span className="mt-0.5 block truncate text-xs text-muted-foreground">{persona.handle}</span>
        </Link>)}</div>
      </section>}

      {page.kind === "project" ? <h2 className="border-b border-border pb-3 text-sm font-semibold">{t.videos} · {page.videos.length}</h2> : <div role="tablist" className="grid grid-cols-2 border-b border-border">
        {(["projects", "videos"] as const).map((item) => <button key={item} role="tab" aria-selected={tab === item} onClick={() => setTab(item)} className={`border-b-2 py-3 text-sm font-semibold ${tab === item ? "border-primary text-foreground" : "border-transparent text-muted-foreground"}`}>{t[item]} · {item === "projects" ? page.projects.length : page.videos.length}</button>)}
      </div>}
      <section className="pt-4">{tab === "projects" && page.kind !== "project" ? <ProjectGrid projects={page.projects} accountAvatar={account.avatarUrl} empty={t.emptyProjects} draft={t.draft} /> : <VideoGrid videos={page.videos} empty={t.emptyVideos} views={t.views} />}</section>
    </div>
    {sharing && <ShareModal open onClose={() => setSharing(false)} content={content} />}
    {mindId && <TalkToMindModal open={talk} onClose={() => setTalk(false)} mindId={mindId} mindName={name} />}
  </main>;
}

function ProjectGrid({ projects, accountAvatar, empty, draft }: { projects: SocialProject[]; accountAvatar: string | null; empty: string; draft: string }) {
  if (!projects.length) return <p className="py-16 text-center text-sm text-muted-foreground">{empty}</p>;
  return <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">{projects.map((project) => <Link key={project.id} to="/project/$id" params={{ id: project.id }} className="group overflow-hidden rounded-2xl border border-border bg-card transition-colors hover:border-primary/60">
    <div className="relative"><EntityImage kind="project" entityId={project.id} src={project.coverUrl} ownerAvatar={accountAvatar} name={project.title} className="aspect-video w-full" /><ExternalLink className="absolute bottom-3 right-3 size-4 text-background opacity-0 transition-opacity group-hover:opacity-100" />{!project.published && <span className="absolute left-3 top-3 rounded-full bg-background/90 px-2 py-1 text-[10px] font-semibold text-foreground">{draft}</span>}</div>
    <div className="p-3"><h3 className="line-clamp-2 text-sm font-semibold"><Localized text={project.title} /></h3>{project.description && <p className="mt-1 line-clamp-2 text-xs leading-5 text-muted-foreground"><Localized text={project.description} /></p>}</div>
  </Link>)}</div>;
}

function VideoGrid({ videos, empty, views }: { videos: SocialVideo[]; empty: string; views: string }) {
  if (!videos.length) return <p className="py-16 text-center text-sm text-muted-foreground">{empty}</p>;
  return <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">{videos.map((video) => <Link key={video.id} to="/" search={{ video: video.id, project: video.projectId }} className="group min-w-0 overflow-hidden rounded-xl border border-border bg-card">
    <div className="relative"><EntityImage kind="video" src={videoThumbnail(video.youtubeId, video.thumbnailUrl)} name={video.title} className="aspect-video w-full" /><span className="absolute inset-0 flex items-center justify-center bg-background/0 transition-colors group-hover:bg-background/20"><Play className="size-7 fill-current opacity-0 group-hover:opacity-100" /></span></div>
    <div className="p-2.5"><h3 className="line-clamp-2 min-h-8 text-xs font-semibold leading-4"><Localized text={video.title} /></h3><p className="mt-1 text-[11px] text-muted-foreground">{video.viewCount} {views}</p></div>
  </Link>)}</div>;
}

export function SocialPageNotFound() {
  const { lang } = useLang();
  return <main className="flex min-h-screen flex-col items-center justify-center bg-background px-6 text-center text-foreground"><Bot className="size-8 text-muted-foreground" /><h1 className="mt-4 text-xl font-semibold">{pickCopy({ en: "This profile is unavailable", mn: "Энэ профайл олдсонгүй", ko: "이 프로필을 찾을 수 없습니다" }, lang)}</h1><Link to="/search" search={{ q: "" }} className="mt-5"><Button>{pickCopy({ en: "Back to Search", mn: "Хайлт руу буцах", ko: "검색으로 돌아가기" }, lang)}</Button></Link></main>;
}

export function SocialPageError({ error, reset }: ErrorComponentProps) {
  const router = useRouter();
  const { lang } = useLang();
  return <main className="flex min-h-screen flex-col items-center justify-center bg-background px-6 text-center text-foreground"><p role="alert" className="text-sm text-muted-foreground">{error instanceof Error ? error.message : String(error)}</p><Button className="mt-5" onClick={() => { void router.invalidate(); reset(); }}>{pickCopy({ en: "Try again", mn: "Дахин оролдох", ko: "다시 시도" }, lang)}</Button></main>;
}
