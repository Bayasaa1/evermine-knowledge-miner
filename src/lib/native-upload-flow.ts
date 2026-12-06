import { apiFetch } from "./api-fetch";
import { uploadNativeVideoToStorage } from "./mine-file";
import { extractParts, type ExtractProgress, type PartWindow } from "./video-extract";
import type { CreationCategory } from "./creation-category";
import type { Lang } from "./i18n";

type MiningInput = {
  personaId: string; projectId: string; storagePath: string; thumbnailPath: string | null;
  title: string; durationSec: number; sourceType: "native_upload" | "camera_record";
  category: CreationCategory; language: Lang;
};
type UploadOptions = Omit<MiningInput, "storagePath" | "thumbnailPath"> & {
  file: File; userId: string; thumbnail: Blob | null;
  startMining: (input: { data: MiningInput }) => Promise<{ jobId: string; plan: PartWindow[] }>;
  reportError: (input: { data: { jobId: string; message: string } }) => Promise<unknown>;
  onUploadProgress: (percent: number) => void;
  onExtractProgress: (progress: ExtractProgress) => void;
  onMinePart: (index: number, total: number) => void;
  onMineProgress: (percent: number) => void;
  onAudioSkipped: () => void;
};
const defaults = {
  upload: uploadNativeVideoToStorage,
  extract: extractParts,
  request: apiFetch,
  wait: (ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms)),
};

/** Shared browser flow; authenticated job functions retain ownership and lease checks. */
export async function runNativeUpload(options: UploadOptions, deps = defaults): Promise<void> {
  let jobId: string | null = null;
  try {
    const { storagePath, thumbnailPath } = await deps.upload(options.file, options.thumbnail, options.userId, options.projectId, options.onUploadProgress);
    const job = await options.startMining({ data: {
      personaId: options.personaId, projectId: options.projectId, storagePath, thumbnailPath,
      title: options.title, durationSec: options.durationSec, sourceType: options.sourceType,
      category: options.category, language: options.language,
    } });
    jobId = job.jobId;
    let warned = false;
    for await (const part of deps.extract(options.file, options.onExtractProgress, job.plan)) {
      if (part.audioSkipped && !warned) { warned = true; options.onAudioSkipped(); }
      options.onMinePart(part.index, job.plan.length);
      for (let attempt = 1; ; attempt++) {
        const res = await deps.request("/api/native-mine", {
          method: "POST", headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ jobId, index: part.index, frames: part.frames, audioWav: part.audioWav, thumbnailPath, durationSec: options.durationSec, sourceType: options.sourceType }),
        });
        const out = (await res.json().catch(() => ({}))) as { error?: string };
        if (res.ok) break;
        if (attempt >= 3 || res.status === 404 || res.status === 409) throw new Error(out.error ?? `HTTP ${res.status}`);
        await deps.wait(15_000 * attempt);
      }
      options.onMineProgress(Math.round(((part.index + 1) / job.plan.length) * 100));
    }
  } catch (error) {
    if (jobId) await options.reportError({ data: { jobId, message: (error instanceof Error ? error.message : String(error)).slice(0, 500) } }).catch(() => {});
    throw error;
  }
}

export const AUDIO_SKIPPED_WARNING = {
  en: "Audio could not be decoded. Mining continues with images only; speech and subtitles may be missing.",
  mn: "Дууг уншиж чадсангүй. Зөвхөн дүрсээр олборлолт үргэлжилнэ; яриа болон хадмал дутуу байж болно.",
  ko: "오디오를 읽지 못했습니다. 영상 장면만으로 마이닝을 계속하며 음성과 자막이 누락될 수 있습니다.",
};