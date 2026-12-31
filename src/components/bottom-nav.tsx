import { Link, useRouterState } from "@tanstack/react-router";
import { Brain, Pickaxe, Settings } from "lucide-react";
import { APP_NAV } from "@/lib/app-nav";

import { MiningStatusPill } from "@/components/mining-status-pill";
import { NotificationCenter } from "@/components/notification-center";
import { useChromeVisible } from "@/hooks/use-chrome-visible";
import { pickCopy, useLang, type Lang } from "@/lib/i18n";

const desktopLinks = [
  { to: "/vaults", icon: Brain, label: { en: "Minds", mn: "Mind сан", ko: "마인드" } },
  { to: "/mining", icon: Pickaxe, label: { en: "Mining", mn: "Олборлолт", ko: "마이닝" } },
  { to: "/settings", icon: Settings, label: { en: "Settings", mn: "Тохиргоо", ko: "설정" } },
] as const;

const COPY = {
  en: { navigation: "Main navigation", workspace: "Workspace" },
  mn: { navigation: "Үндсэн цэс", workspace: "Ажлын талбар" },
  ko: { navigation: "주 메뉴", workspace: "작업 공간" },
};

export function BottomNav({ lang }: { lang?: Lang }) {
  const { lang: activeLang } = useLang();
  const resolvedLang = lang ?? activeLang;
  const pathname = useRouterState({ select: (s) => s.location.pathname });
  const [home, search, chats, create, profile] = APP_NAV;
  // The dock follows manual feed visibility changes.
  const chrome = useChromeVisible();

  const cell = (
    item: (typeof APP_NAV)[number] | (typeof desktopLinks)[number],
    desktopOnly = false,
  ) => {
    const label = pickCopy(item.label, resolvedLang);
    const Icon = item.icon;
    const active = item.to === "/" ? pathname === "/" : pathname.startsWith(item.to);
    return (
      <Link
        key={item.to}
        to={item.to}
        aria-label={label}
        title={label}
        aria-current={active ? "page" : undefined}
        className={`${desktopOnly ? "hidden lg:flex" : "flex"} h-11 min-w-11 gap-2 px-2.5 py-1.5 lg:px-4 items-center justify-center rounded-full transition-colors ${
          active ? "bg-muted text-foreground" : "text-foreground/90 hover:text-foreground"
        }`}
      >
        <Icon className={`h-6 w-6 ${active ? "stroke-[2.6]" : "stroke-[2.2]"}`} />
        <span className="hidden lg:inline text-xs font-medium">{label}</span>
      </Link>
    );
  };

  return (
    <>
      {chrome && <MiningStatusPill lang={resolvedLang} />}
      <div
        data-home={pathname === "/"}
        inert={!chrome}
        data-feed-dock
        style={{ bottom: "calc(8px + env(safe-area-inset-bottom))" }}
        className={`pointer-events-none fixed inset-x-0 z-50 flex justify-center px-3 transition-opacity duration-500 ${
          chrome ? "opacity-100" : "opacity-0"
        }`}
      >
        <nav
          aria-label={pickCopy(COPY, resolvedLang).navigation}
          className={`${chrome ? "pointer-events-auto" : "pointer-events-none"} flex items-center gap-1 sm:gap-2 rounded-full border border-border bg-background/90 backdrop-blur-md px-2 sm:px-3 py-1.5 shadow-2xl`}
        >
          <div className="workspace-brand hidden lg:flex">
            <img src="/icon-192.png" alt="" width={38} height={38} />
            <span>Evermind</span>
          </div>
          {cell(home)}
          {cell(search)}
          {cell(chats)}
          {cell(create)}
          <NotificationCenter lang={resolvedLang} />
          <span className="hidden lg:inline workspace-section">
            {pickCopy(COPY, resolvedLang).workspace}
          </span>
          {cell(desktopLinks[0], true)}
          {cell(desktopLinks[1], true)}
          <span aria-hidden className="hidden lg:block lg:flex-1" />
          {cell(desktopLinks[2], true)}
          {cell(profile)}
        </nav>
      </div>
    </>
  );
}
