import { UX } from "@/lib/ux-copy";
/**
 * Unified Vault Hub — Personas → Projects → Content / Core Brain / Analytics.
 *
 * Every signed-in creator can run several personas (Gamer, Finance, Personal…).
 * Each persona owns projects, each project holds VISUAL_CONTENT (public feed)
 * and TRAINING_ONLY material, all feeding one Core Brain whose growth and
 * monetization show up in the same dashboard.
 */
import { ArchitectLauncher } from "@/components/architect-launcher";
import { useMemo, useState, type ReactNode } from "react";
import { ShareTrigger } from "@/components/share-trigger";
import { Button } from "@/components/ui/button";
import { EntityImage } from "@/components/entity-image";
import { PhotoPicker } from "@/components/photo-picker";

import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";

import {
  ArrowLeft,
  BarChart3,
  Brain,
  Check,
  ChevronRight,
  Coins,
  Eye,
  EyeOff,
  FolderPlus,
  GraduationCap,
  Loader2,
  Pencil,
  Plus,
  RefreshCw,
  Smile,
  Star,
  Tag,
  Trash2,
  UserSquare2,
  Video,
  Captions,
  Network,
} from "lucide-react";
import { toast } from "sonner";

import { useAuth } from "@/hooks/use-auth";
import { pickCopy, type Lang } from "@/lib/i18n";
import { Localized } from "@/components/localized";
import {
  createPersona,
  listPersonas,

  switchPersona,
  updatePersona,
  type Persona,
} from "@/lib/personas";
import {
  assignProjectToPersona,
  createProject,
  deleteProject,
  listMyProjects,
  listProjectContent,
  listProjectsByPersona,
  listUnfiledProjects,
  mergeProjects,
  updateProject,
  updateProjectContent,
  type ContentKind,
  type Project,
  type ProjectContent,
} from "@/lib/projects";
import { rebuildProjectConcepts } from "@/lib/knowledge-graph.functions";
import { listMiningJobs, startMiningJobs } from "@/lib/mining-jobs.functions";
import { CATEGORY_LABELS } from "@/lib/creation-category";
import { DEFAULT_ASSESSMENT } from "@/lib/mining-jobs";
import { permanentlyDeleteVideo } from "@/lib/content-delete.functions";

import { youtubeId } from "@/lib/import-sources";
import { VaultCoreBrain } from "@/components/vault-core-brain";
import { TopicMapPanel } from "@/components/topic-map-panel";
import { RootTree } from "@/components/root-tree";
import { ProjectGraphOverview } from "@/components/project-graph-overview";
import { ProjectContentTable } from "@/components/project-content-table";
import { MindReviews } from "@/components/mind-reviews";
import { CloneStudio } from "@/components/clone-studio";
import { PersonaDeleteDialog } from "@/components/persona-delete-dialog";


