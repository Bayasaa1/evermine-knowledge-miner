import { useState } from "react";
import { Check, Code2, Copy, Download, ExternalLink, Eye, Lock, UserCheck } from "lucide-react";
import { toast } from "sonner";
import { apiFetch } from "@/lib/api-fetch";
import { Button } from "@/components/ui/button";
import { extractCodeBlocks, mergeProjectFiles, previewHtml, previewable } from "@/lib/web-build";
import { fieldsCsv, missingValues, parseFieldMap, type WebTask } from "@/lib/web-task";

type L = "en" | "mn" | "ko";
const tr = (lang: L, en: string, mn: string, ko: string) => (lang === "mn" ? mn : lang === "ko" ? ko : en);

/** Human-in-the-loop card: the app prepares, the person logs in and submits. */
export function WebTaskCard({ task, reply, lang }: { task: WebTask; reply: string; lang: L }) {
  const rows = parseFieldMap(reply);
  const [page, setPage] = useState<string>("");
  const [checking, setChecking] = useState(false);
  const inspect = async () => {
    setChecking(true);
    try {
      const response = await apiFetch("/api/diagnose-chat", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ action: "web_fetch", args: { url: task.url } }) });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error || "Website check failed");
      setPage(result.page ? result.page.title || task.host : tr(lang, "Page unavailable; login may be required.", "Хуудас унших боломжгүй; нэвтрэх шаардлагатай байж болно.", "페이지를 읽을 수 없습니다. 로그인이 필요할 수 있습니다."));
    } catch (error) { setPage(error instanceof Error ? error.message : String(error)); }
    finally { setChecking(false); }
  };
  const [done, setDone] = useState<Set<number>>(new Set());
  const mark = (i: number) => setDone((s) => new Set(s).add(i));
  const copy = async (i: number, v: string) => {
    try { await navigator.clipboard.writeText(v); mark(i); toast.success(tr(lang, "Copied", "Хуулагдлаа", "복사됨")); } catch { toast.error(tr(lang, "Copy failed", "Хуулж чадсангүй", "복사 실패")); }
  };
  const download = () => {
    const url = URL.createObjectURL(new Blob([fieldsCsv(rows)], { type: "text/csv" }));
    const a = document.createElement("a");
    a.href = url; a.download = `${task.host}-fields.csv`; a.click();
    URL.revokeObjectURL(url);
  };
  const missing = missingValues(rows);
  const step = "flex items-start gap-2 rounded-lg border border-border bg-background/60 p-2";
  return (
    <div className="mt-2 space-y-1.5 text-xs text-foreground">
      <p className="font-semibold">{tr(lang, "Web task", "Вэб ажил", "웹 작업")} · {task.host}</p>
      <div className={step}>
        <span className="font-medium">1.</span>
        <a href={task.url} target="_blank" rel="noopener noreferrer" className="flex items-center gap-1 text-primary underline">
          {tr(lang, "Open the site", "Сайтыг нээх", "사이트 열기")} <ExternalLink className="h-3 w-3" />
        </a>
      </div>
      <Button variant="ghost" size="sm" disabled={checking} onClick={() => void inspect()}><ExternalLink />{tr(lang, "Check website", "Вэбсайт шалгах", "웹사이트 확인")}</Button>
      {page && <p role="status" className="break-words text-muted-foreground">{page}</p>}
      <div className={step}>
        <span className="font-medium">2.</span>
        <Lock className="mt-0.5 h-3 w-3 shrink-0" />
        <span>{tr(lang, "You log in (password, OTP, e-sign token). The Mind never sees them.", "Та өөрөө нэвтэрнэ (нууц үг, OTP, тоон гарын үсэг). Mind эдгээрийг хэзээ ч харахгүй.", "로그인(비밀번호·OTP·전자서명)은 직접 하세요. Mind는 보지 않습니다.")}</span>
      </div>
      <div className={`${step} flex-col`}>
        <span className="font-medium">3. {tr(lang, "Paste each value", "Утга бүрийг буулгах", "값 붙여넣기")} ({done.size}/{rows.length})</span>
        {rows.length === 0 && <span className="text-muted-foreground">{tr(lang, "No field table in this answer — ask the Mind for a field map.", "Энэ хариунд талбарын хүснэгт алга — Mind-аас талбарын хүснэгт гаргуул.", "필드 표가 없습니다 — Mind에게 필드 맵을 요청하세요.")}</span>}
        {rows.map((r, i) => (
          <div key={i} className="flex w-full items-center gap-2">
            <span className="min-w-0 flex-1 truncate">{r.field}: <b className={r.value.includes("?") || !r.value ? "text-destructive" : ""}>{r.value || "?"}</b></span>
            <button type="button" onClick={() => void copy(i, r.value)} aria-label={`Copy ${r.field}`} className="rounded p-1 hover:bg-muted">
              {done.has(i) ? <Check className="h-3 w-3 text-primary" /> : <Copy className="h-3 w-3" />}
            </button>
          </div>
        ))}
        {missing > 0 && <span className="text-destructive">{tr(lang, `${missing} value(s) missing — fill them yourself.`, `${missing} утга дутуу — өөрөө бөглөнө үү.`, `${missing}개 값 누락 — 직접 입력하세요.`)}</span>}
      </div>
      {rows.length > 0 && (
        <div className={step}>
          <span className="font-medium">4.</span>
          <button type="button" onClick={download} className="flex items-center gap-1 text-primary underline">
            <Download className="h-3 w-3" /> {tr(lang, "Download file to attach", "Хавсаргах файл татах", "첨부 파일 다운로드")}
          </button>
        </div>
      )}
      <div className={step}>
        <span className="font-medium">5.</span>
        <UserCheck className="mt-0.5 h-3 w-3 shrink-0" />
        <span>{tr(lang, "Check everything and press Submit yourself. Nothing is sent automatically.", "Бүгдийг шалгаад Илгээх товчийг өөрөө дарна. Юу ч автоматаар илгээгдэхгүй.", "모두 확인 후 제출은 직접 누르세요. 자동 전송은 없습니다.")}</span>
      </div>
    </div>
  );
}

