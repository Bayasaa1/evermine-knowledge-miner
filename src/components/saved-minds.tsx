/**
 * Saved Minds — the persona-scoped list of mined Core Brains.
 *
 * Strict isolation: a mind only appears under the persona (and project) it was
 * mined for, so switching personas never dumps another identity's material into
 * view. Every entry supports full CRUD: inspect the Core Brain JSON, rename or
 * re-assign it, and delete it together with its version history.
 */
import { useEffect, useMemo, useState, type SyntheticEvent } from "react";
import { activeMiningInterval } from "@/hooks/use-visible-interval";
import { ShareTrigger } from "@/components/share-trigger";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Link } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import type { SourcePayload } from "@/lib/source-vault.functions";

import { Rocket, CloudCheck, Columns3, Eye, FolderInput, Gavel, Loader2, Pencil, Send, Settings2, Trash2, Wrench } from "lucide-react";
import { toast } from "sonner";

import { MindExplorer } from "@/components/mind-explorer";
import { MindAuditor } from "@/components/mind-auditor";
import { ResultCompare } from "@/components/result-compare";
import { MindVersioningHub } from "@/components/mind-versioning-hub";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import type { MindPayload } from "@/lib/mind-json";
import { saveMindVersion } from "@/lib/mind-versions.functions";

import { listVaults, updateVault, type VaultRow } from "@/lib/cloud-vault.functions";
import { listMiningJobs, startMiningJobs } from "@/lib/mining-jobs.functions";
import { defaultAssessmentFor, jobProgress, type MiningJob } from "@/lib/mining-jobs";
import { ACTIVE_CATEGORIES, CATEGORY_LABELS } from "@/lib/creation-category";
import { getUserAiKeyStatus } from "@/lib/user-ai-keys.functions";
import { permanentlyDeleteVideo } from "@/lib/content-delete.functions";
import { listPersonas, type Persona } from "@/lib/personas";
import {
  createProject,
  deleteProject,
  isProjectEmpty,
  listContentByVideo,
  fileProjectInto,
  findContentByVideo,
  listProjectContent,
  listProjectsByPersona,
  listUnfiledProjects,
  moveProjectContent,
  type Project,
} from "@/lib/projects";
import { rebuildProjectConcepts } from "@/lib/knowledge-graph.functions";
import { FileThis, type FileTarget } from "@/components/file-this";
import { RobotSyncModal } from "@/components/robot-sync-modal";
import type { ChunkResult } from "@/lib/gemini";
import type { FeedItem } from "@/lib/feed";
import { useAuth } from "@/hooks/use-auth";
import { pickCopy, type Lang } from "@/lib/i18n";

function fallbackThumbnail(event: SyntheticEvent<HTMLImageElement>) {
  const image = event.currentTarget;
  if (image.src.includes("maxresdefault.jpg")) image.src = image.src.replace("maxresdefault.jpg", "hqdefault.jpg");
}

function checkThumbnail(event: SyntheticEvent<HTMLImageElement>) {
  // YouTube also serves its 120px grey placeholder with HTTP 200.
  if (event.currentTarget.naturalWidth <= 120) fallbackThumbnail(event);
}

