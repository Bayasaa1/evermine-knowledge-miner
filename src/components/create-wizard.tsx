import { VIDEO_PRIVACY } from "@/lib/video-privacy";
import { useEffect, useRef, useState } from "react";
import { startVisibleInterval } from "@/hooks/use-visible-interval";
import { useServerFn } from "@tanstack/react-start";
import { Link } from "@tanstack/react-router";
import { miningErrorCode } from "@/lib/mining-error-label";
import { useQueryClient } from "@tanstack/react-query";
import { useAuth } from "@/hooks/use-auth";
import { createPersona } from "@/lib/personas";
import { createProject } from "@/lib/projects";
import { startMiningJobs } from "@/lib/mining-jobs.functions";
import { defaultAssessmentFor } from "@/lib/mining-jobs";
import { draftName, privateDestination, singleVideoLink } from "@/lib/quick-create";
import { Camera, Link2, Loader2, Monitor, Square, Upload } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { reportUploadMiningError, startUploadMining } from "@/lib/native-mining.functions";
import { inspectVideoFile } from "@/lib/mine-file";
import { AUDIO_SKIPPED_WARNING, runNativeUpload } from "@/lib/native-upload-flow";
import { NativeMiningPills, type NativeStage } from "@/components/mining-wizard";

import { Bot, Brain, PhoneCall, Megaphone, Gamepad2, ChevronRight, Dumbbell } from "lucide-react";

import {
  ACTIVE_CATEGORIES,
  getCreationCategory,
  CATEGORY_LABELS,
  type CreationCategory,
} from "@/lib/creation-category";
import { pickCopy, type Lang } from "@/lib/i18n";

const ICONS: Record<CreationCategory, typeof Brain> = {
  knowledge: Brain,
  robot: Bot,
  voice: PhoneCall,
  sales: Megaphone,
  gaming: Gamepad2,
  movement: Dumbbell,
};

const ORDER: CreationCategory[] = ACTIVE_CATEGORIES;

/**
 * The category list used in step 1 of the creator setup wizard.
 * `selected` highlights a current choice; without it every row is a plain pick.
 */
export function CategoryList({
  lang,
  onPick,
  selected,
}: {
  lang: Lang;
  onPick: (category: CreationCategory) => void;
  selected?: CreationCategory;
}) {
  return (
    <div className="grid gap-3">
      {ORDER.map((category) => {
        const Icon = ICONS[category];
        const copy = pickCopy(CATEGORY_LABELS[category], lang);
        const isSelected = selected === category;
        return (
          <button
            key={category}
            type="button"
            onClick={() => onPick(category)}
            className={`group flex items-center gap-4 rounded-xl border p-4 text-left transition-colors ${
              isSelected
                ? "border-primary bg-primary/5"
                : "border-border bg-muted/40 hover:border-primary/60 hover:bg-muted"
            }`}
          >
            <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-primary/10 text-primary">
              <Icon className="h-5 w-5" />
            </span>
            <span className="min-w-0 flex-1">
              <span className="block text-sm font-semibold text-foreground">{copy.title}</span>
              <span className="mt-0.5 block text-xs text-muted-foreground">{copy.sub}</span>
            </span>
            <ChevronRight
              className={`h-4 w-4 shrink-0 transition-transform group-hover:translate-x-0.5 ${
                isSelected ? "text-primary" : "text-muted-foreground"
              }`}
            />
          </button>
        );
      })}
    </div>
  );
}

/* ================= Content wizard: Upload / Record / YouTube ================= */
export const MAX_VIDEO_BYTES = 1024 * 1024 * 1024;
export const MAX_VIDEO_SECONDS = 6 * 3600;
const ACCEPT = ["video/mp4", "video/quicktime", "video/webm"];