const C = {
  personas: { en: "Your Personas", mn: "Таны Персонууд", ko: "내 페르소나" },
  personasDesc: {
    en: "Run several identities from one account — each keeps its own projects, brain and feed.",
    mn: "Нэг бүртгэлээс олон биет ажиллуулна — тус бүр өөрийн төсөл, тархи, фийдтэй.",
    ko: "하나의 계정으로 여러 정체성을 운영하세요 — 각각 자체 프로젝트, 브레인, 피드를 가집니다.",
  },
  newPersona: { en: "Persona name (e.g. Finance Persona)", mn: "Персоны нэр", ko: "페르소나 이름" },
  avatarUrl: { en: "Avatar image URL (optional)", mn: "Зургийн холбоос (заавал биш)", ko: "아바타 이미지 URL (선택)" },
  create: { en: "Create persona", mn: "Персон үүсгэх", ko: "페르소나 만들기" },
  active: { en: "Active", mn: "Идэвхтэй", ko: "활성" },
  activate: { en: "Set active", mn: "Идэвхжүүлэх", ko: "활성화" },
  open: { en: "Open projects", mn: "Төслүүд нээх", ko: "프로젝트 열기" },
  projects: { en: "Projects", mn: "Төслүүд", ko: "프로젝트" },
  back: { en: "Back", mn: "Буцах", ko: "뒤로" },
  newProject: { en: "New project name", mn: "Шинэ төслийн нэр", ko: "새 프로젝트 이름" },
  createProject: { en: "Create project", mn: "Төсөл үүсгэх", ko: "프로젝트 만들기" },
  noProjects: { en: "No projects for this persona yet.", mn: "Энэ персонд төсөл алга.", ko: "이 페르소나에는 아직 프로젝트가 없습니다." },
  unfiled: { en: "Not filed under any persona", mn: "Аль ч персонд хамаараагүй", ko: "페르소나에 등록되지 않음" },
  unfiledDesc: {
    en: "These projects were mined before a persona was chosen. Move them here and they stay on this profile until you delete them.",
    mn: "Эдгээр төслийг персон сонгохоос өмнө олборлосон. Энд шилжүүлбэл устгах хүртэл энэ профайлд үлдэнэ.",
    ko: "페르소나를 선택하기 전에 마이닝된 프로젝트입니다. 여기로 옮기면 삭제할 때까지 이 프로필에 남습니다.",
  },
  moveHere: { en: "Move to this persona", mn: "Энэ персон руу шилжүүлэх", ko: "이 페르소나로 이동" },
  moved: { en: "Filed under this persona", mn: "Энэ персонд бүртгэлээ", ko: "이 페르소나에 등록됨" },
  published: { en: "Public", mn: "Нийтийн", ko: "공개" },
  hidden: { en: "Hidden", mn: "Нуусан", ko: "숨김" },
  visual: { en: "Visual content", mn: "Үзэх контент", ko: "비주얼 콘텐츠" },
  training: { en: "Training only", mn: "Зөвхөн сургалт", ko: "학습 전용" },
  coreBrain: { en: "Core Brain", mn: "Гол Тархи", ko: "코어 브레인" },
  analytics: { en: "Analytics & Reviews", mn: "Аналитик ба Сэтгэгдэл", ko: "분석 및 리뷰" },
  mapTab: { en: "Knowledge map", mn: "Мэдлэгийн зураглал", ko: "지식 지도" },
  noContent: { en: "No videos in this list yet.", mn: "Энэ жагсаалтад видео алга.", ko: "이 목록에 영상이 없습니다." },
  mined: { en: "Mined", mn: "Олборлосон", ko: "마이닝됨" },
  chunksLabel: { en: "5-min chunks", mn: "5 мин хэсэг", ko: "5분 청크" },
  topics: { en: "Topics", mn: "Сэдэв", ko: "주제" },
  emotions: { en: "Emotion points", mn: "Сэтгэл хөдлөл", ko: "감정 포인트" },
  del: { en: "Delete video", mn: "Видео устгах", ko: "영상 삭제" },
  remine: { en: "Re-mine", mn: "Дахин олборлох", ko: "재마이닝" },
  remineQueued: {
    en: "Re-mining queued — progress updates live on this card.",
    mn: "Дахин олборлолт дараалалд орлоо — явц энэ картан дээр шинэчлэгдэнэ.",
    ko: "재마이닝이 대기열에 추가되었습니다 — 진행률이 이 카드에 표시됩니다.",
  },
  deleteVideoConfirm: {
    en: "Delete this video and erase its chunks from the Core Brain?",
    mn: "Энэ видеог устгаж, түүний хэсгүүдийг Гол Тархинаас арилгах уу?",
    ko: "이 영상을 삭제하고 코어 브레인에서 해당 청크를 지울까요?",
  },
  removedAndScrubbed: {
    en: "Video deleted and Core Brain scrubbed",
    mn: "Видео устаж, Гол Тархи цэвэрлэгдлээ",
    ko: "영상이 삭제되고 코어 브레인이 정리되었습니다",
  },
  makePublic: { en: "Move to feed", mn: "Фийд рүү зөөх", ko: "피드로 이동" },
  makeTraining: { en: "Hide from feed", mn: "Фийдээс нуух", ko: "피드에서 숨기기" },

  editMeta: { en: "Edit metadata", mn: "Мэдээлэл засах", ko: "메타데이터 편집" },
  save: { en: "Save", mn: "Хадгалах", ko: "저장" },
  cancel: { en: "Cancel", mn: "Болих", ko: "취소" },
  titleField: { en: "Title", mn: "Гарчиг", ko: "제목" },
  descField: { en: "Description", mn: "Тайлбар", ko: "설명" },
  tagsField: { en: "Tags (comma separated)", mn: "Шошго (таслалаар)", ko: "태그 (쉼표 구분)" },
  moveTo: { en: "Move to", mn: "Зөөх", ko: "이동" },
  views: { en: "Views", mn: "Үзэлт", ko: "조회수" },
  subtitles: { en: "Subtitles", mn: "Хадмал", ko: "자막" },
  showTranscript: { en: "Show transcript", mn: "Хадмал харах", ko: "대본 보기" },
  hideTranscript: { en: "Hide transcript", mn: "Хадмал нуух", ko: "대본 숨기기" },
  earnings: { en: "Earnings", mn: "Орлого", ko: "수익" },
  tokens: { en: "Token usage", mn: "Токен зарцуулалт", ko: "토큰 사용량" },
  rating: { en: "Avg. rating", mn: "Дундаж үнэлгээ", ko: "평균 평점" },
  removed: { en: "Removed", mn: "Устгагдлаа", ko: "삭제되었습니다" },
  saved: { en: "Saved", mn: "Хадгалагдлаа", ko: "저장되었습니다" },
  createdMsg: { en: "Project created", mn: "Төсөл үүслээ", ko: "프로젝트가 생성되었습니다" },
  deleteProjectConfirm: {
    en: "Delete this project and all of its content?",
    mn: "Энэ төслийг бүх контенттой нь устгах уу?",
    ko: "이 프로젝트와 모든 콘텐츠를 삭제할까요?",
  },
  editPersona: { en: "Edit persona", mn: "Персон засах", ko: "페르소나 편집" },
  personaName: { en: "Name", mn: "Нэр", ko: "이름" },
  personaHandle: { en: "Handle", mn: "Хэрэглэгчийн нэр", ko: "핸들" },
  personaBio: { en: "Short bio", mn: "Товч танилцуулга", ko: "짧은 소개" },
  mergeInto: { en: "Merge into…", mn: "Нэгтгэх…", ko: "병합…" },
  mergeConfirm: {
    en: "Move everything from \"{a}\" into \"{b}\"? \"{a}\" will be removed.",
    mn: "\"{a}\" дэх бүхнийг \"{b}\" руу зөөх үү? \"{a}\" устана.",
    ko: "\"{a}\"의 모든 항목을 \"{b}\"로 옮길까요? \"{a}\"은 삭제됩니다.",
  },
  merged: { en: "Projects merged", mn: "Төслүүд нэгдлээ", ko: "프로젝트가 병합되었습니다" },
  editProject: { en: "Edit project", mn: "Төсөл засах", ko: "프로젝트 편집" },
  coverField: { en: "Cover image URL", mn: "Нүүр зургийн холбоос", ko: "커버 이미지 URL" },
  aiLevelField: { en: "How much AI in chat", mn: "Чат дахь AI хэр их", ko: "채팅에서 AI 사용량" },
  aiLevelHint: {
    en: "0 means answers come only from your videos. 100 lets the AI fill what is missing.",
    mn: "0 бол зөвхөн таны видеонуудаас хариулна. 100 бол дутууг AI нөхнө.",
    ko: "0이면 영상 내용만 답합니다. 100이면 AI가 부족한 부분을 채웁니다.",
  },
  aiLevelStart: { en: "Starts at", mn: "Эхлэх", ko: "시작값" },
  aiLevelCap: { en: "Never above", mn: "Дээд хязгаар", ko: "최대" },
  signIn: { en: "Sign in to open your vaults.", mn: "Сангаа нээхийн тулд нэвтэрнэ үү.", ko: "볼트를 열려면 로그인하세요." },
} as const;

type Tab = "VISUAL_CONTENT" | "TRAINING_ONLY" | "map" | "brain" | "analytics";

export type VaultPersonaSelection = { id: string | null; name: string; projectId?: string | null } | null;