export function SavedMinds({
  lang,
  forcedPersona,
}: {
  lang: Lang;
  /** When set, the list is locked to this persona and the filter chips hide. */
  forcedPersona?: { id: string | null; name: string } | null | undefined;
}) {
  const { isAuthenticated, user } = useAuth();
  const userId = user?.id ?? null;
  const queryClient = useQueryClient();
  const fetchVaults = useServerFn(listVaults);
  const saveVault = useServerFn(updateVault);
  const removeVideo = useServerFn(permanentlyDeleteVideo);
  const saveVersion = useServerFn(saveMindVersion);

  const locked = forcedPersona !== undefined;
  const [picked, setPicked] = useState<string | null>(null);
  const personaId = locked ? (forcedPersona?.id ?? null) : picked;
  const setPersonaId = setPicked;
  const [inspect, setInspect] = useState<VaultRow | null>(null);
  const [editing, setEditing] = useState<VaultRow | null>(null);
  /** Mined row currently open in the Auditor, with its saved video row. */
  const [auditing, setAuditing] = useState<{ row: VaultRow; sourceId: string | null } | null>(null);
  /** Mined row currently open in the side-by-side AI result comparison. */
  const [comparing, setComparing] = useState<VaultRow | null>(null);
  /** Mined row whose history & fixes panel is open. */
  const [fixing, setFixing] = useState<VaultRow | null>(null);

  /** Saved source rows ticked for batch mining. */
  const [selected, setSelected] = useState<string[]>([]);
  /** Which card (or "batch") has its small mining setup panel open. */
  const [setupId, setSetupId] = useState<string | null>(null);

  const t = {
    title: pickCopy({ en: "Saved Minds", mn: "Хадгалсан оюунууд", ko: "저장된 마인드" }, lang),
    all: pickCopy({ en: "All personas", mn: "Бүх дүр", ko: "모든 페르소나" }, lang),
    empty: pickCopy(
      {
        en: "Nothing saved for this persona yet — mine a video in Creator Studio.",
        mn: "Энэ дүрд хадгалсан зүйл алга — Creator Studio дээр видео олборлоно уу.",
        ko: "이 페르소나에 저장된 항목이 없습니다 — 크리에이터 스튜디오에서 영상을 마이닝하세요.",
      },
      lang,
    ),
    view: pickCopy({ en: "Core Brain", mn: "Гол тархи", ko: "코어 브레인" }, lang),
    auditor: pickCopy({ en: "Auditor", mn: "Аудитор", ko: "감사관" }, lang),
    compare: pickCopy({ en: "Compare", mn: "Харьцуулах", ko: "비교" }, lang),
    fix: pickCopy({ en: "Fix", mn: "Засах", ko: "고치기" }, lang),

    edit: pickCopy({ en: "Edit", mn: "Засах", ko: "편집" }, lang),
    del: pickCopy({ en: "Delete", mn: "Устгах", ko: "삭제" }, lang),
    confirm: pickCopy(
      {
        en: "Delete this Mind and its entire version history?",
        mn: "Энэ оюун болон бүх хувилбарын түүхийг устгах уу?",
        ko: "이 마인드와 모든 버전 기록을 삭제할까요?",
      },
      lang,
    ),
    saved: pickCopy({ en: "Saved", mn: "Хадгаллаа", ko: "저장됨" }, lang),
    deleted: pickCopy({ en: "Deleted", mn: "Устгалаа", ko: "삭제됨" }, lang),
    name: pickCopy({ en: "Name", mn: "Нэр", ko: "이름" }, lang),
    persona: pickCopy({ en: "Persona", mn: "Дүр", ko: "페르소나" }, lang),
    project: pickCopy({ en: "Project", mn: "Төсөл", ko: "프로젝트" }, lang),
    emptySection: pickCopy({ en: "Nothing here yet.", mn: "Одоохондоо хоосон.", ko: "아직 없습니다." }, lang),
    minedSection: pickCopy({ en: "Mined videos", mn: "Олборлосон видео", ko: "마이닝된 영상" }, lang),
    pendingSection: pickCopy(
      { en: "Saved, not mined yet", mn: "Хадгалсан, хараахан олборлоогүй", ko: "저장됨, 아직 마이닝 안 함" },
      lang,
    ),
    notFiled: pickCopy({ en: "Not filed", mn: "Бүртгэгдээгүй", ko: "미분류" }, lang),
    setupMine: pickCopy({ en: "Set up & mine", mn: "Тохируулж олборлох", ko: "설정 후 마이닝" }, lang),
    none: pickCopy({ en: "Unassigned", mn: "Хуваарилаагүй", ko: "미지정" }, lang),
    save: pickCopy({ en: "Save", mn: "Хадгалах", ko: "저장" }, lang),
    close: pickCopy({ en: "Close", mn: "Хаах", ko: "닫기" }, lang),
    mine: pickCopy({ en: "Mine", mn: "Олборлох", ko: "마이닝" }, lang),
    mined: pickCopy({ en: "Mined", mn: "Олборлосон", ko: "마이닝 완료" }, lang),
    pending: pickCopy({ en: "Ready to mine", mn: "Олборлоход бэлэн", ko: "마이닝 대기" }, lang),
    mining: pickCopy({ en: "Mining now", mn: "Одоо олборлож байна", ko: "마이닝 중" }, lang),
    queued: pickCopy({ en: "Queued", mn: "Дараалалд", ko: "대기열" }, lang),
    paused: pickCopy({ en: "Paused", mn: "Түр зогссон", ko: "일시중지" }, lang),
    saves: pickCopy({ en: "saves", mn: "хадгалалт", ko: "저장본" }, lang),
    selectAll: pickCopy({ en: "Select all", mn: "Бүгдийг сонгох", ko: "전체 선택" }, lang),
    clear: pickCopy({ en: "Clear", mn: "Цэвэрлэх", ko: "해제" }, lang),
    picked: pickCopy({ en: "picked", mn: "сонгосон", ko: "선택됨" }, lang),
    mineSelected: pickCopy({ en: "Mine selected", mn: "Сонгосныг олборлох", ko: "선택 항목 마이닝" }, lang),
    mineAll: pickCopy({ en: "Mine all", mn: "Бүгдийг олборлох", ko: "전체 마이닝" }, lang),
    batchHint: pickCopy(
      {
        en: "They mine one after another. In the next step you can give each video its own AI — for example Groq on three and Gemini on five.",
        mn: "Тэдгээр нь ээлжлэн олборлогдоно. Дараагийн алхамд видео бүрт өөр AI өгч болно — жишээ нь гурав нь Groq, тав нь Gemini.",
        ko: "하나씩 차례로 마이닝됩니다. 다음 단계에서 영상마다 다른 AI를 지정할 수 있습니다 — 예: 3개는 Groq, 5개는 Gemini.",
      },
      lang,
    ),
    needsFiling: pickCopy({ en: "Needs filing", mn: "Бүртгэх хэрэгтэй", ko: "분류 필요" }, lang),
    needsFilingDesc: pickCopy(
      {
        en: "These were mined before a persona was picked. Tell me where each one belongs — nothing here is hidden, it just has no home yet.",
        mn: "Эдгээр нь дүр сонгогдохоос өмнө олборлогдсон. Аль нь хаана хамаарахыг хэлээд өг — энд байгаа зүйл нуагдаагүй, зүгээр нэг гэргүй байна.",
        ko: "페르소나를 고르기 전에 마이닝된 항목입니다. 각각 어디에 속하는지 알려주세요 — 숨겨진 것이 아니라 아직 자리가 없을 뿐입니다.",
      },
      lang,
    ),
    fileSelected: pickCopy({ en: "File selected", mn: "Сонгосныг бүртгэх", ko: "선택 항목 분류" }, lang),
    sameVideo: pickCopy({ en: "Same video", mn: "Ижил бичлэг", ko: "같은 영상" }, lang),
    deleteEmpty: pickCopy({ en: "Delete", mn: "Устгах", ko: "삭제" }, lang),
    deleteEmptyAsk: pickCopy({ en: "Delete this empty folder? No videos are inside.", mn: "Энэ хоосон хавтсыг устгах уу? Дотор нь бичлэг байхгүй.", ko: "이 빈 폴더를 삭제할까요? 안에 영상이 없습니다." }, lang),
    deletedEmpty: pickCopy({ en: "Empty folder deleted", mn: "Хоосон хавтас устлаа", ko: "빈 폴더가 삭제되었습니다" }, lang),
    emptyTag: pickCopy({ en: "Empty", mn: "Хоосон", ko: "비어 있음" }, lang),
    videos: pickCopy({ en: "videos", mn: "бичлэг", ko: "개 영상" }, lang),
    fileThis: pickCopy({ en: "File this…", mn: "Бүртгэх…", ko: "파일하기…" }, lang),
    sendTo: pickCopy({ en: "Send to…", mn: "Илгээх…", ko: "보내기…" }, lang),
    filed: pickCopy({ en: "Filed", mn: "Бүртгэлээ", ko: "분류 완료" }, lang),
    undo: pickCopy({ en: "Undo", mn: "Буцаах", ko: "되돌리기" }, lang),
    installRun: pickCopy({ en: "1-Click Install & Run", mn: "1 товчоор суулгаж ажиллуулах", ko: "원클릭 설치 및 실행" }, lang),
    kind: {
      knowledge: pickCopy({ en: "Knowledge Mind", mn: "Мэдлэгийн оюун", ko: "지식 마인드" }, lang),
      movement: pickCopy({ en: "Movement Coach", mn: "Хөдөлгөөний багш", ko: "동작 코치" }, lang),
      robot: pickCopy({ en: "Robot Brain", mn: "Роботын тархи", ko: "로봇 브레인" }, lang),
      gaming: pickCopy({ en: "Gaming Mind", mn: "Тоглоомын оюун", ko: "게이밍 마인드" }, lang),
    },
  };

  /** Mind type comes from the category it was mined as (read-only). */
  const kindOf = (row: VaultRow): "knowledge" | "movement" | "robot" | "gaming" => {
    const c = String(((row.payload ?? {}) as Record<string, unknown>)["category"] ?? "");
    return c === "gaming" || c === "movement" || c === "robot" ? c : "knowledge";
  };
  /** Mind open in the Complete Edition launcher. */
  const [launch, setLaunch] = useState<{ item: FeedItem; chunks: ChunkResult[] } | null>(null);

  const { data: personas = [] } = useQuery<Persona[]>({
    queryKey: ["personas", userId],
    queryFn: () => (userId ? listPersonas(userId) : Promise.resolve([])),
    enabled: Boolean(userId),
  });

  const { data: projects = [] } = useQuery<Project[]>({
    queryKey: ["persona-projects", userId, personaId],
    queryFn: () => (userId ? listProjectsByPersona(userId, personaId) : Promise.resolve([])),
    enabled: Boolean(userId),
  });

  const { data: vaults = [], isLoading } = useQuery<VaultRow[]>({
    // Owner id first: saved Minds of one account can never render under another.
    queryKey: ["cloud-vaults", userId, locked ? `locked:${personaId ?? "master"}` : personaId],
    queryFn: () =>
      fetchVaults({
        data: locked || personaId ? { scoped: true, personaId } : {},
      }),
    enabled: isAuthenticated && Boolean(userId),
    refetchOnMount: "always",
  });

  /** Live mining jobs, so a video that is already being mined never invites another run. */
  const fetchJobs = useServerFn(listMiningJobs);
  const { data: jobs = [] } = useQuery<MiningJob[]>({
    queryKey: ["mining-jobs", userId, "saved-minds"],
    queryFn: () => fetchJobs({}),
    enabled: isAuthenticated && Boolean(userId),
    refetchInterval: (q) => activeMiningInterval(q.state.data ?? [], 8000),
    refetchIntervalInBackground: false,
    staleTime: 4000,
  });

  /** youtube id -> the newest job that is still in flight for that video. */
  const activeJobs = useMemo(() => {
    const live = new Set(["queued", "running", "paused", "paused_quota"]);
    const map = new Map<string, MiningJob>();
    for (const j of jobs) {
      if (!live.has(j.status)) continue;
      const id = j.sourceUrl.match(/(?:v=|youtu\.be\/|embed\/|shorts\/)([\w-]{11})/)?.[1];
      if (!id || map.has(id)) continue;
      map.set(id, j);
    }
    return map;
  }, [jobs]);

  /** Whole projects with no persona — shown in "Needs filing" until placed. */
  const { data: unfiledProjects = [] } = useQuery<Project[]>({
    queryKey: ["unfiled-projects", userId],
    queryFn: () => (userId ? listUnfiledProjects(userId) : Promise.resolve([])),
    enabled: isAuthenticated && Boolean(userId),
    refetchOnMount: "always",
  });

  const rebuild = useServerFn(rebuildProjectConcepts);

  const refresh = () => queryClient.invalidateQueries({ queryKey: ["cloud-vaults"] });

  const patch = useMutation({
    mutationFn: async (input: { id: string; title?: string; personaId?: string | null; projectId?: string | null }) => {
      const before = editing?.projectId ?? null;
      await saveVault({ data: input });
      // Keep the feed card in the same project as its saved mind.
      const row = editing;
      const yt = row ? groups.find((g) => g.rows.some((r) => r.id === row.id))?.youtubeId : null;
      if (yt && userId && input.projectId && input.projectId !== before) {
        const content = await findContentByVideo(userId, yt);
        if (content && content.project_id !== input.projectId) await moveProjectContent(content.id, input.projectId);
      }
    },
    onSuccess: async () => {
      toast.success(t.saved);
      setEditing(null);
      await refresh();
      await queryClient.invalidateQueries({ queryKey: ["unfiled-projects"] });
    },
    onError: (e: unknown) => toast.error(String(e)),
  });

  const drop = useMutation({
    mutationFn: (input: { vaultIds: string[]; youtubeId?: string }) => removeVideo({ data: input }),
    onSuccess: async () => {
      toast.success(t.deleted);
      await Promise.all([refresh(), queryClient.invalidateQueries({ queryKey: ["project-content"] })]);
      await queryClient.invalidateQueries({ queryKey: ["mind-versions"] });
      await queryClient.invalidateQueries({ queryKey: ["graph-content"] });
      await queryClient.invalidateQueries({ queryKey: ["graph-vaults"] });
      await queryClient.invalidateQueries({ queryKey: ["subtitle-health"] });
      await queryClient.invalidateQueries({ queryKey: ["mining-jobs"] });
      await queryClient.invalidateQueries({ queryKey: ["home-feed"] });
    },
    onError: (e: unknown) => toast.error(String(e)),
  });

  /**
   * One card per video. A video normally leaves several rows behind (the saved
   * source, plus one row per mining run), so they are folded into a single
   * entry keyed by the YouTube id — or the title when no id is available.
   */
  const groups = useMemo(() => {
    const youtubeId = (text: string | undefined | null): string | null => {
      if (!text) return null;
      const m =
        text.match(/(?:v=|youtu\.be\/|embed\/|shorts\/)([\w-]{11})/) ??
        text.match(/^([\w-]{11})$/);
      return m?.[1] ?? null;
    };
    const norm = (text: string) => text.trim().toLowerCase().replace(/\s+/g, " ");
    const idOf = (v: VaultRow): string | null => {
      const payload = (v.payload ?? {}) as Record<string, unknown>;
      const video = (payload['video'] ?? {}) as Record<string, unknown>;
      const source = (payload['source'] ?? {}) as Record<string, unknown>;
      return (
        youtubeId(typeof video['videoId'] === "string" ? video['videoId'] : null) ??
        youtubeId(typeof video['url'] === "string" ? video['url'] : null) ??
        youtubeId(typeof source['url'] === "string" ? source['url'] : null) ??
        youtubeId(typeof source['label'] === "string" ? source['label'] : null)
      );
    };
    const labelOf = (v: VaultRow): string => {
      const payload = (v.payload ?? {}) as Record<string, unknown>;
      const source = (payload['source'] ?? {}) as Record<string, unknown>;
      const video = (payload['video'] ?? {}) as Record<string, unknown>;
      return typeof video['title'] === "string" && video['title']
        ? video['title']
        : typeof source['label'] === "string" && source['label']
          ? source['label']
          : v.title;
    };

    // Rows that know their YouTube id teach the others: a mined row often only
    // carries the video title, so titles are mapped back onto the same video.
    const alias = new Map<string, string>();
    for (const v of vaults) {
      const id = idOf(v);
      if (!id) continue;
      alias.set(norm(v.title), id);
      alias.set(norm(labelOf(v)), id);
    }

    const keyOf = (v: VaultRow): string => {
      const id = idOf(v) ?? alias.get(norm(labelOf(v))) ?? alias.get(norm(v.title));
      if (id) return `yt:${id}`;
      return `t:${norm(labelOf(v))}`;
    };

    const map = new Map<string, VaultRow[]>();
    for (const v of vaults) {
      const k = keyOf(v);
      const list = map.get(k);
      if (list) list.push(v);
      else map.set(k, [v]);
    }

    return [...map.values()].map((rows) => {
      const source = rows.find((r) => r.kind === "source") ?? null;
      const mined = rows.find((r) => r.kind !== "source") ?? null;
      const primary = source ?? rows[0]!;
      const videoId = idOf(primary) ?? undefined;
      const src = source ? (source.payload as unknown as SourcePayload) : null;
      // A card always shows a picture when the video has a YouTube id — rows
      // that came straight from mining carry no saved thumbnail.
      const thumb = src?.video?.thumbnail || (videoId ? `https://i.ytimg.com/vi/${videoId}/mqdefault.jpg` : "");
      const isMined = Boolean(mined) || src?.status === "mined";
      const sourceUrl = src?.video?.url || (videoId ? `https://www.youtube.com/watch?v=${videoId}` : "");
      return {
        rows,
        source,
        mined,
        isMined,
        primary,
        title: source?.title ?? primary.title,
        youtubeId: videoId,
        thumb,
        sourceUrl,
        unfiled: primary.personaId === null,
      };
    });
  }, [vaults]);

  /** Saved source rows that still need mining — the only tickable ones. */
  const mineable = useMemo(
    () =>
      groups
        .filter((g) => g.source && !g.isMined && !(g.youtubeId && activeJobs.has(g.youtubeId)))
        .map((g) => g.source!.id),
    [groups, activeJobs],
  );

  const pendingGroups = useMemo(() => groups.filter((g) => !g.isMined), [groups]);
  const minedGroups = useMemo(() => groups.filter((g) => g.isMined), [groups]);

  /** Videos with no persona yet — the "Needs filing" list asks where they go. */
  const unfiledGroups = useMemo(() => groups.filter((g) => g.unfiled), [groups]);

  /** The video group or whole project currently being filed. */
  const [filing, setFiling] = useState<(typeof groups)[number] | null>(null);
  const [filingProject, setFilingProject] = useState<Project | null>(null);
  const [fileTicks, setFileTicks] = useState<string[]>([]);
  const [bulkOpen, setBulkOpen] = useState(false);

  /** A one-video project and its video are one thing — show the video row only. */
  const loneProjects = useMemo(() => {
    const held = new Set(unfiledGroups.flatMap((g) => g.rows.map((r) => r.projectId)).filter(Boolean));
    return unfiledProjects.filter((p) => !held.has(p.id));
  }, [unfiledProjects, unfiledGroups]);

  const { data: emptyIds = [] } = useQuery<string[]>({
    queryKey: ["unfiled-empty", userId, loneProjects.map((p) => p.id).join(",")],
    queryFn: async () => {
      const out: string[] = [];
      for (const p of loneProjects) if (await isProjectEmpty(p.id)) out.push(p.id);
      return out;
    },
    enabled: loneProjects.length > 0,
  });

  const refreshAll = async () => {
    await refresh();
    await queryClient.invalidateQueries({ queryKey: ["unfiled-projects", userId] });
    await queryClient.invalidateQueries({ queryKey: ["persona-projects"] });
    await queryClient.invalidateQueries({ queryKey: ["project-overviews"] });
    await queryClient.invalidateQueries({ queryKey: ["graph-content"] });
    await queryClient.invalidateQueries({ queryKey: ["graph-vaults"] });
    await queryClient.invalidateQueries({ queryKey: ["home-feed"] });
  };

  const rebuildMaps = async (projectIds: (string | null)[]) => {
    for (const pid of new Set(projectIds.filter((p): p is string => Boolean(p)))) {
      try {
        await rebuild({ data: { projectId: pid } });
      } catch {
        // The map rebuilds lazily on next open — never block filing on it.
      }
    }
  };

  /**
   * Files one video group (every saved row + every feed card of that video)
   * into the persona + project the user picked. Returns an undo function.
   * Nothing is created or deleted here — only moved where the user said.
   */
  const moveGroup = async (g: (typeof groups)[number], target: FileTarget) => {
    const originals = g.rows.map((r) => ({ id: r.id, personaId: r.personaId, projectId: r.projectId }));
    const contents = g.youtubeId && userId ? await listContentByVideo(userId, g.youtubeId) : [];
    const contentOrig = contents.map((c) => ({ id: c.id, projectId: c.project_id }));
    for (const r of g.rows) {
      await saveVault({ data: { id: r.id, personaId: target.personaId, projectId: target.projectId } });
    }
    for (const c of contents) {
      if (c.project_id !== target.projectId) await moveProjectContent(c.id, target.projectId);
    }
    const touched = [target.projectId, ...contentOrig.map((c) => c.projectId), ...originals.map((o) => o.projectId)];
    const undo = async () => {
      for (const o of originals) {
        await saveVault({ data: { id: o.id, personaId: o.personaId, projectId: o.projectId } });
      }
      for (const c of contentOrig) await moveProjectContent(c.id, c.projectId);
    };
    return { touched, undo };
  };

  const withUndo = (touched: (string | null)[], undos: Array<() => Promise<void>>) => {
    toast.success(t.filed, {
      duration: 10000,
      action: {
        label: t.undo,
        onClick: () => {
          void (async () => {
            for (const u of undos) await u();
            await rebuildMaps(touched);
            await refreshAll();
          })();
        },
      },
    });
  };

  const fileGroup = async (g: (typeof groups)[number], target: FileTarget) => {
    const { touched, undo } = await moveGroup(g, target);
    await rebuildMaps(touched);
    withUndo(touched, [undo]);
    await refreshAll();
  };

  /** Bulk filing: every ticked video goes to the one place the user confirmed. */
  const fileMany = async (list: (typeof groups)[number][], target: FileTarget) => {
    const touched: (string | null)[] = [];
    const undos: Array<() => Promise<void>> = [];
    // Move several at once instead of one by one, and show one progress note.
    const tid = toast.loading(`0 / ${list.length}`);
    let done = 0;
    const queue = [...list];
    const worker = async () => {
      for (let g = queue.shift(); g; g = queue.shift()) {
        const r = await moveGroup(g, target);
        touched.push(...r.touched);
        undos.push(r.undo);
        done += 1;
        toast.loading(`${done} / ${list.length}`, { id: tid });
      }
    };
    await Promise.all(Array.from({ length: Math.min(6, list.length) }, worker));
    toast.dismiss(tid);
    await rebuildMaps(touched);
    withUndo(touched, undos);
    setFileTicks([]);
    await refreshAll();
  };

  /** The user removes an empty leftover folder themselves; Undo brings it back. */
  const removeEmpty = async (p: Project) => {
    if (!window.confirm(`${t.deleteEmptyAsk} "${p.title}"`)) return;
    const err = await deleteProject(p.id);
    if (err) return void toast.error(err);
    toast.success(t.deletedEmpty, {
      duration: 10000,
      action: {
        label: t.undo,
        onClick: () => {
          void (async () => {
            if (!userId) return;
            await createProject(userId, { title: p.title, personaId: null, creatorName: p.creator_name ?? "" });
            await refreshAll();
          })();
        },
      },
    });
    await refreshAll();
  };

  /** Files a whole unfiled project; Undo recreates an unfiled holder and moves everything back. */
  const fileProject = async (p: Project, target: FileTarget) => {
    const movedContent = await listProjectContent(p.id);
    const movedVaults = await fetchVaults({ data: { scoped: true, projectId: p.id } });
    const error = await fileProjectInto(p.id, target);
    if (error) {
      toast.error(error);
      throw new Error(error);
    }
    await rebuildMaps([target.projectId]);
    toast.success(t.filed, {
      duration: 10000,
      action: {
        label: t.undo,
        onClick: () => {
          void (async () => {
            if (!userId) return;
            const { project: holder } = await createProject(userId, {
              title: p.title,
              personaId: null,
              creatorName: p.creator_name,
            });
            if (!holder) return;
            for (const c of movedContent) await moveProjectContent(c.id, holder.id);
            for (const v of movedVaults) {
              await saveVault({ data: { id: v.id, personaId: null, projectId: holder.id } });
            }
            await rebuildMaps([target.projectId, holder.id]);
            await refreshAll();
          })();
        },
      },
    });
    await refreshAll();
  };

  if (!isAuthenticated) return null;


  return (
    <section className="rounded-[12px] border border-border bg-card p-4">
      <div className="flex flex-wrap items-center gap-2">
        <CloudCheck className="h-4 w-4 text-primary" />
        <p className="text-sm font-semibold text-foreground">{t.title}</p>
        {isLoading && <Loader2 className="h-3.5 w-3.5 animate-spin text-muted-foreground" />}
        {locked ? (
          <span className="ml-auto rounded-lg border border-border bg-background px-2 py-1.5 text-xs text-muted-foreground">
            {forcedPersona?.name ?? t.all}
          </span>
        ) : (
          <select
            value={personaId ?? ""}
            onChange={(e) => setPersonaId(e.target.value || null)}
            className="ml-auto rounded-lg border border-border bg-background px-2 py-1.5 text-xs text-foreground"
            aria-label={t.persona}
          >
            <option value="">{t.all}</option>
            {personas.map((p) => (
              <option key={p.id} value={p.id}>
                {p.name}
              </option>
            ))}
          </select>
        )}
      </div>

      {(unfiledGroups.length > 0 || loneProjects.length > 0) && (
        <div className="mt-3 space-y-2 rounded-lg border border-amber-500/40 bg-amber-500/5 p-3">
          <p className="text-xs font-semibold text-foreground">
            {t.needsFiling} ({unfiledGroups.length + loneProjects.length})
          </p>
          <p className="text-[11px] text-muted-foreground">{t.needsFilingDesc}</p>
          {unfiledGroups.length > 1 && (
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() =>
                  setFileTicks(fileTicks.length === unfiledGroups.length ? [] : unfiledGroups.map((g) => g.primary.id))
                }
                className="rounded-md border border-border px-2.5 py-1 text-[11px] text-muted-foreground hover:text-foreground"
              >
                {t.selectAll}
              </button>
              <button
                type="button"
                disabled={fileTicks.length === 0}
                onClick={() => setBulkOpen(true)}
                className="rounded-md bg-primary px-2.5 py-1 text-[11px] font-semibold text-primary-foreground disabled:opacity-40"
              >
                {t.fileSelected} ({fileTicks.length})
              </button>
            </div>
          )}
          <ul className="space-y-1.5">
            {loneProjects.map((p) => (
              <li key={p.id} className="flex items-center gap-2 rounded-md border border-border bg-card p-2">
                <FolderInput className="h-3.5 w-3.5 shrink-0 text-amber-500" />
                <span className="min-w-0 flex-1 truncate text-xs font-medium text-foreground">{p.title}</span>
                {emptyIds.includes(p.id) && (
                  <span className="shrink-0 rounded-full bg-muted px-2 py-0.5 text-[10px] text-muted-foreground">{t.emptyTag}</span>
                )}
                {emptyIds.includes(p.id) && (
                  <button
                    type="button"
                    onClick={() => void removeEmpty(p)}
                    className="shrink-0 rounded-md border border-border px-2.5 py-1 text-[11px] text-muted-foreground hover:text-destructive"
                  >
                    {t.deleteEmpty}
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => setFilingProject(p)}
                  className="shrink-0 rounded-md bg-primary px-2.5 py-1 text-[11px] font-semibold text-primary-foreground"
                >
                  {t.fileThis}
                </button>
              </li>
            ))}
            {unfiledGroups.map((g) => {
              const copies = g.rows.filter((r) => r.kind !== "source").length;
              const ticked = fileTicks.includes(g.primary.id);
              return (
                <li key={g.primary.id} className="flex items-center gap-2 rounded-md border border-border bg-card p-2">
                  <input
                    type="checkbox"
                    checked={ticked}
                    onChange={() =>
                      setFileTicks(ticked ? fileTicks.filter((x) => x !== g.primary.id) : [...fileTicks, g.primary.id])
                    }
                    className="h-3.5 w-3.5 shrink-0 accent-primary"
                  />
                  {g.thumb ? (
                    <img src={g.thumb} onError={fallbackThumbnail} onLoad={checkThumbnail} alt="" loading="lazy" className="h-8 w-14 shrink-0 rounded bg-muted object-cover" />
                  ) : null}
                  <span className="min-w-0 flex-1 truncate text-xs font-medium text-foreground">{g.title}</span>
                  {copies > 1 && (
                    <span className="shrink-0 rounded-full bg-amber-500/15 px-2 py-0.5 text-[10px] text-amber-500">
                      {t.sameVideo} ×{copies}
                    </span>
                  )}
                  <button
                    type="button"
                    onClick={() => setFiling(g)}
                    className="shrink-0 rounded-md bg-primary px-2.5 py-1 text-[11px] font-semibold text-primary-foreground"
                  >
                    {t.fileThis}
                  </button>
                </li>
              );
            })}
          </ul>
        </div>
      )}

      {mineable.length > 0 && (
        <div className="mt-3 space-y-2 rounded-lg border border-border bg-background p-2.5">
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => setSelected(selected.length === mineable.length ? [] : mineable)}
              className="rounded-lg border border-border px-2.5 py-1 text-xs text-muted-foreground transition-colors hover:text-foreground"
            >
              {selected.length === mineable.length ? t.clear : t.selectAll}
            </button>
            <span className="text-xs text-muted-foreground">
              {selected.length} {t.picked}
            </span>
            <button
              type="button"
              disabled={selected.length === 0}
              onClick={() => setSetupId(setupId === "batch" ? null : "batch")}
              className="ml-auto rounded-lg border border-primary/50 px-3 py-1.5 text-xs font-semibold text-primary disabled:opacity-40"
            >
              {t.mineSelected}
            </button>
            {/* One tap: tick every mineable video and open the shared setup. */}
            <button
              type="button"
              onClick={() => {
                setSelected(mineable);
                setSetupId("batch");
              }}
              className="rounded-lg bg-primary px-3 py-1.5 text-xs font-semibold text-primary-foreground"
            >
              {t.mineAll} ({mineable.length})
            </button>
          </div>
          <p className="hidden text-[11px] text-muted-foreground sm:block">{t.batchHint}</p>
          {setupId === "batch" && selected.length > 0 ? (
            <MineSetup
              lang={lang}
              userId={userId ?? ""}
              personaId={personaId}
              sources={groups
                .filter((g) => g.source && selected.includes(g.source.id))
                .map((g) => ({
                  url: g.sourceUrl,
                  title: g.title,
                  projectId: g.primary.projectId,
                  payload: g.source ? (g.source.payload as unknown as SourcePayload) : null,
                }))}
              onDone={() => {
                setSetupId(null);
                setSelected([]);
                void refresh();
                void queryClient.invalidateQueries({ queryKey: ["mining-jobs"] });
              }}
            />
          ) : null}
        </div>
      )}

      {groups.length > 0 ? (
        <div className="mt-3 space-y-5">
          {[
            { key: "mined", label: t.minedSection, list: minedGroups },
            { key: "pending", label: t.pendingSection, list: pendingGroups },
          ]
            .map((section) => (
              <div key={section.key} className={`rounded-[10px] border p-3 ${section.key === "mined" ? "border-primary/40 bg-primary/5" : "border-border bg-background/40"}`}>
                <div className="mb-2 flex flex-wrap items-center gap-2">
                  <p className="text-sm font-semibold text-foreground">
                    {section.label} ({section.list.length})
                  </p>
                  {/* "Mine all" sits right on the pending list, where the videos are. */}
                  {section.key === "pending" && mineable.length > 0 && (
                    <button
                      type="button"
                      onClick={() => {
                        setSelected(mineable);
                        setSetupId("batch");
                      }}
                      className="ml-auto rounded-lg bg-primary px-3 py-1.5 text-xs font-semibold text-primary-foreground"
                    >
                      {t.mineAll} ({mineable.length})
                    </button>
                  )}
                </div>
                {section.list.length === 0 && (
                  <p className="text-xs text-muted-foreground">{t.emptySection}</p>
                )}
                <ul className="space-y-2">
                  {section.list.map((g) => {
                    const v = g.primary;
                    const src = g.source ? (g.source.payload as unknown as SourcePayload) : null;
                    const video = src?.video;
                    const mined = g.isMined;
                    const openRow = g.mined ?? v;
                    const sourceId = g.source?.id ?? null;
                    const ticked = sourceId ? selected.includes(sourceId) : false;
                    const job = g.youtubeId ? activeJobs.get(g.youtubeId) : undefined;
                    const busy = Boolean(job) && !mined;
                    const jobLabel = job
                      ? job.status === "queued"
                        ? t.queued
                        : job.status === "running"
                          ? `${t.mining} ${jobProgress(job)}%`
                          : t.paused
                      : "";
                    return (
                      <li key={v.id} className="rounded-lg border border-border bg-background p-3">
                        <div className="flex items-start gap-2">
                          {!mined && !busy && sourceId && (
                            <input
                              type="checkbox"
                              checked={ticked}
                              onChange={() =>
                                setSelected((prev) =>
                                  prev.includes(sourceId) ? prev.filter((id) => id !== sourceId) : [...prev, sourceId],
                                )
                              }
                              aria-label={t.mine}
                              className="mt-1 h-4 w-4 shrink-0 accent-primary"
                            />
                          )}

                          {g.thumb ? (
                            <img
                              src={g.thumb}
                              onError={fallbackThumbnail}
                              onLoad={checkThumbnail}
                              alt=""
                              loading="lazy"
                              className="h-12 w-20 shrink-0 rounded-md bg-muted object-cover"
                            />
                          ) : (
                            <span className="h-12 w-20 shrink-0 rounded-md bg-muted" />
                          )}
                          <div className="min-w-0 flex-1">
                            <p className="line-clamp-2 break-words text-sm font-medium leading-snug text-foreground">{g.title}</p>
                            <p className="mt-0.5 text-xs text-muted-foreground">
                              {[video?.channel, video?.durationLabel].filter(Boolean).join(" · ")}
                              {video ? " · " : ""}
                              <span className={mined ? "text-emerald-500" : busy ? "text-primary" : "text-amber-500"}>
                                {mined ? t.mined : busy ? jobLabel : t.pending}
                              </span>
                              {g.rows.length > 1 ? ` · ${g.rows.length} ${t.saves}` : ""}
                              {g.unfiled ? (
                                <span className="text-amber-500"> · {t.notFiled}</span>
                              ) : null}
                            </p>
                            {video?.description && (
                              <p className="mt-1 line-clamp-2 text-xs text-muted-foreground">{video.description}</p>
                            )}
                          </div>
                        </div>

                        {/* Actions live on their own wrapped row so nothing overflows on phones. */}
                        <div className="mt-2 flex flex-wrap items-center gap-1.5">
                          <ShareTrigger content={{ kind: "video", id: v.id, title: g.title, image: g.thumb, creator: video?.channel, mindId: v.projectId ? `project:${v.projectId}` : null, url: g.sourceUrl || `https://ever-mind.dev/search?q=${encodeURIComponent(g.title)}` }} />
                          {busy ? (
                            <Link
                              to="/mining"
                              className="inline-flex items-center gap-1 rounded-md border border-primary/50 bg-primary/10 px-2.5 py-1.5 text-xs font-semibold text-primary"
                            >
                              <Loader2 className="h-3.5 w-3.5 animate-spin" />
                              {jobLabel}
                            </Link>
                          ) : !mined ? (
                            <button
                              type="button"
                              disabled={!g.sourceUrl}
                              onClick={() => setSetupId(setupId === v.id ? null : v.id)}
                              className="inline-flex items-center gap-1 rounded-md bg-primary px-3 py-1.5 text-xs font-semibold text-primary-foreground disabled:opacity-40"
                            >
                              <Settings2 className="h-3.5 w-3.5" />
                              {t.setupMine}
                            </button>
                          ) : (
                            <>
                              <span className="rounded-full border border-primary/40 bg-primary/10 px-2 py-0.5 text-[10px] font-semibold text-primary">
                                {t.kind[kindOf(openRow)]}
                              </span>
                              <button
                                type="button"
                                onClick={() => {
                                  const result = ((openRow.payload ?? {}) as Record<string, unknown>)["result"] as ChunkResult | undefined;
                                  setLaunch({
                                    chunks: result ? [result] : [],
                                    item: {
                                      id: openRow.id, mindId: openRow.id, creator: video?.channel ?? g.title, handle: "",
                                      title: g.title, description: "", category: "knowledge" as FeedItem["category"],
                                      src: null, youtubeId: g.youtubeId ?? null, poster: g.thumb, tags: [], price: 0, currency: "USD",
                                    } as unknown as FeedItem,
                                  });
                                }}
                                className="inline-flex items-center gap-1 rounded-md bg-primary px-3 py-1.5 text-xs font-semibold text-primary-foreground"
                              >
                                <Rocket className="h-3.5 w-3.5" />
                                {t.installRun}
                              </button>
                              <button
                                type="button"
                                onClick={() => setInspect(openRow)}
                                title={t.view}
                                aria-label={t.view}
                                className="inline-flex items-center gap-1 rounded-md border border-border px-2 py-1.5 text-xs text-muted-foreground transition-colors hover:text-foreground"
                              >
                                <Eye className="h-3.5 w-3.5" />
                                <span className="hidden sm:inline">{t.view}</span>
                              </button>
                              <button
                                type="button"
                                onClick={() => setAuditing({ row: openRow, sourceId })}
                                title={t.auditor}
                                aria-label={t.auditor}
                                className="inline-flex items-center gap-1 rounded-md border border-border px-2 py-1.5 text-xs text-muted-foreground transition-colors hover:text-foreground"
                              >
                                <Gavel className="h-3.5 w-3.5" />
                                <span className="hidden sm:inline">{t.auditor}</span>
                              </button>
                              <button
                                type="button"
                                onClick={() => setFixing(openRow)}
                                title={t.fix}
                                aria-label={t.fix}
                                className="inline-flex items-center gap-1 rounded-md border border-border px-2 py-1.5 text-xs text-muted-foreground transition-colors hover:text-foreground"
                              >
                                <Wrench className="h-3.5 w-3.5" />
                                <span className="hidden sm:inline">{t.fix}</span>
                              </button>
                              <button
                                type="button"
                                onClick={() => setComparing(openRow)}
                                title={t.compare}
                                aria-label={t.compare}
                                className="inline-flex items-center gap-1 rounded-md border border-border px-2 py-1.5 text-xs text-muted-foreground transition-colors hover:text-foreground"
                              >
                                <Columns3 className="h-3.5 w-3.5" />
                                <span className="hidden sm:inline">{t.compare}</span>
                              </button>
                              <button
                                type="button"
                                onClick={() => setFiling(g)}
                                title={t.sendTo}
                                aria-label={t.sendTo}
                                className="inline-flex items-center gap-1 rounded-md border border-border px-2 py-1.5 text-xs text-muted-foreground transition-colors hover:text-foreground"
                              >
                                <Send className="h-3.5 w-3.5" />
                                <span className="hidden sm:inline">{t.sendTo}</span>
                              </button>
                            </>
                          )}

                          <button
                            type="button"
                            onClick={() => setEditing(v)}
                            title={t.edit}
                            aria-label={t.edit}
                            className="rounded-md border border-border p-1.5 text-muted-foreground transition-colors hover:text-foreground"
                          >
                            <Pencil className="h-3.5 w-3.5" />
                          </button>
                          <button
                            type="button"
                            disabled={drop.isPending}
                            onClick={() => {
                              if (window.confirm(t.confirm)) {
                                drop.mutate({ vaultIds: g.rows.map((r) => r.id), ...(g.youtubeId ? { youtubeId: g.youtubeId } : {}) });
                              }
                            }}
                            title={t.del}
                            aria-label={t.del}
                            className="rounded-md border border-border p-1.5 text-muted-foreground transition-colors hover:text-destructive"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        </div>

                        {setupId === v.id && !mined ? (
                          <MineSetup
                            lang={lang}
                            userId={userId ?? ""}
                            personaId={personaId}
                            sources={[{ url: g.sourceUrl, title: g.title, projectId: v.projectId, payload: src }]}
                            onDone={() => {
                              setSetupId(null);
                              void refresh();
                              void queryClient.invalidateQueries({ queryKey: ["mining-jobs"] });
                            }}
                          />
                        ) : null}
                      </li>
                    );
                  })}
                </ul>
              </div>
            ))}
        </div>
      ) : (
        !isLoading && <p className="mt-3 text-sm text-muted-foreground">{t.empty}</p>
      )}

      {inspect && (
        <MindExplorer
          lang={lang}
          open={!!inspect}
          onOpenChange={(o) => { if (!o) setInspect(null); }}
          title={inspect.title}
          payload={(inspect.payload ?? {}) as MindPayload}
          onSave={async (next, notes) => {
            await saveVersion({
              data: {
                vaultId: inspect.id,
                title: inspect.title,
                payload: next as never,
                releaseNotes: notes,
              },
            });
            await refresh();
            await queryClient.invalidateQueries({ queryKey: ["mind-versions"] });
          }}
        />
      )}

      {auditing && (
        <MindAuditor
          lang={lang}
          open={!!auditing}
          onOpenChange={(o) => { if (!o) setAuditing(null); }}
          vaultId={auditing.row.id}
          title={auditing.row.title}
          // Always the freshest copy, so a new audit appears immediately.
          payload={((vaults.find((v) => v.id === auditing.row.id) ?? auditing.row).payload ?? {}) as MindPayload}
          sourceId={auditing.sourceId}
          onChanged={refresh}
        />
      )}

      {comparing && (
        <ResultCompare
          lang={lang}
          open={!!comparing}
          onOpenChange={(o) => { if (!o) setComparing(null); }}
          vaultId={comparing.id}
          title={comparing.title}
          payload={((vaults.find((v) => v.id === comparing.id) ?? comparing).payload ?? {}) as MindPayload}
          onChanged={refresh}
        />
      )}

      {fixing && (
        <Dialog open={!!fixing} onOpenChange={(o) => { if (!o) setFixing(null); }}>
          <DialogContent className="max-h-[85vh] max-w-2xl overflow-y-auto">
            <DialogHeader>
              <DialogTitle>{fixing.title}</DialogTitle>
            </DialogHeader>
            <MindVersioningHub lang={lang} signedIn={isAuthenticated} vaultId={fixing.id} />
          </DialogContent>
        </Dialog>
      )}


      <RobotSyncModal
        open={!!launch}
        onClose={() => setLaunch(null)}
        item={launch?.item ?? null}
        chunks={launch?.chunks ?? []}
        lang={lang}
        ownerId={userId}
      />

      {filing && (
        <FileThis
          lang={lang}
          userId={userId ?? ""}
          title={filing.title}
          onClose={() => setFiling(null)}
          onFile={async (target) => {
            await fileGroup(filing, target);
          }}
        />
      )}

      {bulkOpen && (
        <FileThis
          lang={lang}
          userId={userId ?? ""}
          title={`${fileTicks.length} ${t.videos}`}
          count={fileTicks.length}
          onClose={() => setBulkOpen(false)}
          onFile={async (target) => {
            await fileMany(unfiledGroups.filter((g) => fileTicks.includes(g.primary.id)), target);
          }}
        />
      )}

      {filingProject && (
        <FileThis
          lang={lang}
          userId={userId ?? ""}
          title={filingProject.title}
          onClose={() => setFilingProject(null)}
          onFile={async (target) => {
            await fileProject(filingProject, target);
          }}
        />
      )}

      {editing && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-background/85 px-4 pb-4 pt-[calc(env(safe-area-inset-top,0px)+1rem)]">
          <form
            onSubmit={(e) => {
              e.preventDefault();
              const form = new FormData(e.currentTarget);
              patch.mutate({
                id: editing.id,
                title: String(form.get("title") ?? ""),
                personaId: (String(form.get("persona") ?? "") || null) as string | null,
                projectId: (String(form.get("project") ?? "") || null) as string | null,
              });
            }}
            className="w-full max-w-md space-y-3 rounded-[12px] border border-border bg-card p-4"
          >
            <p className="text-sm font-semibold text-foreground">{t.edit}</p>
            <label className="block text-xs text-muted-foreground">
              {t.name}
              <input
                name="title"
                defaultValue={editing.title}
                className="mt-1 w-full rounded-lg border border-border bg-background px-3 py-2 text-sm text-foreground"
              />
            </label>
            <EditPlacement
              key={editing.id}
              userId={userId}
              personas={personas}
              initialPersona={editing.personaId ?? ""}
              initialProject={editing.projectId ?? ""}
              labels={{ persona: t.persona, project: t.project, none: t.none }}
            />
            <div className="flex justify-end gap-2 pt-1">
              <button
                type="button"
                onClick={() => setEditing(null)}
                className="rounded-lg border border-border px-3 py-2 text-sm text-muted-foreground"
              >
                {t.close}
              </button>
              <button
                type="submit"
                disabled={patch.isPending}
                className="rounded-lg bg-primary px-3 py-2 text-sm font-semibold text-primary-foreground"
              >
                {t.save}
              </button>
            </div>
          </form>
        </div>
      )}
    </section>
  );
}

