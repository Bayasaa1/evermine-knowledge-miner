import { SignInPrompt } from "@/components/sign-in-prompt";
import { createFileRoute } from "@tanstack/react-router";

import { MiningMonitor } from "@/components/mining-monitor";
import { ContentCreateWizard } from "@/components/create-wizard";
import { useAuth } from "@/hooks/use-auth";
import { pickCopy, useLang } from "@/lib/i18n";

export const Route = createFileRoute("/mining")({
  head: () => ({
    meta: [
      { title: "Live Mining Progress — Evermind" },
      {
        name: "description",
        content:
          "Watch every Evermind mining job in real time. Mining runs in the background, so checkpoints keep saving even after you close the app.",
      },
      { property: "og:title", content: "Live Mining Progress — Evermind" },
      {
        property: "og:description",
        content: "Real-time progress for background mining jobs in Evermind.",
      },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: MiningPage,
});

function MiningPage() {
  const { lang } = useLang();
  const { isAuthenticated, loading } = useAuth();
  return (
    <div className="min-h-screen bg-background pb-28 text-foreground">
      <div className="workspace-page mx-auto max-w-3xl px-4 py-8">
        <h1 className="sr-only">
          {lang === "mn"
            ? "Олборлолтын явц"
            : lang === "ko"
              ? "실시간 채굴 진행 상황"
              : "Live mining progress"}
        </h1>
        {loading ? null : isAuthenticated ? (
          <div className="lg:grid lg:grid-cols-[minmax(0,0.95fr)_minmax(0,1.05fr)] lg:items-start lg:gap-8 lg:[&>section]:min-w-0">
            <ContentCreateWizard lang={lang} />
            <MiningMonitor lang={lang} />
          </div>
        ) : (
          <SignInPrompt
            next="/mining"
            message={pickCopy({
              en: "Sign in to upload videos and track your mining jobs.",
              mn: "Видео оруулах болон майнингийн явцаа харахын тулд нэвтэрнэ үү.",
              ko: "동영상을 업로드하고 마이닝 진행 상황을 확인하려면 로그인하세요.",
            }, lang)}
          />
        )}
      </div>
    </div>
  );
}