/** Returns an error key or null. Pure, so it is unit-tested. */
export function validateVideo(type: string, name: string, size: number, durationSec?: number) {
  const ext = name.toLowerCase().split(".").pop() ?? "";
  if (!ACCEPT.includes(type) && !["mp4", "mov", "webm"].includes(ext)) return "badType" as const;
  if (size > MAX_VIDEO_BYTES) return "tooBig" as const;
  if (durationSec !== undefined && (!Number.isFinite(durationSec) || durationSec <= 0))
    return "noLength" as const;
  if (durationSec !== undefined && durationSec > MAX_VIDEO_SECONDS) return "tooLong" as const;
  return null;
}

const wz = {
  en: {
    upload: "📱 Upload File",
    record: "🎥 Record Live",
    youtube: "🔗 YouTube Link",
    drop: "Drop a .mp4, .mov or .webm here, or tap to choose",
    limits: "Up to 1 GB and 6 hours",
    camera: "Camera",
    screen: "Screen",
    start: "Start recording",
    stop: "Stop",
    again: "Record again",
    persona: "Persona",
    project: "Project",
    choose: "Choose…",
    title: "Video title",
    go: "Upload & mine",
    keep: "Keep this tab open until mining finishes.",
    signIn: "Sign in to add videos.",
    need: "Choose a persona, project and video first.",
    badType: "Only .mp4, .mov or .webm files.",
    tooBig: "This file is over 1 GB.",
    tooLong: "This video is over 6 hours.",
    noLength: "Could not read this video's length.",
    ytSub: "Paste a YouTube link in the Creator Studio importer.",
    ytGo: "Open YouTube importer",
  },
  mn: {
    upload: "📱 Файл хуулах",
    record: "🎥 Шууд бичих",
    youtube: "🔗 YouTube холбоос",
    drop: ".mp4, .mov, .webm файлаа энд чирж оруулах эсвэл дарж сонгох",
    limits: "1 GB, 6 цаг хүртэл",
    camera: "Камер",
    screen: "Дэлгэц",
    start: "Бичлэг эхлүүлэх",
    stop: "Зогсоох",
    again: "Дахин бичих",
    persona: "Персона",
    project: "Төсөл",
    choose: "Сонгох…",
    title: "Видеоны нэр",
    go: "Хуулж, майнинг хийх",
    keep: "Майнинг дуустал энэ цонхыг бүү хаагаарай.",
    signIn: "Видео нэмэхийн тулд нэвтэрнэ үү.",
    need: "Эхлээд персона, төсөл, видеогоо сонгоно уу.",
    badType: "Зөвхөн .mp4, .mov, .webm файл.",
    tooBig: "Файл 1 GB-аас их байна.",
    tooLong: "Видео 6 цагаас урт байна.",
    noLength: "Видеоны уртыг уншиж чадсангүй.",
    ytSub: "YouTube холбоосоо Creator Studio-д оруулна уу.",
    ytGo: "YouTube оруулагч нээх",
  },
  ko: {
    upload: "📱 파일 업로드",
    record: "🎥 실시간 녹화",
    youtube: "🔗 YouTube 링크",
    drop: ".mp4, .mov, .webm 파일을 끌어다 놓거나 눌러서 선택",
    limits: "최대 1GB, 6시간",
    camera: "카메라",
    screen: "화면",
    start: "녹화 시작",
    stop: "중지",
    again: "다시 녹화",
    persona: "페르소나",
    project: "프로젝트",
    choose: "선택…",
    title: "영상 제목",
    go: "업로드 및 마이닝",
    keep: "마이닝이 끝날 때까지 이 탭을 열어 두세요.",
    signIn: "영상을 추가하려면 로그인하세요.",
    need: "먼저 페르소나, 프로젝트, 영상을 선택하세요.",
    badType: ".mp4, .mov, .webm 파일만 가능합니다.",
    tooBig: "파일이 1GB를 넘습니다.",
    tooLong: "영상이 6시간을 넘습니다.",
    noLength: "영상 길이를 읽을 수 없습니다.",
    ytSub: "Creator Studio 가져오기에 YouTube 링크를 붙여넣으세요.",
    ytGo: "YouTube 가져오기 열기",
  },
};