export function VaultHub({
  lang = "en",
  selected: controlled,
  onSelect,
  startCreating = false,
}: {
  lang?: Lang;
  selected?: VaultPersonaSelection;
  onSelect?: (sel: VaultPersonaSelection) => void;
  startCreating?: boolean;
}) {
  const t = (k: keyof typeof C) => pickCopy(C[k], lang);
  const { user, userId, isAuthenticated } = useAuth();
  const queryClient = useQueryClient();
  const [internal, setInternal] = useState<VaultPersonaSelection>(null);
  const selected = controlled !== undefined ? controlled : internal;
  const setSelected = (sel: VaultPersonaSelection) => {
    setInternal(sel);
    onSelect?.(sel);
  };
  const [draft, setDraft] = useState("");
  const [deleting, setDeleting] = useState<{ id: string; name: string } | null>(null);
  const [showCreate, setShowCreate] = useState(startCreating);
  const [avatar, setAvatar] = useState("");
  const [busy, setBusy] = useState(false);

  // One shared cache entry: every tab reads the same persona list.
  const { data: personas = [] } = useQuery<Persona[]>({
    queryKey: ["personas", userId],
    queryFn: () => listPersonas(userId as string),
    enabled: !!userId,
  });

  // Every project of mine, so each persona card lists its projects by name.
  const { data: allProjects = [] } = useQuery<Project[]>({
    queryKey: ["projects", userId, "all"],
    queryFn: () => listMyProjects(userId as string),
    enabled: !!userId,
  });
  const projectsOf = (pid: string | null) => allProjects.filter((x) => (x.persona_id ?? null) === pid);

  const loadPersonas = async () => {
    await queryClient.invalidateQueries({ queryKey: ["personas", userId] });
    await queryClient.invalidateQueries({ queryKey: ["home-feed"] });
  };


  if (!isAuthenticated || !user) {
    return <p className="rounded-xl border border-border bg-card p-5 text-sm text-muted-foreground">{t("signIn")}</p>;
  }

  if (selected) {
    return (
      <PersonaWorkspace
        lang={lang}
        userId={user.id}
        personaId={selected.id}
        personaName={selected.name}
        initialProjectId={selected.projectId ?? null}
        onBack={() => setSelected(null)}
      />
    );
  }

  const add = async () => {
    setBusy(true);
    const { persona, error } = await createPersona(user.id, {
      name: draft,
      avatarUrl: avatar || null,
    });
    setBusy(false);
    if (error) {
      toast.error(error);
      return;
    }
    setDraft("");
    setAvatar("");
    if (persona) await switchPersona(user.id, persona.id);
    await loadPersonas();
    toast.success(t("saved"));
  };

  return (
    <section className="space-y-3">
      <header>
        <h2 className="text-lg font-semibold text-foreground">{t("personas")}</h2>
        <p className="mt-1 text-xs text-muted-foreground">{t("personasDesc")}</p>
      </header>



      {deleting ? (
        <PersonaDeleteDialog
          lang={lang}
          personaId={deleting.id}
          name={deleting.name}
          open
          onOpenChange={(v) => { if (!v) setDeleting(null); }}
          onDone={async () => {
            await loadPersonas();
            await queryClient.invalidateQueries({ queryKey: ["project-overviews"] });
            await queryClient.invalidateQueries({ queryKey: ["home-feed"] });
          }}
        />
      ) : null}
      <div className="grid gap-3 sm:grid-cols-2">
        {personas.map((p) => (
          <div key={p.id} className="min-w-0">
          <PersonaCard
            lang={lang}
            personaId={p.id}
            name={p.name}
            handle={p.handle}
            bio={p.bio}
            avatarUrl={p.avatar_url}
            isActive={p.is_active}
            projects={projectsOf(p.id)}
            onOpenProject={(id) => setSelected({ id: p.id, name: p.name, projectId: id })}
            onOpen={() => setSelected({ id: p.id, name: p.name })}
            onActivate={async () => { await switchPersona(user.id, p.id); await loadPersonas(); }}
            onSave={async (patch) => {
              const error = await updatePersona(p.id, patch);
              if (error) {
                toast.error(error);
                return;
              }
              await loadPersonas();
              // The persona's name rides on its published videos too.
              await queryClient.invalidateQueries({ queryKey: ["home-feed"] });
              await queryClient.invalidateQueries({ queryKey: ["project-overviews"] });
              toast.success(t("saved"));
            }}
            onDelete={() => setDeleting({ id: p.id, name: p.name })}
            shareAction={<ShareTrigger content={{ kind: "mind", id: p.id, mindId: `persona:${p.id}`, title: p.name, creator: p.name, handle: p.handle, image: p.avatar_url, url: `https://ever-mind.dev/search?q=${encodeURIComponent(p.name)}` }} />}
          />
          </div>
        ))}
      </div>

      {!showCreate ? (
        <button type="button" onClick={() => setShowCreate(true)} className="inline-flex items-center gap-1.5 rounded-lg border border-dashed border-border px-3 py-1.5 text-xs font-medium text-muted-foreground hover:text-foreground">
          <Plus className="h-3.5 w-3.5" />{t("create")}
        </button>
      ) : (
      <div className="flex flex-col sm:flex-row gap-2 rounded-xl border border-border bg-card p-2">
        <input autoFocus
          value={draft}
          onChange={(e) => setDraft(e.target.value)}
          placeholder={t("newPersona")}
          className="min-h-10 min-w-0 sm:flex-1 rounded-lg border border-border bg-background px-3 py-1.5 text-base text-foreground outline-none focus:border-primary"
        />
        <input
          value={avatar}
          onChange={(e) => setAvatar(e.target.value)}
          placeholder={t("avatarUrl")}
          className="min-h-10 min-w-0 sm:flex-1 rounded-lg border border-border bg-background px-3 py-1.5 text-base text-foreground outline-none focus:border-primary"
        />
        <button
          type="button"
          disabled={!draft.trim() || busy}
          onClick={() => void add()}
          className="inline-flex min-h-10 justify-center items-center gap-2 rounded-lg bg-primary px-3 py-2 text-xs font-semibold text-primary-foreground disabled:opacity-50"
        >
          {busy ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Plus className="h-3.5 w-3.5" />}
          {t("create")}
        </button>
      </div>
      )}
    </section>
  );
}