/** Live sandboxed preview + file downloads for code a Mind wrote. */
export function WebBuildPreview({ reply, lang, project }: { reply: string; lang: L; project?: string[] }) {
  const blocks = project && project.length > 1 ? mergeProjectFiles(project) : extractCodeBlocks(reply);
  const [zip, setZip] = useState<Blob | null>(null);
  const canPreview = previewable(blocks);
  const [tab, setTab] = useState<"preview" | "code" | null>(null);
  if (!blocks.length) return null;
  // Build the ZIP first, then a click saves it synchronously (browsers drop the click after a long wait).
  const prepare = async () => {
    try {
      const { zipSync, strToU8 } = await import("fflate");
      const files: Record<string, Uint8Array> = {};
      for (const b of blocks) files[b.file] = strToU8(b.code);
      setZip(new Blob([zipSync(files) as BlobPart], { type: "application/zip" }));
    } catch { toast.error(tr(lang, "Could not pack the project", "Төслийг багцалж чадсангүй", "프로젝트를 묶지 못했습니다")); }
  };
  const save = () => {
    if (!zip) return;
    const url = URL.createObjectURL(zip);
    const a = document.createElement("a");
    a.href = url; a.download = "evermind-project.zip"; document.body.appendChild(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 30_000);
  };
  return (
    <div className="mt-2 space-y-2 text-xs">
      <div className="flex flex-wrap gap-1.5">
        {canPreview && <Button size="sm" variant={tab === "preview" ? "default" : "outline"} onClick={() => setTab(tab === "preview" ? null : "preview")}><Eye />{tr(lang, "Live Preview", "Шууд харах", "라이브 미리보기")}</Button>}
        <Button size="sm" variant={tab === "code" ? "default" : "outline"} onClick={() => setTab(tab === "code" ? null : "code")}><Code2 />{tr(lang, "Files", "Файлууд", "파일")} ({blocks.length})</Button>
        {zip
          ? <Button size="sm" onClick={save}><Download />{tr(lang, "Save project ZIP", "Төслийн ZIP хадгалах", "프로젝트 ZIP 저장")}</Button>
          : <Button size="sm" variant="outline" onClick={() => void prepare()}><Download />{tr(lang, "Download project (.zip)", "Төслийг татах (.zip)", "프로젝트 다운로드 (.zip)")}</Button>}
      </div>
      {tab === "preview" && canPreview && (
        <iframe title="Live preview" sandbox="allow-scripts" srcDoc={previewHtml(blocks)} className="h-[480px] w-full rounded-lg border border-border bg-background" />
      )}
      {tab === "code" && <ul className="space-y-0.5 text-muted-foreground">{blocks.map((b) => <li key={b.file}>{b.file} · {b.code.split("\n").length} {tr(lang, "lines", "мөр", "줄")}</li>)}</ul>}
    </div>
  );
}