type WizTab = "upload" | "record" | "youtube";
type Opt = { id: string; name: string; personaId?: string | null };
const fmt = (s: number) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, "0")}`;

export function ContentCreateWizard({
  lang,
  onYoutubeSelect,
  onCreated,
  onAdvanced,
  advancedLabel,
}: {
  lang: Lang;
  onCreated?: () => void;
  onAdvanced?: () => void;
  advancedLabel?: string;
  onYoutubeSelect?: () => void;
}) {
  const startMining = useServerFn(startUploadMining);
  const reportError = useServerFn(reportUploadMiningError);
  const t = pickCopy(wz, lang);
  const quick = !onYoutubeSelect;
  const { userId } = useAuth();
  const client = useQueryClient();
  const submitVideo = useServerFn(startMiningJobs);
  const [link, setLink] = useState("");
  const [needsKey, setNeedsKey] = useState(false);
  const [notice, setNotice] = useState("");
  const [tab, setTab] = useState<WizTab>(quick ? "youtube" : "upload");
  const copy = pickCopy(
    {
      mn: {
        create: "Бүтээх",
        url: "YouTube холбоосоо оруулна уу",
        advanced: "Нэмэлт тохиргоо",
        auto: "Автомат",
        queued: "Дараалалд нэмлээ. Дуусахад мэдэгдэл ирнэ.",
        exists: "Энэ видео бүртгэлтэй байна. Явцыг шалгана уу.",
        error: "Бүтээж чадсангүй. Холболт болон төслөө шалгаад дахин оролдоно уу.",
        invalid: "Нэг YouTube видеоны холбоос оруулна уу.",
      },
      en: {
        create: "Create",
        url: "Paste a YouTube link",
        advanced: "Advanced settings",
        auto: "Automatic",
        queued: "Queued. You’ll be notified when it’s ready.",
        exists: "Already added. Check progress below.",
        error: "Could not create. Check your connection and project, then retry.",
        invalid: "Enter a link to one YouTube video.",
      },
      ko: {
        create: "만들기",
        url: "YouTube 링크 붙여넣기",
        advanced: "고급 설정",
        auto: "자동",
        queued: "대기열에 추가했습니다. 완료 시 알려드립니다.",
        exists: "이미 추가되었습니다. 진행 상황을 확인하세요.",
        error: "연결과 프로젝트를 확인하고 다시 시도하세요.",
        invalid: "YouTube 동영상 링크를 입력하세요.",
      },
    },
    lang,
  );
  const [personas, setPersonas] = useState<Opt[]>([]);
  const [projects, setProjects] = useState<Opt[]>([]);
  const [personaId, setPersonaId] = useState("");
  const [projectId, setProjectId] = useState("");
  const [file, setFile] = useState<File | null>(null);
  const [info, setInfo] = useState<{ duration: number; poster: string } | null>(null);
  const [sourceType, setSourceType] = useState<"native_upload" | "camera_record">("native_upload");
  const [title, setTitle] = useState("");
  const [error, setError] = useState("");
  const [audioSkipped, setAudioSkipped] = useState(false);
  const [stage, setStage] = useState<NativeStage>("idle");
  const [pct, setPct] = useState(0);
  const [busy, setBusy] = useState(false);
  const [drag, setDrag] = useState(false);
  const [recSrc, setRecSrc] = useState<"camera" | "screen">("camera");
  const [recording, setRecording] = useState(false);
  const [countdown, setCountdown] = useState(0);
  const [elapsed, setElapsed] = useState(0);
  const [replay, setReplay] = useState<string | null>(null);
  const live = useRef<HTMLVideoElement | null>(null);
  const recRef = useRef<MediaRecorder | null>(null);
  const streamRef = useRef<MediaStream | null>(null);

  const choices = async () => {
    if (!userId) throw new Error(copy.error);
    const [p, pr] = await Promise.all([
      supabase.from("creator_personas").select("id,name").eq("user_id", userId).order("created_at"),
      supabase
        .from("projects")
        .select("id,title,persona_id,published")
        .eq("user_id", userId)
        .eq("published", false)
        .order("created_at"),
    ]);
    if (p.error || pr.error) throw new Error(copy.error);
    setPersonas(p.data);
    setProjects(pr.data.map((row) => ({ id: row.id, name: row.title, personaId: row.persona_id })));
    return privateDestination(p.data, pr.data, personaId, projectId);
  };
  const destination = async (owner: string) => {
    const selected = await choices();
    if (!selected) throw new Error(copy.error);
    const persona =
      selected.persona ??
      (
        await createPersona(owner, {
          name: "My Studio",
          handle: "studio" + crypto.randomUUID().replaceAll("-", "").slice(0, 12),
        })
      ).persona;
    if (!persona) throw new Error(copy.error);
    const project =
      selected.project ??
      (
        await createProject(owner, {
          title: draftName,
          creatorName: persona.name,
          personaId: persona.id,
        })
      ).project;
    if (!project || project.published) throw new Error(copy.error);
    return { personaId: persona.id, projectId: project.id };
  };
  useEffect(() => () => streamRef.current?.getTracks().forEach((track) => track.stop()), []);

  useEffect(() => {
    if (!recording) return;
    const began = Date.now();
    return startVisibleInterval(() => setElapsed(Math.floor((Date.now() - began) / 1000)), 1000);
  }, [recording]);

  useEffect(
    () => () => {
      if (replay) URL.revokeObjectURL(replay);
    },
    [replay],
  );

  const accept = async (f: File, kind: "native_upload" | "camera_record") => {
    setFile(null);
    setError("");
    setAudioSkipped(false);
    setStage("idle");
    setInfo(null);
    const pre = validateVideo(f.type, f.name, f.size);
    if (pre) {
      setError(t[pre]);
      return;
    }
    try {
      const meta = await inspectVideoFile(f);
      const bad = validateVideo(f.type, f.name, f.size, meta.durationSeconds);
      if (bad) {
        setError(t[bad]);
        return;
      }
      setInfo({ duration: meta.durationSeconds, poster: meta.thumbnailDataUrl });
    } catch (e) {
      // MediaRecorder webm often has no length until fully read; mining reads it again.
      if (kind === "native_upload") {
        setError(e instanceof Error ? e.message : String(e));
        return;
      }
    }
    setFile(f);
    setSourceType(kind);
    setTitle(
      kind === "camera_record"
        ? new Date().toLocaleString()
        : f.name.replace(/\.[^.]+$/, "").slice(0, 200),
    );
  };

  const startRec = async () => {
    setError("");
    setReplay(null);
    setFile(null);
    try {
      const stream =
        recSrc === "screen"
          ? await navigator.mediaDevices.getDisplayMedia({ video: true, audio: true })
          : await navigator.mediaDevices.getUserMedia({ video: true, audio: true });
      streamRef.current = stream;
      if (live.current) {
        live.current.srcObject = stream;
        void live.current.play();
      }
      for (let i = 3; i > 0; i--) {
        setCountdown(i);
        await new Promise((r) => setTimeout(r, 1000));
      }
      setCountdown(0);
      const rec = new MediaRecorder(stream);
      const chunks: Blob[] = [];
      rec.ondataavailable = (e) => {
        if (e.data.size) chunks.push(e.data);
      };
      rec.onstop = () => {
        stream.getTracks().forEach((x) => x.stop());
        streamRef.current = null;
        if (live.current) live.current.srcObject = null;
        const type = rec.mimeType || "video/webm";
        const f = new File(
          chunks,
          `recording-${Date.now()}.${type.includes("mp4") ? "mp4" : "webm"}`,
          { type: type.split(";")[0] ?? type },
        );
        setReplay(URL.createObjectURL(f));
        void accept(f, "camera_record");
      };
      stream.getVideoTracks()[0]?.addEventListener("ended", () => {
        if (rec.state === "recording") rec.stop();
        setRecording(false);
      });
      recRef.current = rec;
      rec.start(1000);
      setElapsed(0);
      setRecording(true);
    } catch (e) {
      setCountdown(0);
      setError(e instanceof Error ? e.message : String(e));
    }
  };
  const stopRec = () => {
    recRef.current?.stop();
    setRecording(false);
  };

  const run = async () => {
    if (!userId) {
      setError(t.signIn);
      return;
    }
    if (busy || recording || countdown) return;
    const url = singleVideoLink(link);
    if (tab === "youtube" && !url) {
      setError(copy.invalid);
      return;
    }
    if (tab !== "youtube" && !file) {
      setError(t.need);
      return;
    }
    setNeedsKey(false);
    setBusy(true);
    setError("");
    setNotice("");
    setPct(0);
    setAudioSkipped(false);
    const finished = () => {
      void client.invalidateQueries({ queryKey: ["mining-jobs", userId] });
      onCreated?.();
    };
    try {
      const dest = await destination(userId);
      if (tab === "youtube" && url) {
        const category = getCreationCategory();
        const jobs = await submitVideo({
          data: {
            ...dest,
            url,
            assessment: defaultAssessmentFor(category),
            category,
            publishToFeed: false,
          },
        });
        setNotice(jobs.length ? copy.queued : copy.exists);
        setLink("");
        finished();
        return;
      }
      if (!file) return;
      setStage("upload");
      const meta = await inspectVideoFile(file).catch(() => null);
      await runNativeUpload({
        file,
        userId,
        ...dest,
        title: title.trim() || file.name.slice(0, 200),
        sourceType,
        category: getCreationCategory(),
        language: lang,
        durationSec: meta?.durationSeconds ?? info?.duration ?? 0,
        thumbnail: meta?.thumbnailBlob ?? null,
        startMining,
        reportError,
        onUploadProgress: setPct,
        onExtractProgress: (progress) => {
          if (progress.audioSkipped) setAudioSkipped(true);
          setStage((s) => (s === "mine" ? s : "extract"));
          if (progress.stage === "audio") setPct(0);
        },
        onMinePart: () => setStage("mine"),
        onMineProgress: setPct,
        onAudioSkipped: () => setAudioSkipped(true),
      });
      setStage("done");
      finished();
    } catch (e) {
      if (e instanceof Error && miningErrorCode(e.message) === "no key") setNeedsKey(true);
      else setError(copy.error);
      setStage("idle");
    } finally {
      setBusy(false);
    }
  };

  const field =
    "mt-1 w-full rounded-lg border border-border bg-background px-2.5 py-2 text-base sm:text-sm text-foreground outline-none focus:border-primary/60";
  const tabs: [WizTab, string][] = [
    ["youtube", "YouTube"],
    ["upload", t.upload],
    ["record", t.record],
  ];
  const personaProjects = projects.filter((p) => p.personaId === personaId);

  return (
    <section className="mb-6 rounded-xl border border-border bg-card p-4 sm:p-5">
      <div className="flex gap-1 rounded-xl bg-muted p-1">
        {tabs.map(([id, label]) => (
          <button
            key={id}
            type="button"
            disabled={busy || recording || countdown > 0}
            onClick={() => {
              if (id === "youtube" && onYoutubeSelect) {
                onYoutubeSelect();
                return;
              }
              if (tab !== id) {
                setFile(null);
                setReplay(null);
                setTitle("");
                setStage("idle");
                setAudioSkipped(false);
              }
              setTab(id);
              setError("");
              setNotice("");
            }}
            className={`flex-1 rounded-lg px-2 py-2 text-xs sm:text-sm ${tab === id ? "bg-card text-foreground shadow-sm" : "text-muted-foreground"}`}
          >
            {label}
          </button>
        ))}
      </div>

      {tab === "youtube" ? (
        <label className="mt-5 flex items-center gap-2 rounded-xl border bg-background px-3 focus-within:border-primary">
          <Link2 size={18} className="shrink-0 text-muted-foreground" />
          <input
            className="h-12 w-full min-w-0 bg-transparent text-base outline-none"
            aria-label={copy.url}
            placeholder={copy.url}
            inputMode="url"
            autoCapitalize="none"
            autoComplete="off"
            value={link}
            disabled={busy}
            onChange={(e) => {
              setLink(e.target.value);
              setNotice("");
              setError("");
            }}
            onKeyDown={(e) => {
              if (e.key === "Enter" && !e.nativeEvent.isComposing) void run();
            }}
          />
        </label>
      ) : (
        <>
          <p className="mt-3 text-sm text-muted-foreground">
            {pickCopy(VIDEO_PRIVACY, lang).native}
          </p>
          {tab === "upload" && (
            <label
              onDragOver={(e) => {
                e.preventDefault();
                setDrag(true);
              }}
              onDragLeave={() => setDrag(false)}
              onDrop={(e) => {
                e.preventDefault();
                setDrag(false);
                const f = e.dataTransfer.files?.[0];
                if (f) void accept(f, "native_upload");
              }}
              className={`mt-4 flex cursor-pointer flex-col items-center gap-2 rounded-xl border-2 border-dashed p-6 text-center ${drag ? "border-primary bg-primary/5" : "border-border"} ${busy ? "pointer-events-none opacity-50" : ""}`}
            >
              <Upload className="h-6 w-6 text-primary" />
              <span className="text-sm text-foreground">{t.drop}</span>
              <span className="text-xs text-muted-foreground">{t.limits}</span>
              <input
                type="file"
                accept=".mp4,.mov,.webm,video/mp4,video/quicktime,video/webm"
                className="hidden"
                onChange={(e) => {
                  const f = e.target.files?.[0];
                  if (f) void accept(f, "native_upload");
                }}
              />
            </label>
          )}

          {tab === "record" && (
            <div className="mt-4 space-y-3">
              <div className="flex gap-2">
                {(["camera", "screen"] as const).map((s) => (
                  <button
                    key={s}
                    type="button"
                    disabled={recording || busy}
                    onClick={() => setRecSrc(s)}
                    className={`inline-flex items-center gap-1.5 rounded-lg border px-3 py-1.5 text-xs ${recSrc === s ? "border-primary text-primary" : "border-border text-muted-foreground"}`}
                  >
                    {s === "camera" ? (
                      <Camera className="h-3.5 w-3.5" />
                    ) : (
                      <Monitor className="h-3.5 w-3.5" />
                    )}{" "}
                    {s === "camera" ? t.camera : t.screen}
                  </button>
                ))}
              </div>
              <div className="relative aspect-video overflow-hidden rounded-lg bg-muted">
                {replay && !recording && countdown === 0 ? (
                  <video
                    src={replay}
                    controls
                    playsInline
                    className="h-full w-full object-contain"
                  />
                ) : (
                  <video ref={live} muted playsInline className="h-full w-full object-cover" />
                )}
                {countdown > 0 && (
                  <span className="absolute inset-0 flex items-center justify-center text-5xl font-bold text-foreground">
                    {countdown}
                  </span>
                )}
                {recording && (
                  <span className="absolute left-2 top-2 rounded-full bg-destructive px-2 py-0.5 text-xs text-destructive-foreground">
                    ● {fmt(elapsed)}
                  </span>
                )}
              </div>
              {recording ? (
                <button
                  type="button"
                  onClick={stopRec}
                  className="inline-flex items-center gap-2 rounded-xl border border-destructive px-3 py-2 text-sm text-destructive"
                >
                  <Square className="h-4 w-4" /> {t.stop}
                </button>
              ) : (
                <button
                  type="button"
                  disabled={busy || countdown > 0}
                  onClick={() => void startRec()}
                  className="inline-flex items-center gap-2 rounded-xl border border-border px-3 py-2 text-sm text-foreground hover:bg-muted disabled:opacity-50"
                >
                  <Camera className="h-4 w-4" /> {replay ? t.again : t.start}
                </button>
              )}
            </div>
          )}

          {file && !recording && (
            <div className="mt-4 space-y-3">
              <div className="flex gap-3">
                {info?.poster && (
                  <img
                    src={info.poster}
                    alt=""
                    className="h-16 w-28 shrink-0 rounded-lg object-cover"
                  />
                )}
                <div className="text-xs text-muted-foreground">
                  <p className="text-sm text-foreground">{file.name}</p>
                  <p>
                    {(file.size / 1_048_576).toFixed(1)} MB{info ? ` · ${fmt(info.duration)}` : ""}
                  </p>
                </div>
              </div>
            </div>
          )}

          {stage !== "idle" && (
            <div className="mt-4 space-y-2">
              <NativeMiningPills lang={lang} stage={stage} />
              <div className="h-2 overflow-hidden rounded-full bg-muted">
                <div
                  className="h-full bg-primary transition-all"
                  style={{ width: `${stage === "done" ? 100 : pct}%` }}
                />
              </div>
              {busy && <p className="text-xs text-muted-foreground">{t.keep}</p>}
            </div>
          )}
        </>
      )}
      <details
        className="mt-4 text-sm text-muted-foreground"
        onToggle={(e) => {
          if (e.currentTarget.open) void choices().catch(() => setError(copy.error));
        }}
      >
        <summary className="cursor-pointer py-2">{copy.advanced}</summary>
        <div className="grid gap-3 sm:grid-cols-2">
          <label className="block text-xs text-muted-foreground">
            {t.persona}
            <select
              value={personaId}
              disabled={busy}
              onChange={(e) => {
                setPersonaId(e.target.value);
                setProjectId("");
              }}
              className={field}
            >
              <option value="">{copy.auto}</option>
              {personas.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.name}
                </option>
              ))}
            </select>
          </label>
          <label className="block text-xs text-muted-foreground">
            {t.project}
            <select
              value={projectId}
              disabled={busy || !personaId}
              onChange={(e) => setProjectId(e.target.value)}
              className={field}
            >
              <option value="">{copy.auto}</option>
              {personaProjects.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.name}
                </option>
              ))}
            </select>
          </label>
        </div>
        {tab !== "youtube" && (
          <label className="mt-3 block text-xs text-muted-foreground">
            {t.title}
            <input
              value={title}
              disabled={busy}
              onChange={(e) => setTitle(e.target.value.slice(0, 200))}
              className={field}
            />
          </label>
        )}
        {onAdvanced && (
          <button
            type="button"
            disabled={busy || recording || countdown > 0}
            onClick={onAdvanced}
            className="mt-2 min-h-11 text-sm underline underline-offset-4"
          >
            {advancedLabel}
          </button>
        )}
      </details>
      <button
        type="button"
        disabled={
          busy ||
          recording ||
          countdown > 0 ||
          (tab === "youtube" ? !link.trim() : !file || stage === "done")
        }
        onClick={() => void run()}
        className="mt-4 inline-flex min-h-12 w-full items-center justify-center gap-2 rounded-xl bg-primary px-4 text-sm font-semibold text-primary-foreground disabled:opacity-50"
      >
        {busy && <Loader2 className="h-4 w-4 animate-spin" />}
        {copy.create}
      </button>
      {needsKey && (
        <Link to="/keys" role="alert" className="mt-3 block text-sm underline">
          {pickCopy(
            {
              en: "Add a mining key in API Manager",
              mn: "API удирдлагаас олборлолтын түлхүүр нэмнэ үү",
              ko: "API 관리에서 마이닝 키를 추가하세요",
            },
            lang,
          )}
        </Link>
      )}
      {notice && (
        <p role="status" className="mt-3 text-sm">
          {notice}
        </p>
      )}
      {audioSkipped && (
        <p role="alert" className="mt-3 text-sm text-warn">
          {pickCopy(AUDIO_SKIPPED_WARNING, lang)}
        </p>
      )}
      {error && (
        <p role="alert" className="mt-3 text-sm text-destructive">
          {error}
        </p>
      )}
    </section>
  );
}