function PersonaCard({
  lang,
  name,
  handle,
  bio,
  avatarUrl,
  personaId,
  isActive,
  onOpen,
  onActivate,
  onSave,
  onDelete,
  shareAction,
  projects = [],
  onOpenProject,
}: {
  projects?: Project[];
  onOpenProject?: (id: string) => void;
  lang: Lang;
  name: string;
  handle: string;
  bio?: string;
  avatarUrl?: string | null;
  personaId?: string;
  isActive: boolean;
  onOpen: () => void;
  onActivate: () => void | Promise<void>;
  onSave?: (patch: { name: string; handle: string; bio: string }) => void | Promise<void>;
  onDelete?: () => void | Promise<void>;
  shareAction?: ReactNode;
}) {
  const t = (k: keyof typeof C) => pickCopy(C[k], lang);
  const [editing, setEditing] = useState(false);
  const [editName, setEditName] = useState(name);
  const [editHandle, setEditHandle] = useState(handle);
  const [editBio, setEditBio] = useState(bio ?? "");

  if (editing) {
    return (
      <article className="space-y-2 rounded-xl border border-primary/40 bg-card p-4">
        <input
          value={editName}
          onChange={(e) => setEditName(e.target.value)}
          placeholder={t("personaName")}
          className="min-w-0 flex-1 rounded-lg border border-border bg-background px-3 py-1.5 text-sm text-foreground outline-none focus:border-primary"
        />
        <input
          value={editHandle}
          onChange={(e) => setEditHandle(e.target.value)}
          placeholder={t("personaHandle")}
          className="min-w-0 flex-1 rounded-lg border border-border bg-background px-3 py-1.5 text-sm text-foreground outline-none focus:border-primary"
        />
        <input
          value={editBio}
          onChange={(e) => setEditBio(e.target.value)}
          placeholder={t("personaBio")}
          className="min-w-0 flex-1 rounded-lg border border-border bg-background px-3 py-1.5 text-sm text-foreground outline-none focus:border-primary"
        />
        <div className="flex justify-end gap-2">
          <button
            type="button"
            onClick={() => setEditing(false)}
            className="rounded-lg border border-border px-3 py-1.5 text-xs text-muted-foreground"
          >
            {t("cancel")}
          </button>
          <button
            type="button"
            disabled={!editName.trim()}
            onClick={async () => {
              await onSave?.({ name: editName, handle: editHandle, bio: editBio });
              setEditing(false);
            }}
            className="rounded-lg bg-primary px-3 py-1.5 text-xs font-semibold text-primary-foreground disabled:opacity-50"
          >
            {t("save")}
          </button>
        </div>
      </article>
    );
  }

  return (
    <article className="rounded-xl border border-border bg-card p-4">
      <button type="button" onClick={onOpen} className="flex w-full items-center gap-3 text-left">
        <EntityImage kind="persona" entityId={personaId} src={avatarUrl} name={name} className="h-10 w-10 rounded-full" />
        <span className="min-w-0 flex-1">
          <span className="block truncate text-sm font-semibold text-foreground">{name}</span>
          <span className="flex items-center gap-1.5 truncate text-xs text-muted-foreground">{handle}{isActive ? <span className="inline-flex items-center gap-0.5 text-[10px] font-semibold text-primary"><Check className="h-3 w-3" />{t("active")}</span> : null}</span>
        </span>
        <ChevronRight className="h-4 w-4 text-muted-foreground" />
      </button>
      {bio?.trim() ? (
        <p className="mt-2 line-clamp-2 text-xs text-muted-foreground">{bio}</p>
      ) : null}
      {projects.length ? (
        <ul className="mt-3 space-y-1.5">
          {projects.map((pr) => (
            <li key={pr.id}>
              <button type="button" onClick={() => onOpenProject?.(pr.id)} className="flex w-full items-center gap-2 rounded-lg border border-border bg-background px-2.5 py-1.5 text-left text-xs text-foreground hover:border-primary">
                <span className="font-semibold text-primary">#</span>
                <span className="min-w-0 flex-1 truncate">{pr.title}</span>
                <ChevronRight className="h-3.5 w-3.5 text-muted-foreground" />
              </button>
            </li>
          ))}
        </ul>
      ) : null}
      <div className="mt-3 flex flex-wrap items-center gap-2">
        {onSave ? (
          <Button
            type="button"
            variant="ghost"
            size="icon-sm"
            aria-label={t("editPersona")}
            title={t("editPersona")}
            onClick={() => {
              setEditName(name);
              setEditHandle(handle);
              setEditBio(bio ?? "");
              setEditing(true);
            }}
            className="text-muted-foreground hover:text-foreground"
          >
            <Pencil className="h-4 w-4" />
          </Button>
        ) : null}
        {shareAction}
        {onDelete ? (
          <Button
            type="button"
            variant="ghost"
            size="icon-sm"
            aria-label={`Delete ${name}`}
            title={pickCopy({ en: `Delete ${name}`, mn: `${name} устгах`, ko: `${name} 삭제` }, lang)}
            onClick={() => void onDelete()}
            className="ml-auto text-muted-foreground hover:text-destructive"
          >
            <Trash2 className="h-4 w-4" />
          </Button>
        ) : null}
      </div>
    </article>
  );
}

