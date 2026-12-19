import { createFileRoute, Link } from "@tanstack/react-router";
import { useEffect, useRef, useState } from "react";
import { CheckCircle2, Download, Loader2, TriangleAlert } from "lucide-react";

import { Button } from "@/components/ui/button";
import { useAuth } from "@/hooks/use-auth";
import { apiFetch } from "@/lib/api-fetch";
import {
  BACKUP_BUCKETS,
  BACKUP_EXCLUDED,
  BACKUP_LINK_SECONDS,
  BACKUP_START_PAGE,
  BACKUP_TABLES,
  nextPageLimit,
  tableComplete,
} from "@/lib/backup-export";
import { pickCopy, useLang } from "@/lib/i18n";

const COPY = {
  en: {
    title: "Export all mined data",
    intro:
      "Downloads one JSON backup of everything saved under your account: videos, transcripts, mined knowledge, Minds and their versions, projects, chats and links to your stored files. Nothing is changed or deleted.",
    note: "API keys, connection secrets and payment details are left out. Stored files are included as download links that work for 7 days.",
    start: "Export all mined data",
    cancel: "Cancel",
    working: "Exporting — keep this tab open",
    files: "Stored files",
    rows: "rows",
    done: "Backup is ready",
    download: "Download backup file",
    again: "Export again",
    failed: "The export stopped before it finished, so no file was made.",
    mismatch:
      "These tables changed while exporting and may not be complete. Run the export again when mining is idle:",
    signin: "Sign in to export your data.",
    signinCta: "Sign in",
    size: "File size",
  },
  mn: {
    title: "Бүх олборлосон өгөгдлийг татах",
    intro:
      "Таны бүртгэл дээр хадгалагдсан бүх зүйлийг нэг JSON нөөц файл болгон татна: бичлэг, транскрипт, олборлосон мэдлэг, Mind болон хувилбарууд, төслүүд, чат, хадгалсан файлуудын холбоос. Юу ч өөрчлөгдөхгүй, устахгүй.",
    note: "API түлхүүр, холболтын нууц үг, төлбөрийн мэдээлэл орохгүй. Хадгалсан файлууд 7 хоног ажиллах татах холбоосоор орно.",
    start: "Бүх олборлосон өгөгдлийг татах",
    cancel: "Болих",
    working: "Татаж байна — энэ табыг нээлттэй байлгана уу",
    files: "Хадгалсан файлууд",
    rows: "мөр",
    done: "Нөөц файл бэлэн боллоо",
    download: "Нөөц файлыг татах",
    again: "Дахин татах",
    failed: "Экспорт дуусахаас өмнө зогссон тул файл үүсээгүй.",
    mismatch:
      "Эдгээр хүснэгт экспортын үеэр өөрчлөгдсөн тул бүрэн биш байж магадгүй. Майнинг зогссон үед дахин татна уу:",
    signin: "Өгөгдлөө татахын тулд нэвтэрнэ үү.",
    signinCta: "Нэвтрэх",
    size: "Файлын хэмжээ",
  },
  ko: {
    title: "채굴한 모든 데이터 내보내기",
    intro:
      "내 계정에 저장된 모든 것을 하나의 JSON 백업 파일로 받습니다: 영상, 자막, 채굴한 지식, 마인드와 버전, 프로젝트, 채팅, 저장된 파일 링크. 아무것도 변경되거나 삭제되지 않습니다.",
    note: "API 키, 연결 비밀값, 결제 정보는 제외됩니다. 저장된 파일은 7일간 유효한 다운로드 링크로 포함됩니다.",
    start: "채굴한 모든 데이터 내보내기",
    cancel: "취소",
    working: "내보내는 중 — 이 탭을 열어 두세요",
    files: "저장된 파일",
    rows: "행",
    done: "백업이 준비되었습니다",
    download: "백업 파일 다운로드",
    again: "다시 내보내기",
    failed: "내보내기가 완료되기 전에 중단되어 파일이 만들어지지 않았습니다.",
    mismatch:
      "내보내는 동안 변경되어 완전하지 않을 수 있는 테이블입니다. 마이닝이 멈춘 뒤 다시 내보내세요:",
    signin: "데이터를 내보내려면 로그인하세요.",
    signinCta: "로그인",
    size: "파일 크기",
  },
} as const;

export const Route = createFileRoute("/export-backup")({
  head: () => ({
    meta: [
      { title: "Export backup — Evermind" },
      { name: "description", content: "Download a backup of your own Evermind data." },
      { name: "robots", content: "noindex" },
    ],
  }),
  component: ExportBackupPage,
});

type Progress = Record<
  string,
  { expected: number; exported: number; state: "run" | "ok" | "warn" }
