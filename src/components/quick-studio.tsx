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
    <main className="min-h-screen min-w-0 bg-background text-foreground">
      <header className="workspace-bar flex items-center justify-between gap-3">
        <h1 className="text-base font-semibold">{t.title}</h1>
        <Link
          to="/vaults"
          className="inline-flex min-h-11 items-center rounded-xl border border-border px-3 text-sm font-medium hover:bg-muted"
        >
          {t.library}
        </Link>
      </header>
      <div className="mx-auto min-w-0 max-w-2xl px-3 pb-36 pt-5 sm:px-5 lg:max-w-none lg:p-0">
        {loading ? (
          <div className="h-48 animate-pulse rounded-xl bg-muted" />
        ) : userId ? (
          <div className="lg:grid lg:min-h-[calc(100vh-64px)] lg:grid-cols-[minmax(0,1fr)_minmax(320px,32%)]">
            <section className="mx-auto w-full min-w-0 max-w-3xl lg:p-5">
              <p className="mb-5 text-sm text-muted-foreground">{t.hint}</p>
              <ContentCreateWizard
                key={userId}
                lang={lang}
                onCreated={() => setOpen(true)}
                advancedLabel={t.advanced}
                onAdvanced={onAdvanced}
              />
            </section>
            <aside className="min-w-0 lg:border-l lg:border-border lg:bg-muted lg:p-3">
              <details
                id="progress"
                open={open}
                onToggle={(e) => setOpen(e.currentTarget.open)}
                className="group rounded-xl border border-border bg-card"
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
            </aside>
          </div>
        ) : (
          <SignInPrompt next="/creator" message={t.sign} />
        )}
      </div>
    </main>
  );
}