function PersonaWorkspace({
  lang,
  userId,
  personaId,
  personaName,
  onBack,
  initialProjectId = null,
}: {
  initialProjectId?: string | null;
  lang: Lang;
  userId: string;
  personaId: string | null;
  personaName: string;
  onBack: () => void;
}) {
  const t = (k: keyof typeof C) => pickCopy(C[k], lang);
  const queryClient = useQueryClient();
  const [name, setName] = useState("");
  const [busy, setBusy] = useState(false);
  const [openId, setOpenId] = useState<string | null>(initialProjectId);

  const { data: projects = [] } = useQuery<Project[]>({
    queryKey: ["projects", userId, personaId],
    queryFn: () => listProjectsByPersona(userId, personaId),
  });

  // Projects with no persona — shown so no mined video ever stays invisible.
  const { data: unfiled = [] } = useQuery<Project[]>({
    queryKey: ["unfiled-projects", userId],
    queryFn: () => listUnfiledProjects(userId),
    enabled: Boolean(personaId),
  });



  const load = async () => {
    await queryClient.invalidateQueries({ queryKey: ["projects", userId, personaId] });
    await queryClient.invalidateQueries({ queryKey: ["graph-content"] });
    await queryClient.invalidateQueries({ queryKey: ["graph-vaults", personaId] });
    await queryClient.invalidateQueries({ queryKey: ["home-feed"] });
  };


  const open = projects.find((p) => p.id === openId) ?? null;

  const create = async () => {
    setBusy(true);
    const { error } = await createProject(userId, {
      title: name,
      personaId,
      creatorName: personaName,
    });
    setBusy(false);
    if (error) {
      toast.error(error);
      return;
    }
    setName("");
    toast.success(t("createdMsg"));
    void load();
  };

  return (
    <section className="space-y-4">
      <ArchitectLauncher lang={lang} projectId={open?.id ?? null} />
      <div className="flex items-center gap-2">
        <button type="button" onClick={open ? () => setOpenId(null) : onBack} className="inline-flex items-center gap-1.5 rounded-lg border border-border px-2.5 py-1.5 text-xs text-muted-foreground">
          <ArrowLeft className="h-3.5 w-3.5" /> {t("back")}
        </button>
        <p className="min-w-0 truncate text-sm font-semibold text-foreground">
          {personaName}
          {open ? <span className="text-muted-foreground"> / {open.title}</span> : null}
        </p>
      </div>

      {open ? (
        <ProjectWorkspace lang={lang} project={open} onChanged={() => void load()} />
      ) : (
        <>
          {/* One card per project — the map itself lives inside a project. */}
          <ProjectGraphOverview lang={lang} userId={userId} personaId={personaId} onOpen={(id) => setOpenId(id)} />

          {/* Videos mined before a persona was picked landed in one-off projects
              with no persona. They are never hidden: they show here until the
              creator files them. */}
          {personaId && unfiled.length > 0 ? (
            <div className="space-y-2 rounded-xl border border-amber-500/40 bg-amber-500/5 p-4">
              <p className="text-sm font-semibold text-foreground">{t("unfiled")}</p>
              <p className="text-xs text-muted-foreground">{t("unfiledDesc")}</p>
              <ul className="space-y-2">
                {unfiled.map((p) => (
                  <li key={p.id} className="flex flex-wrap items-center gap-2 rounded-lg border border-border bg-card p-3">
                    <button type="button" onClick={() => setOpenId(p.id)} className="min-w-0 flex-1 truncate text-left text-xs font-medium text-foreground">
                      <Localized text={p.title} />
                    </button>
                    <button
                      type="button"
                      onClick={async () => {
                        const error = await assignProjectToPersona(p.id, personaId, { creatorName: personaName });
                        if (error) {
                          toast.error(error);
                          return;
                        }
                        toast.success(t("moved"));
                        await queryClient.invalidateQueries({ queryKey: ["unfiled-projects", userId] });
                        await queryClient.invalidateQueries({ queryKey: ["project-overviews"] });
                        await queryClient.invalidateQueries({ queryKey: ["cloud-vaults"] });
                        void load();
                      }}
                      className="rounded-lg bg-primary px-2.5 py-1 text-[11px] font-semibold text-primary-foreground"
                    >
                      {t("moveHere")}
                    </button>
                  </li>
                ))}
              </ul>
            </div>
          ) : null}

          <div className="flex flex-wrap items-center gap-2 rounded-xl border border-border bg-card p-4">
            <FolderPlus className="h-4 w-4 text-primary" />
            <input
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder={t("newProject")}
              className="min-w-0 flex-1 rounded-lg border border-border bg-background px-3 py-2 text-sm text-foreground outline-none focus:border-primary"
            />
            <button
              type="button"
              onClick={() => void create()}
              disabled={busy || !name.trim()}
              className="inline-flex items-center gap-2 rounded-lg bg-primary px-3 py-2 text-xs font-semibold text-primary-foreground disabled:opacity-50"
            >
              {busy ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Plus className="h-3.5 w-3.5" />}
              {t("createProject")}
            </button>
          </div>

          {projects.length === 0 ? (
            <p className="rounded-xl border border-border bg-card p-5 text-sm text-muted-foreground">{t("noProjects")}</p>
          ) : (
            <ul className="space-y-2">
              {projects.map((p) => (
                <ProjectListItem
                  key={p.id}
                  lang={lang}
                  project={p}
                  siblings={projects.filter((s) => s.id !== p.id)}
                  onOpen={() => setOpenId(p.id)}
                  onChanged={() => void load()}
                />
              ))}
            </ul>
          )}

        </>
      )}

    </section>
  );
}

/**
 * One project row: open, publish toggle, rename/cover edit, merge into a
 * sibling project of the same persona, and delete.
 */