/**
 * The small setup box on a saved (not yet mined) video: what kind of mind to
 * build, which AI key runs it, and which persona and project it is filed under.
 * Pressing Start queues the job right here — no trip through Creator Studio.
 */
function MineSetup({
  lang,
  userId,
  personaId,
  sources,
  onDone,
}: {
  lang: Lang;
  userId: string;
  personaId: string | null;
  sources: { url: string; title: string; projectId: string | null; payload: SourcePayload | null }[];
  onDone: () => void;
}) {
  const startMining = useServerFn(startMiningJobs);
  const keyStatus = useServerFn(getUserAiKeyStatus);

  const c = {
    type: pickCopy({ en: "What to build", mn: "Юу бүтээх вэ", ko: "무엇을 만들까요" }, lang),
    ai: pickCopy({ en: "Which AI", mn: "Аль AI", ko: "어떤 AI" }, lang),
    newest: pickCopy({ en: "Newest key", mn: "Хамгийн сүүлийн түлхүүр", ko: "최신 키" }, lang),
    persona: pickCopy({ en: "Persona", mn: "Дүр", ko: "페르소나" }, lang),
    project: pickCopy({ en: "Project", mn: "Төсөл", ko: "프로젝트" }, lang),
    newProject: pickCopy({ en: "New project…", mn: "Шинэ төсөл…", ko: "새 프로젝트…" }, lang),
    projectName: pickCopy({ en: "Project name", mn: "Төслийн нэр", ko: "프로젝트 이름" }, lang),
    start: pickCopy({ en: "Start mining", mn: "Олборлож эхлэх", ko: "마이닝 시작" }, lang),
    pickPersona: pickCopy({ en: "Pick a persona", mn: "Дүр сонгоно уу", ko: "페르소나를 선택하세요" }, lang),
    queued: pickCopy({ en: "Mining started", mn: "Олборлолт эхэллээ", ko: "마이닝이 시작되었습니다" }, lang),
  };

  const [category, setCategory] = useState<string>("knowledge");
  const [tail, setTail] = useState("");
  const [persona, setPersona] = useState<string>(personaId ?? "");
  const [project, setProject] = useState<string>(sources[0]?.projectId ?? "");
  const [newName, setNewName] = useState("");
  const [busy, setBusy] = useState(false);

  const { data: personas = [] } = useQuery<Persona[]>({
    queryKey: ["personas", userId],
    queryFn: () => listPersonas(userId),
    enabled: Boolean(userId),
  });

  const { data: projects = [] } = useQuery<Project[]>({
    queryKey: ["persona-projects", userId, persona || null],
    queryFn: () => listProjectsByPersona(userId, persona || null),
    enabled: Boolean(userId),
  });

  const { data: keys = [] } = useQuery({
    queryKey: ["ai-key-status", userId],
    queryFn: () => keyStatus(),
    enabled: Boolean(userId),
  });
  const geminiKeys = keys.filter((k) => k.provider === "gemini");

  const start = async () => {
    if (!persona) {
      toast.error(c.pickPersona);
      return;
    }
    setBusy(true);
    try {
      let target = project;
      if (!target || target === "__new") {
        const { project: made, error } = await createProject(userId, {
          title: newName.trim() || sources[0]?.title || "New project",
          personaId: persona,
          creatorName: personas.find((p) => p.id === persona)?.name ?? "",
        });
        if (error || !made) throw new Error(error ?? "Could not create that project");
        target = made.id;
      }
      for (const s of sources) {
        const video = s.payload?.video;
        await startMining({
          data: {
            url: s.url,
            category,
            personaId: persona,
            projectId: target,
            ...(tail ? { apiKeyTail: tail } : {}),
            assessment: {
              ...defaultAssessmentFor(category),
              sourceTitle: video?.title ?? s.title,
              sourceDescription: video?.description ?? "",
              sourceChannel: video?.channel ?? "",
              sourceDurationLabel: video?.durationLabel ?? "",
              sourcePublishedAt: video?.publishedAt ?? "",
              outputLanguage: lang,
            },
          },
        });
      }
      toast.success(c.queued);
      onDone();
    } catch (e) {
      toast.error(e instanceof Error ? e.message : String(e));
    } finally {
      setBusy(false);
    }
  };

  const field = "w-full rounded-lg border border-border bg-card px-2 py-1.5 text-xs text-foreground outline-none focus:border-primary";

  return (
    <div className="mt-2 grid gap-2 rounded-lg border border-primary/30 bg-primary/5 p-2.5 sm:grid-cols-2">
      <label className="block text-[11px] text-muted-foreground">
        {c.type}
        <select value={category} onChange={(e) => setCategory(e.target.value)} className={`mt-1 ${field}`}>
          {ACTIVE_CATEGORIES.map((key) => (
            <option key={key} value={key}>
              {CATEGORY_LABELS[key][lang === "mn" || lang === "ko" ? lang : "en"].title}
            </option>
          ))}
        </select>
      </label>

      <label className="block text-[11px] text-muted-foreground">
        {c.ai}
        <select value={tail} onChange={(e) => setTail(e.target.value)} className={`mt-1 ${field}`}>
          <option value="">{c.newest}</option>
          {geminiKeys.map((k) => (
            <option key={k.tail} value={k.tail}>
              Gemini ···{k.tail}
            </option>
          ))}
        </select>
      </label>

      <label className="block text-[11px] text-muted-foreground">
        {c.persona}
        <select
          value={persona}
          onChange={(e) => { setPersona(e.target.value); setProject(""); }}
          className={`mt-1 ${field}`}
        >
          <option value="">{c.pickPersona}</option>
          {personas.map((p) => (
            <option key={p.id} value={p.id}>{p.name}</option>
          ))}
        </select>
      </label>

      <label className="block text-[11px] text-muted-foreground">
        {c.project}
        <select value={project} onChange={(e) => setProject(e.target.value)} className={`mt-1 ${field}`}>
          <option value="__new">{c.newProject}</option>
          {projects.map((p) => (
            <option key={p.id} value={p.id}>{p.title}</option>
          ))}
        </select>
      </label>

      {(!project || project === "__new") && (
        <input
          value={newName}
          onChange={(e) => setNewName(e.target.value)}
          placeholder={c.projectName}
          className={`${field} sm:col-span-2`}
        />
      )}

      <button
        type="button"
        onClick={() => void start()}
        disabled={busy}
        className="inline-flex items-center justify-center gap-2 rounded-lg bg-primary px-3 py-2 text-xs font-semibold text-primary-foreground disabled:opacity-50 sm:col-span-2"
      >
        {busy ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : null}
        {c.start} {sources.length > 1 ? `(${sources.length})` : ""}
      </button>
    </div>
  );
}