>;
type Result = { blob: Blob; name: string; warnings: string[] };

const wait = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

/** GET with retries; a failed request is retried before the export gives up. */
async function call(path: string, signal: AbortSignal): Promise<Response> {
  let lastError = "Request failed";
  for (let attempt = 0; attempt < 8; attempt += 1) {
    if (signal.aborted) throw new DOMException("Cancelled", "AbortError");
    try {
      const res = await apiFetch(path, {
        signal: AbortSignal.any([signal, AbortSignal.timeout(90_000)]),
      });
      if (res.ok) return res;
      lastError = `${res.status}`;
      if (res.status === 400 || res.status === 401 || res.status === 403) break;
    } catch (err) {
      if (signal.aborted) throw err;
      lastError = err instanceof Error ? err.message : lastError;
    }
    await wait(Math.min(15_000, 1500 * (attempt + 1)));
  }
  throw new Error(lastError);
}

function downloadBlob(blob: Blob, name: string) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = name;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 60_000);
}

function formatSize(bytes: number) {
  return bytes > 1_048_576
    ? `${(bytes / 1_048_576).toFixed(1)} MB`
    : `${Math.ceil(bytes / 1024)} KB`;
}

function ExportBackupPage() {
  const { lang } = useLang();
  const t = pickCopy(COPY, lang);
  const { userId, isAuthenticated, loading } = useAuth();
  const [running, setRunning] = useState(false);
  const [progress, setProgress] = useState<Progress>({});
  const [fileCount, setFileCount] = useState<number | null>(null);
  const [bytes, setBytes] = useState(0);
  const [error, setError] = useState("");
  const [result, setResult] = useState<Result | null>(null);
  const abort = useRef<AbortController | null>(null);

  useEffect(() => () => abort.current?.abort(), []);

  async function run() {
    if (!userId || running) return;
    const controller = new AbortController();
    abort.current = controller;
    const signal = controller.signal;
    setRunning(true);
    setError("");
    setResult(null);
    setProgress({});
    setFileCount(null);
    setBytes(0);

    // Each piece becomes a Blob straight away so the page never holds the
    // whole backup as one string.
    const parts: Blob[] = [];
    let total = 0;
    const push = (text: string) => {
      const part = new Blob([text]);
      parts.push(part);
      total += part.size;
      setBytes(total);
    };
    const count = async (table: string) => {
      const res = await call(`/api/export-backup?op=count&table=${table}`, signal);
      return ((await res.json()) as { count: number }).count;
    };

    try {
      const exportedAt = new Date();
      push(
        `{"format":"evermind-backup","version":1,"exported_at":${JSON.stringify(exportedAt.toISOString())},"user_id":${JSON.stringify(userId)},"tables":{`,
      );
      const summary: Record<
        string,
        { count_before: number; exported: number; count_after: number; complete: boolean }
      > = {};
      const warnings: string[] = [];

      for (const [index, spec] of BACKUP_TABLES.entries()) {
        const name = spec.table;
        const before = await count(name);
        setProgress((p) => ({ ...p, [name]: { expected: before, exported: 0, state: "run" } }));
        push(`${index ? "," : ""}${JSON.stringify(name)}:[`);

        let after = "";
        let limit = BACKUP_START_PAGE;
        let exported = 0;
        // Read until a page comes back empty: a short page is not the end,
        // because the server may cap pages below the size asked for.
        for (;;) {
          const query = `/api/export-backup?op=rows&table=${name}&limit=${limit}${after ? `&after=${after}` : ""}`;
          let res: Response;
          try {
            res = await call(query, signal);
          } catch (err) {
            if (signal.aborted || limit === 1) throw err;
            limit = Math.max(1, Math.floor(limit / 4));
            continue;
          }
          const rows = Number(res.headers.get("X-Backup-Rows"));
          const next = res.headers.get("X-Backup-Next") ?? "";
          const text = await res.text();
          if (!Number.isInteger(rows) || !text.startsWith("[") || !text.endsWith("]")) {
            throw new Error(`Unexpected reply for ${name}`);
          }
          if (rows === 0) break;
          if (!next || next === after) throw new Error(`No progress reading ${name}`);
          push(`${exported ? "," : ""}${text.slice(1, -1)}`);
          exported += rows;
          after = next;
          limit = nextPageLimit(limit, text.length);
          const soFar = exported;
          setProgress((p) => ({
            ...p,
            [name]: { expected: Math.max(before, soFar), exported: soFar, state: "run" },
          }));
        }
        push("]");

        const afterCount = await count(name);
        const complete = tableComplete(exported, before, afterCount);
        if (!complete) warnings.push(name);
        summary[name] = { count_before: before, exported, count_after: afterCount, complete };
        setProgress((p) => ({
          ...p,
          [name]: { expected: afterCount, exported, state: complete ? "ok" : "warn" },
        }));
      }

      if (warnings.length > 0) throw new Error(`${t.mismatch} ${warnings.join(", ")}`);

      push(`},"storage_files":[`);
      let files = 0;
      for (const bucket of BACKUP_BUCKETS) {
        const res = await call(`/api/export-backup?op=files&bucket=${bucket}`, signal);
        const list = ((await res.json()) as { files: unknown[] }).files;
        for (const file of list) {
          push(`${files ? "," : ""}${JSON.stringify(file)}`);
          files += 1;
        }
        setFileCount(files);
      }
      push(
        `],"summary":${JSON.stringify({
          tables: summary,
          storage_file_count: files,
          download_links_expire_at: new Date(
            exportedAt.getTime() + BACKUP_LINK_SECONDS * 1000,
          ).toISOString(),
          excluded_tables: BACKUP_EXCLUDED,
          incomplete_tables: warnings,
        })}}`,
      );

      const blob = new Blob(parts, { type: "application/json" });
      const name = `evermind-backup-${exportedAt.toISOString().slice(0, 19).replace(/[:T]/g, "-")}.json`;
      setResult({ blob, name, warnings });
      downloadBlob(blob, name);
    } catch (err) {
      if (!signal.aborted) setError(err instanceof Error ? err.message : "Unknown error");
    } finally {
      setRunning(false);
    }
  }

  return (
    <main className="mx-auto w-full max-w-xl px-4 py-10">
      <h1 className="text-xl font-semibold">{t.title}</h1>
      <p className="mt-2 text-sm text-muted-foreground">{t.intro}</p>
      <p className="mt-2 text-sm text-muted-foreground">{t.note}</p>

      {!loading && !isAuthenticated ? (
        <div className="mt-6 rounded-xl bg-card p-4 text-sm">
          <p>{t.signin}</p>
          <Button asChild className="mt-3">
            <Link to="/auth">{t.signinCta}</Link>
          </Button>
        </div>
      ) : (
        <div className="mt-6 flex flex-wrap items-center gap-2">
          {!running && (
            <Button onClick={() => void run()} disabled={loading || !userId}>
              <Download className="size-4" />
              {result ? t.again : t.start}
            </Button>
          )}
          {running && (
            <>
              <span className="flex items-center gap-2 text-sm">
                <Loader2 className="size-4 animate-spin" />
                {t.working}
              </span>
              <Button variant="outline" onClick={() => abort.current?.abort()}>
                {t.cancel}
              </Button>
            </>
          )}
        </div>
      )}

      {error && (
        <p
          role="alert"
          className="mt-4 flex items-start gap-2 rounded-xl bg-destructive/10 p-3 text-sm text-destructive"
        >
          <TriangleAlert className="mt-0.5 size-4 shrink-0" />
          <span>
            {t.failed} ({error})
          </span>
        </p>
      )}

      {result && (
        <div className="mt-4 rounded-xl bg-card p-4 text-sm">
          <p className="flex items-center gap-2 font-medium">
            <CheckCircle2 className="size-4 text-primary" />
            {t.done}
          </p>
          <p className="mt-1 text-muted-foreground">
            {t.size}: {formatSize(result.blob.size)}
          </p>
          {result.warnings.length > 0 && (
            <p className="mt-2 text-destructive">
              {t.mismatch} {result.warnings.join(", ")}
            </p>
          )}
          <Button className="mt-3" onClick={() => downloadBlob(result.blob, result.name)}>
            <Download className="size-4" />
            {t.download}
          </Button>
        </div>
      )}

      {Object.keys(progress).length > 0 && (
        <div className="mt-6 rounded-xl bg-card p-4">
          {running && (
            <p className="mb-2 text-xs text-muted-foreground">
              {t.size}: {formatSize(bytes)}
            </p>
          )}
          <ul className="space-y-1 text-sm">
            {Object.entries(progress).map(([name, row]) => (
              <li key={name} className="grid grid-cols-[minmax(0,1fr)_auto] gap-3">
                <span className="truncate">{name}</span>
                <span
                  className={
                    row.state === "warn" ? "text-destructive" : "tabular-nums text-muted-foreground"
                  }
                >
                  {row.exported} / {row.expected} {t.rows}
                </span>
              </li>
            ))}
            {fileCount !== null && (
              <li className="grid grid-cols-[minmax(0,1fr)_auto] gap-3">
                <span className="truncate">{t.files}</span>
                <span className="tabular-nums text-muted-foreground">{fileCount}</span>
              </li>
            )}
          </ul>
        </div>
      )}
    </main>
  );
}