function ProjectListItem({
  lang,
  project: p,
  siblings,
  onOpen,
  onChanged,
}: {
  lang: Lang;
  project: Project;
  siblings: Project[];
  onOpen: () => void;
  onChanged: () => void;
}) {
  const t = (k: keyof typeof C) => pickCopy(C[k], lang);
  const rebuildConcepts = useServerFn(rebuildProjectConcepts);
  const [editing, setEditing] = useState(false);
  const [editTitle, setEditTitle] = useState(p.title);
  const [editDesc, setEditDesc] = useState(p.description ?? "");
  const [editCover, setEditCover] = useState(p.cover_url ?? "");
  const [editLevel, setEditLevel] = useState(p.ai_level_default ?? 100);
  const [editLevelMax, setEditLevelMax] = useState(p.ai_level_max ?? 100);

  const merge = async (targetId: string) => {
    const target = siblings.find((s) => s.id === targetId);
    if (!target) return;
    const msg = t("mergeConfirm").replaceAll("{a}", p.title).replaceAll("{b}", target.title);
    if (!window.confirm(msg)) return;
    const error = await mergeProjects(p.id, targetId);
    if (error) {
      toast.error(error);
      return;
    }
    try {
      await rebuildConcepts({ data: { projectId: targetId } });
    } catch {
      /* the map can still be rebuilt by hand */
    }
    toast.success(t("merged"));
    onChanged();
  };

  if (editing) {
    return (
      <li className="space-y-2 rounded-xl border border-primary/40 bg-card p-4">
        <input
          value={editTitle}
          onChange={(e) => setEditTitle(e.target.value)}
          placeholder={t("titleField")}
          className="min-w-0 flex-1 rounded-lg border border-border bg-background px-3 py-1.5 text-sm text-foreground outline-none focus:border-primary"
        />
        <input
          value={editDesc}
          onChange={(e) => setEditDesc(e.target.value)}
          placeholder={t("descField")}
          className="min-w-0 flex-1 rounded-lg border border-border bg-background px-3 py-1.5 text-sm text-foreground outline-none focus:border-primary"
        />
        <input
          value={editCover}
          onChange={(e) => setEditCover(e.target.value)}
          placeholder={t("coverField")}
          className="min-w-0 flex-1 rounded-lg border border-border bg-background px-3 py-1.5 text-sm text-foreground outline-none focus:border-primary"
        />
        <PhotoPicker target={{ kind: "project", id: p.id }} name={p.title} src={p.cover_url} lang={lang} onChanged={(url) => { setEditCover(url ?? ""); onChanged(); }} />
        <div className="rounded-lg border border-border bg-background p-3">
          <p className="text-xs font-medium text-foreground">{t("aiLevelField")}</p>
          <p className="mt-0.5 text-[11px] text-muted-foreground">{t("aiLevelHint")}</p>
          <div className="mt-2 flex items-center gap-3">
            <label className="flex-1 text-[11px] text-muted-foreground">
              {t("aiLevelStart")}
              <input
                type="number"
                min={0}
                max={100}
                step={10}
                value={editLevel}
                onChange={(e) => setEditLevel(Number(e.target.value))}
                className="mt-1 w-full rounded-lg border border-border bg-card px-2 py-1.5 text-sm text-foreground outline-none focus:border-primary"
              />
            </label>
            <label className="flex-1 text-[11px] text-muted-foreground">
              {t("aiLevelCap")}
              <input
                type="number"
                min={0}
                max={100}
                step={10}
                value={editLevelMax}
                onChange={(e) => setEditLevelMax(Number(e.target.value))}
                className="mt-1 w-full rounded-lg border border-border bg-card px-2 py-1.5 text-sm text-foreground outline-none focus:border-primary"
              />
            </label>
          </div>
        </div>
        <div className="flex justify-end gap-2">
          <button
            type="button"
            onClick={() => setEditing(false)}
            className="rounded-lg border border-border px-3 py-1.5 text-xs text-muted-foreground"
          >
            {t("cancel")}
          </button>
          <button
            type="button"
            disabled={!editTitle.trim()}
            onClick={async () => {
              const clamp = (v: number) => Math.max(0, Math.min(100, Math.round(v) || 0));
              const cap = clamp(editLevelMax);
              const error = await updateProject(p.id, {
                title: editTitle,
                description: editDesc,
                cover_url: editCover || null,
                ai_level_max: cap,
                ai_level_default: Math.min(clamp(editLevel), cap),
              });
              if (error) toast.error(error);
              else toast.success(t("saved"));
              setEditing(false);
              onChanged();
            }}
            className="rounded-lg bg-primary px-3 py-1.5 text-xs font-semibold text-primary-foreground disabled:opacity-50"
          >
            {t("save")}
          </button>
        </div>
      </li>
    );
  }

  return (
    <li className="flex flex-wrap items-center gap-2 rounded-xl border border-border bg-card p-4">
      <PhotoPicker target={{ kind: "project", id: p.id }} name={p.title} src={p.cover_url} lang={lang} onChanged={onChanged} className="h-10 w-10" />
      <button type="button" onClick={onOpen} className="min-w-0 flex-1 text-left">
        <span className="block truncate text-sm font-semibold text-foreground">
          <Localized text={p.title} />
        </span>
        <span className="block text-xs text-muted-foreground">
          {t("views")}: {p.view_count} · {new Date(p.updated_at).toLocaleDateString()}
        </span>
      </button>
      <button
        type="button"
        onClick={async () => { await updateProject(p.id, { published: !p.published }); onChanged(); }}
        className="inline-flex items-center gap-1.5 rounded-full border border-border px-2.5 py-1 text-[10px] font-semibold text-muted-foreground"
      >
        {p.published ? <Eye className="h-3 w-3" /> : <EyeOff className="h-3 w-3" />}
        {p.published ? t("published") : t("hidden")}
      </button>
      <ShareTrigger content={{ kind: "project", id: p.id, title: p.title, creator: p.creator_name, image: p.cover_url, mindId: `project:${p.id}`, url: `https://ever-mind.dev/search?q=${encodeURIComponent(p.title)}` }} />
      {siblings.length > 0 ? (
        <select
          defaultValue=""
          onChange={(e) => {
            const target = e.target.value;
            e.target.value = "";
            if (target) void merge(target);
          }}
          className="rounded-lg border border-border bg-background px-2 py-1 text-[10px] text-foreground"
        >
          <option value="">{t("mergeInto")}</option>
          {siblings.map((s) => (
            <option key={s.id} value={s.id}>{s.title}</option>
          ))}
        </select>
      ) : null}
      <button
        type="button"
        aria-label={t("editProject")}
        onClick={() => {
          setEditTitle(p.title);
          setEditDesc(p.description ?? "");
          setEditCover(p.cover_url ?? "");
          setEditing(true);
        }}
        className="text-muted-foreground hover:text-foreground"
      >
        <Pencil className="h-4 w-4" />
      </button>
      <button
        type="button"
        aria-label="Delete project"
        onClick={async () => {
          if (!window.confirm(t("deleteProjectConfirm"))) return;
          await deleteProject(p.id);
          onChanged();
        }}
        className="text-muted-foreground hover:text-destructive"
      >
        <Trash2 className="h-4 w-4" />
      </button>
    </li>
  );
}