/** Persona + project selects for the Edit box: projects follow the chosen persona. */
function EditPlacement({
  userId,
  personas,
  initialPersona,
  initialProject,
  labels,
}: {
  userId: string | null | undefined;
  personas: Persona[];
  initialPersona: string;
  initialProject: string;
  labels: { persona: string; project: string; none: string };
}) {
  const [persona, setPersona] = useState(initialPersona);
  const [project, setProject] = useState(initialProject);
  const { data: projects = [] } = useQuery<Project[]>({
    queryKey: ["persona-projects", userId, persona || null],
    queryFn: () => (userId ? listProjectsByPersona(userId, persona || null) : Promise.resolve([])),
    enabled: Boolean(userId),
  });
  // Default to the persona's main project when the current one isn't theirs.
  useEffect(() => {
    if (projects.length && !projects.some((p) => p.id === project)) setProject(projects[0]!.id);
  }, [projects, project]);
  const field = "mt-1 w-full rounded-lg border border-border bg-background px-3 py-2 text-sm text-foreground";
  return (
    <>
      <label className="block text-xs text-muted-foreground">
        {labels.persona}
        <select name="persona" value={persona} onChange={(e) => setPersona(e.target.value)} className={field}>
          <option value="">{labels.none}</option>
          {personas.map((p) => (
            <option key={p.id} value={p.id}>
              {p.name}
            </option>
          ))}
        </select>
      </label>
      <label className="block text-xs text-muted-foreground">
        {labels.project}
        <select name="project" value={project} onChange={(e) => setProject(e.target.value)} className={field}>
          <option value="">{labels.none}</option>
          {projects.map((p) => (
            <option key={p.id} value={p.id}>
              {p.title}
            </option>
          ))}
        </select>
      </label>
    </>
  );
}
