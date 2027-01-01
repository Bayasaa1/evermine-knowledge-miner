import { useState, useEffect } from "react";
import { Link } from "@tanstack/react-router";
import { ChevronDown } from "lucide-react";
import { useAuth } from "@/hooks/use-auth";
import { pickCopy, useLang } from "@/lib/i18n";
import { ContentCreateWizard } from "./create-wizard";
import { MiningMonitor } from "./mining-monitor";
import { SignInPrompt } from "./sign-in-prompt";

export function QuickStudio({
  progress,
  onAdvanced,
}: {
  progress: boolean;
  onAdvanced: () => void;
}) {
  const { lang } = useLang();
  const { userId, loading } = useAuth();
  const [open, setOpen] = useState(progress);
  useEffect(() => {
    if (progress) setOpen(true);
  }, [progress]);
  const t = pickCopy(
    {
      mn: {
        title: "Бүтээх",
        hint: "Видеогоо өгөөд Бүтээх дарна уу. Нийтлэх хүртэл зөвхөн танд харагдана.",
        queue: "Явц ба үр дүн",
        advanced: "Дэлгэрэнгүй студи",
        sign: "Видео оруулахын тулд нэвтэрнэ үү.",
        library: "Миний бүтээлүүд",
      },
      en: {
        title: "Create",
        hint: "Add a video and press Create. It stays private until you publish.",
        queue: "Progress & results",
        advanced: "Advanced studio",
        sign: "Sign in to create a Mind.",
        library: "My content",
      },
      ko: {
        title: "만들기",
        hint: "영상을 추가하고 만들기를 누르세요. 게시 전까지 비공개로 유지됩니다.",
        queue: "진행 상황 및 결과",
        advanced: "고급 스튜디오",
        sign: "로그인하여 시작하세요.",
        library: "내 콘텐츠",
      },
    },
    lang,
  );
  return (
    <main className="mx-auto w-full max-w-2xl px-4 pb-36 pt-[max(2rem,env(safe-area-inset-top))] sm:pt-16">
      <header className="mb-6 flex items-center justify-between gap-3">
        <h1 className="text-3xl font-semibold tracking-tight">{t.title}</h1>
        <Link
          to="/vaults"
          className="text-sm font-medium text-muted-foreground hover:text-foreground"
        >
          {t.library}
        </Link>
      </header>
      {loading ? (
        <div className="h-48 animate-pulse rounded-xl bg-muted" />
      ) : userId ? (
        <>
          <p className="mb-5 text-sm text-muted-foreground">{t.hint}</p>
          <ContentCreateWizard
            key={userId}
            lang={lang}
            onCreated={() => setOpen(true)}
            advancedLabel={t.advanced}
            onAdvanced={onAdvanced}
          />
          <details
            id="progress"
            open={open}
            onToggle={(e) => setOpen(e.currentTarget.open)}
            className="group rounded-xl border border-border"
          >
            <summary className="flex min-h-12 cursor-pointer list-none items-center justify-between px-4 text-sm font-medium">
              {t.queue}
              <ChevronDown size={16} className="group-open:rotate-180" />
            </summary>
            {open && (
              <div className="min-w-0 px-3 pb-4">
                <MiningMonitor lang={lang} />
              </div>
            )}
          </details>
        </>
      ) : (
        <SignInPrompt next="/creator" message={t.sign} />
      )}
    </main>
  );
}