function ProjectWorkspace({ lang, project, onChanged }: { lang: Lang; project: Project; onChanged: () => void }) {
  const t = (k: keyof typeof C) => pickCopy(C[k], lang);
  const queryClient = useQueryClient();
  const [tab, setTab] = useState<Tab>("VISUAL_CONTENT");
  const { isAuthenticated, userId } = useAuth();

  // Nothing loads — and no edit or delete control appears — until we know who
  // is signed in.
  const { data: items = [], isLoading: loading } = useQuery<ProjectContent[]>({
    queryKey: ["project-content", userId, project.id],
    queryFn: () => listProjectContent(project.id),
    enabled: isAuthenticated && Boolean(userId),
  });

  // Any mutation refreshes content, the Core Brain and the public feed together.
  const load = async () => {
    await queryClient.invalidateQueries({ queryKey: ["project-content", userId, project.id] });
    await queryClient.invalidateQueries({ queryKey: ["mind-versions"] });
    await queryClient.invalidateQueries({ queryKey: ["mining-jobs"] });
    await queryClient.invalidateQueries({ queryKey: ["graph-content"] });
    await queryClient.invalidateQueries({ queryKey: ["graph-vaults"] });
    await queryClient.invalidateQueries({ queryKey: ["home-feed"] });
  };


  const fetchJobs = useServerFn(listMiningJobs);
  const { data: jobs = [] } = useQuery({
    queryKey: ["mining-jobs", userId],
    queryFn: async () => (await fetchJobs()) ?? [],
    enabled: isAuthenticated && Boolean(userId),
  });

  const mindIds = useMemo(() => [...new Set(items.map((i) => i.mind_id).filter(Boolean))], [items]);
  const list = items.filter((i) => i.kind === tab);

  const tabs: { key: Tab; label: string; icon: typeof Video }[] = [
    { key: "VISUAL_CONTENT", label: t("visual"), icon: Video },
    { key: "TRAINING_ONLY", label: t("training"), icon: GraduationCap },
    { key: "map", label: t("mapTab"), icon: Network },
    { key: "analytics", label: t("analytics"), icon: BarChart3 },
  ];

  return (
    <div className="min-w-0 space-y-4">
      <div className="flex flex-wrap gap-2">
        <ShareTrigger content={{ kind: "project", id: project.id, title: project.title, creator: project.creator_name, image: project.cover_url, mindId: `project:${project.id}`, url: `https://ever-mind.dev/search?q=${encodeURIComponent(project.title)}` }} />
        {tabs.map(({ key, label, icon: Icon }) => (
          <button
            key={key}
            type="button"
            onClick={() => setTab(key)}
            className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1.5 text-xs font-semibold transition-colors ${
              tab === key ? "border-primary bg-primary/10 text-primary" : "border-border text-muted-foreground"
            }`}
          >
            <Icon className="h-3.5 w-3.5" /> {label}
          </button>
        ))}
        <details className="space-y-3 text-sm"><summary className="cursor-pointer py-2 font-medium">{pickCopy(UX, lang).advanced}</summary><button className="p-2" onClick={() => setTab("brain")}><Brain className="inline size-4" /> {t("coreBrain")}</button></details>
      </div>

      {tab === "map" ? (
        <div className="space-y-4">
          {/* Map and table are two views of the same project — never mixed with another. */}
          <RootTree lang={lang} projectId={project.id} title={project.creator_name || project.title} />
          <ProjectContentTable lang={lang} userId={userId ?? ""} project={project} onChanged={() => { void load(); onChanged(); }} />
        </div>
      ) : tab === "brain" ? (
        <div className="space-y-4">
          {project.persona_id && (
            <CloneStudio
              userId={project.user_id}
              personaId={project.persona_id}
              personaName={project.creator_name || project.title}
            />
          )}

          <TopicMapPanel lang={lang} projectId={project.id} />

          <VaultCoreBrain lang={lang} mindIds={mindIds} />
        </div>

      ) : tab === "analytics" ? (
        <ProjectAnalytics lang={lang} project={project} items={items} />
      ) : loading ? (
        <div className="flex items-center gap-2 text-sm text-muted-foreground">
          <Loader2 className="h-4 w-4 animate-spin" /> …
        </div>
      ) : list.length === 0 ? (
        <p className="rounded-xl border border-border bg-card p-5 text-sm text-muted-foreground">{t("noContent")}</p>
      ) : (
        <ul className="space-y-3">
          {list.map((item) => (
            <VideoCard
              key={item.id}
              lang={lang}
              projectId={project.id}
              item={item}
              progress={progressFor(item, jobs)}
              onChanged={() => { void load(); onChanged(); }}
            />
          ))}
        </ul>
      )}
    </div>
  );
}

type Progress = { percent: number; done: number; total: number };

function progressFor(item: ProjectContent, jobs: { sourceUrl: string; nextIndex: number; totalChunks: number; status: string }[]): Progress {
  const job = jobs.find((j) => {
    const id = youtubeId(j.sourceUrl);
    return (id && id === item.youtube_id) || j.sourceUrl === item.source_url;
  });
  if (!job) {
    const mined = item.timeline.length > 0 || item.emotion_timeline.length > 0;
    return { percent: mined ? 100 : 0, done: 0, total: 0 };
  }
  const total = Math.max(1, job.totalChunks);
  const done = job.status === "done" ? total : Math.min(total, job.nextIndex);
  return { percent: Math.round((done / total) * 100), done, total };
}

function VideoCard({
  lang,
  projectId,
  item,
  progress,
  onChanged,
}: {
  lang: Lang;
  projectId: string;
  item: ProjectContent;
  progress: Progress;
  onChanged: () => void;
}) {
  const t = (k: keyof typeof C) => pickCopy(C[k], lang);
  const [editing, setEditing] = useState(false);
  const [title, setTitle] = useState(item.title);
  const [description, setDescription] = useState(item.description);
  const [tags, setTags] = useState(item.tags.join(", "));
  const [kind, setKind] = useState<ContentKind>(item.kind);
  const [working, setWorking] = useState(false);
  const [showTranscript, setShowTranscript] = useState(false);
  const startMining = useServerFn(startMiningJobs);
  const removeVideo = useServerFn(permanentlyDeleteVideo);

  const topics = new Set(item.timeline.map((m) => m.label)).size;

  const sourceUrl = item.source_url || `https://www.youtube.com/watch?v=${item.youtube_id}`;

  /** Instantly flips a clip between the public feed and the hidden AI archive. */
  const toggleVisibility = async () => {
    const next: ContentKind = item.kind === "VISUAL_CONTENT" ? "TRAINING_ONLY" : "VISUAL_CONTENT";
    setWorking(true);
    const error = await updateProjectContent(item.id, { kind: next });
    const publishError = !error && next === "VISUAL_CONTENT"
      ? await updateProject(projectId, { published: true })
      : null;
    setWorking(false);
    if (error || publishError) {
      toast.error(error || publishError || "Unable to update this video");
      return;
    }
    toast.success(next === "VISUAL_CONTENT" ? t("visual") : t("training"));
    onChanged();
  };

  /** Re-queues the same video through the real mining engine. */
  const remine = async () => {
    setWorking(true);
    try {
      await startMining({
        data: {
          url: sourceUrl,
          category: item.category,
          assessment: {
            ...DEFAULT_ASSESSMENT,
            sourceTitle: item.title,
            sourceDescription: item.description,
            outputLanguage: lang,
          },
        },
      });
      toast.success(t("remineQueued"));
      onChanged();
    } catch (e) {
      toast.error(e instanceof Error ? e.message : String(e));
    } finally {
      setWorking(false);
    }
  };

  /** Deletes the clip AND scrubs its chunks out of the Core Brain. */
  const remove = async () => {
    if (!window.confirm(t("deleteVideoConfirm"))) return;
    setWorking(true);
    try {
      await removeVideo({ data: { contentId: item.id, youtubeId: item.youtube_id, sourceUrl: item.source_url } });
    } catch (e) {
      toast.error(e instanceof Error ? e.message : String(e));
      setWorking(false);
      return;
    }
    setWorking(false);
    toast.success(t("removedAndScrubbed"));
    onChanged();
  };


  const save = async () => {
    const error = await updateProjectContent(item.id, {
      title,
      description,
      tags: tags.split(",").map((s) => s.trim()).filter(Boolean),
      kind,
    });
    if (error) {
      toast.error(error);
      return;
    }
    setEditing(false);
    toast.success(t("saved"));
    onChanged();
  };

  return (
    <li className="min-w-0 rounded-xl border border-border bg-card p-4">
      <div className="flex gap-3">
        <EntityImage kind="video" src={`https://i.ytimg.com/vi/${item.youtube_id}/hqdefault.jpg`} name={item.title} className="h-16 w-28 rounded-lg" />
        <div className="min-w-0 flex-1">
          <p className="truncate text-sm font-semibold text-foreground">
            <Localized text={item.title || item.youtube_id} />
          </p>
          <p className="mt-1 text-xs text-muted-foreground">
            {progress.percent}% {t("mined")}
            {progress.total > 0 ? ` · ${progress.done}/${progress.total} ${t("chunksLabel")}` : ""}
          </p>
          <div className="mt-2 h-1.5 w-full overflow-hidden rounded-full bg-muted">
            <div className="h-full rounded-full bg-primary" style={{ width: `${progress.percent}%` }} />
          </div>
        </div>
      </div>

      <div className="mt-3 flex flex-wrap gap-2 text-[11px] text-muted-foreground">
        <span className="inline-flex items-center gap-1 rounded-full border border-primary/40 bg-primary/10 px-2 py-0.5 font-semibold text-primary">
          {(CATEGORY_LABELS[item.category] ?? CATEGORY_LABELS.knowledge)[
            lang === "mn" || lang === "ko" ? lang : "en"
          ].title}
        </span>
        <span className="inline-flex items-center gap-1 rounded-full border border-border px-2 py-0.5">
          <Tag className="h-3 w-3" /> {t("topics")}: {topics}
        </span>
        <span className="inline-flex items-center gap-1 rounded-full border border-border px-2 py-0.5">
          <Smile className="h-3 w-3" /> {t("emotions")}: {item.emotion_timeline.length}
        </span>
        <span className="inline-flex items-center gap-1 rounded-full border border-border px-2 py-0.5">
          <Eye className="h-3 w-3" /> {t("views")}: {item.view_count}
        </span>
        <span className="inline-flex items-center gap-1 rounded-full border border-border px-2 py-0.5">
          <Captions className="h-3 w-3" /> {t("subtitles")}: {item.transcript.length}
        </span>
      </div>

      {!!item.transcript.length && (
        <div className="mt-3">
          <button type="button" onClick={() => setShowTranscript((value) => !value)} className="text-xs font-semibold text-primary">
            {showTranscript ? t("hideTranscript") : t("showTranscript")}
          </button>
          {showTranscript && (
            <ol className="mt-2 max-h-52 space-y-2 overflow-y-auto rounded-lg border border-border bg-muted/30 p-3">
              {item.transcript.map((cue, index) => (
                <li key={`${cue.timestamp}-${index}`} className="text-xs leading-relaxed text-foreground">
                  <span className="mr-2 font-mono text-primary">{cue.timestamp || "--:--"}</span>
                  {cue.speaker && <span className="mr-1 font-semibold">{cue.speaker}:</span>}
                  {cue.speech}
                </li>
              ))}
            </ol>
          )}
        </div>
      )}

      {editing ? (
        <div className="mt-3 space-y-2 rounded-lg border border-border bg-muted/40 p-3">
          <input
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            placeholder={t("titleField")}
            className="w-full rounded-lg border border-border bg-card px-3 py-2 text-xs text-foreground outline-none focus:border-primary"
          />
          <textarea
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            placeholder={t("descField")}
            rows={3}
            className="w-full rounded-lg border border-border bg-card px-3 py-2 text-xs text-foreground outline-none focus:border-primary"
          />
          <input
            value={tags}
            onChange={(e) => setTags(e.target.value)}
            placeholder={t("tagsField")}
            className="w-full rounded-lg border border-border bg-card px-3 py-2 text-xs text-foreground outline-none focus:border-primary"
          />
          <div className="flex flex-wrap items-center gap-2">
            <select
              value={kind}
              onChange={(e) => setKind(e.target.value as ContentKind)}
              aria-label={t("moveTo")}
              className="min-w-0 flex-1 rounded-lg border border-border bg-card px-3 py-2 text-xs text-foreground outline-none focus:border-primary"
            >
              <option value="VISUAL_CONTENT">{t("visual")}</option>
              <option value="TRAINING_ONLY">{t("training")}</option>
            </select>
            <button type="button" onClick={() => void save()} className="rounded-lg bg-primary px-3 py-2 text-xs font-semibold text-primary-foreground">
              {t("save")}
            </button>
            <button type="button" onClick={() => setEditing(false)} className="rounded-lg border border-border px-3 py-2 text-xs text-muted-foreground">
              {t("cancel")}
            </button>
          </div>
        </div>
      ) : (
        <div className="mt-3 flex flex-wrap gap-2">
          <button
            type="button"
            onClick={() => setEditing(true)}
            className="inline-flex items-center gap-1.5 rounded-lg border border-border px-2.5 py-1.5 text-xs text-foreground"
          >
            <Pencil className="h-3.5 w-3.5" /> {t("editMeta")}
          </button>
          <button
            type="button"
            disabled={working}
            onClick={() => void toggleVisibility()}
            className="inline-flex items-center gap-1.5 rounded-lg border border-border px-2.5 py-1.5 text-xs text-foreground disabled:opacity-50"
          >
            {item.kind === "VISUAL_CONTENT" ? <EyeOff className="h-3.5 w-3.5" /> : <Eye className="h-3.5 w-3.5" />}
            {item.kind === "VISUAL_CONTENT" ? t("makeTraining") : t("makePublic")}
          </button>
          <button
            type="button"
            disabled={working}
            onClick={() => void remine()}
            className="inline-flex items-center gap-1.5 rounded-lg border border-border px-2.5 py-1.5 text-xs text-foreground disabled:opacity-50"
          >
            {working ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <RefreshCw className="h-3.5 w-3.5" />}
            {t("remine")}
          </button>
          <button
            type="button"
            disabled={working}
            onClick={() => void remove()}
            className="inline-flex items-center gap-1.5 rounded-lg border border-border px-2.5 py-1.5 text-xs text-destructive disabled:opacity-50"
          >
            <Trash2 className="h-3.5 w-3.5" /> {t("del")}
          </button>

        </div>
      )}
    </li>
  );
}

function ProjectAnalytics({ lang, project, items }: { lang: Lang; project: Project; items: ProjectContent[] }) {
  const t = (k: keyof typeof C) => pickCopy(C[k], lang);
  const views = project.view_count + items.reduce((n, i) => n + i.view_count, 0);
  const signals = items.reduce((n, i) => n + i.timeline.length + i.emotion_timeline.length, 0);
  // Token usage is proportional to mined signals; earnings follow the project price.
  const tokens = signals * 120;
  const earnings = views * (project.price > 0 ? project.price * 0.01 : 0.002);

  const stats = [
    { icon: Eye, label: t("views"), value: views.toLocaleString() },
    { icon: Coins, label: t("earnings"), value: `${earnings.toFixed(2)} ${project.currency || "USD"}` },
    { icon: BarChart3, label: t("tokens"), value: tokens.toLocaleString() },
    { icon: Star, label: t("rating"), value: "—" },
  ];

  return (
    <div className="min-w-0 space-y-4">
      <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
        {stats.map(({ icon: Icon, label, value }) => (
          <div key={label} className="rounded-xl border border-border bg-card p-3">
            <Icon className="mb-1.5 h-4 w-4 text-primary" />
            <p className="text-lg font-semibold text-foreground">{value}</p>
            <p className="text-xs text-muted-foreground">{label}</p>
          </div>
        ))}
      </div>
      <MindReviews mindId={items.find((i) => i.mind_id)?.mind_id || project.id} lang={lang} />
    </div>
  );
}
