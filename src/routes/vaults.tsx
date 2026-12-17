import { GuestCard } from "@/components/guest-card";
import { useAuth } from "@/hooks/use-auth";
import { useState } from "react";
import { ArrowRight } from "lucide-react";
import { Link, createFileRoute } from "@tanstack/react-router";
import { SavedMinds } from "@/components/saved-minds";
import { VaultHub, type VaultPersonaSelection } from "@/components/vault-hub";
import { CreatorProfileEditor } from "@/components/creator-profile-editor";

import { pickCopy, useLang } from "@/lib/i18n";

const COPY = {
  en: {
    title: "My Vaults",
    subtitle:
      "Personas, projects, mined content, Core Brain, monetization and reviews — one ecosystem.",
    liveMining: "Live mining progress",
    continueStudio: "Continue to Creator Studio",
  },
  mn: {
    title: "Миний Vault-ууд",
    subtitle: "Персона, төсөл, олборлосон контент, Core Brain, орлого ба үнэлгээ — нэг экосистем.",
    liveMining: "Шууд майнингийн явц",
    continueStudio: "Бүтээгчийн студи рүү үргэлжлүүлэх",
  },
  ko: {
    title: "내 볼트",
    subtitle: "페르소나, 프로젝트, 마이닝된 콘텐츠, Core Brain, 수익화 및 리뷰 — 하나의 생태계.",
    liveMining: "실시간 마이닝 진행",
    continueStudio: "크리에이터 스튜디오로 이동",
  },
} as const;

export const Route = createFileRoute("/vaults")({
  validateSearch: (search: Record<string, unknown>): { tab?: "saved"; create?: "persona" } =>
    search["tab"] === "saved" ? { tab: "saved" } : search["create"] === "persona" ? { create: "persona" } : {},
  head: () => ({
    meta: [
      { title: "My Mind Vaults — Evermind" },
      {
        name: "description",
        content:
          "Manage your isolated Mind Vaults — each one keeps its own core brain, tone and logic.",
      },
      { property: "og:title", content: "My Mind Vaults — Evermind" },
      { property: "og:description", content: "Manage your isolated AI Mind Vaults in Evermind." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: VaultsPage,
});

function VaultsPage() {
  const search = Route.useSearch();
  const { lang } = useLang();
  const c = pickCopy(COPY, lang);
  // The persona opened in the hub also scopes everything below it (Saved Minds),
  // so entering CTS only ever shows CTS material — never another persona's.
  const [persona, setPersona] = useState<VaultPersonaSelection>(null);
  const { isAuthenticated, loading } = useAuth();
  if (!loading && !isAuthenticated) {
    return <main className="min-h-screen pb-28 lg:pb-12"><GuestCard page="vaults" description={c.subtitle} /></main>;
  }
  return (
    <div className="min-h-screen bg-background pb-28 lg:pb-12 text-foreground">
      <div className="mx-auto max-w-5xl px-4 py-8">
        <h1 className="text-2xl font-semibold tracking-tight">{c.title}</h1>
        <p className="mb-3 mt-1 text-sm text-muted-foreground">{c.subtitle}</p>
        {search.tab === "saved" ? <SavedMinds lang={lang} /> : <>
        <Link
          to="/mining"
          className="mb-6 inline-flex items-center gap-1.5 rounded-lg border border-border px-3 py-1.5 text-xs font-medium text-muted-foreground transition-colors hover:bg-muted hover:text-foreground"
        >
          <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-primary" />
          {c.liveMining}
        </Link>

        <VaultHub
          startCreating={search.create === "persona"}
          lang={lang}
          selected={persona}
          onSelect={setPersona}
        />
        <div className="mt-8 space-y-6 border-t border-border pt-6">
          <CreatorProfileEditor personaId={persona?.id ?? null} lang={lang} />
          <SavedMinds lang={lang} forcedPersona={persona ?? undefined} />
        </div>
        </>}
        <div className="mt-6 flex justify-end">
          <Link
            to="/creator"
            className="inline-flex items-center gap-2 rounded-lg bg-primary px-4 py-2.5 text-sm font-semibold text-primary-foreground transition-colors hover:bg-primary/90"
          >
            {c.continueStudio}
            <ArrowRight className="h-4 w-4" />
          </Link>
        </div>
      </div>
    </div>
  );
}
