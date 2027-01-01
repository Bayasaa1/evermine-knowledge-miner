import { Link, useRouterState } from "@tanstack/react-router";
import { Brain, Settings, Sparkles, Plug, PanelLeftClose, PanelLeftOpen } from "lucide-react";
import { AccountMenu } from "./account-menu";
import { useAuth } from "@/hooks/use-auth";
import { isCouncilFounderUser } from "@/lib/ai-council";
import { APP_NAV } from "@/lib/app-nav";

import { MiningAutoResume } from "@/components/mining-auto-resume";
import { MiningStatusPill } from "@/components/mining-status-pill";
import { NotificationCenter } from "@/components/notification-center";
import { useChromeVisible } from "@/hooks/use-chrome-visible";
import { pickCopy, useLang, type Lang } from "@/lib/i18n";

const desktopLinks = [
  { to: "/vaults", icon: Brain, label: { en: "Minds", mn: "Mind сан", ko: "마인드" } },
  { to: "/settings", icon: Settings, label: { en: "Settings", mn: "Тохиргоо", ko: "설정" } },
] as const;

const COPY = {
  en: { navigation: "Main navigation", workspace: "Workspace" },
  mn: { navigation: "Үндсэн цэс", workspace: "Ажлын талбар" },
  ko: { navigation: "주 메뉴", workspace: "작업 공간" },
};

export function WorkspaceNavigation({
  lang,
  compact,
  council,
  onToggle,
}: {
  lang?: Lang;
  compact: boolean;
  council: boolean;
  onToggle: () => void;
}) {
  const { user } = useAuth();
  const connectors = useRouterState({
    select: (s) =>
      s.location.pathname === "/settings" &&
      new URLSearchParams(s.location.searchStr).get("panel") === "connectors",
  });
  const { lang: activeLang } = useLang();
  const resolvedLang = lang ?? activeLang;
  const pathname = useRouterState({ select: (s) => s.location.pathname });
  const [home, search, chats, create, profile] = APP_NAV;
  // The dock follows manual feed visibility changes.
  const feedVisible = useChromeVisible();
  const chrome = pathname !== "/" || feedVisible;
  const toggleLabel = pickCopy(
    {
      en: compact ? "Expand navigation" : "Collapse navigation",
      mn: compact ? "Цэс дэлгэх" : "Цэс хураах",
      ko: compact ? "메뉴 펼치기" : "메뉴 접기",
    },
    resolvedLang,
  );
  const connectorLabel = pickCopy({ en: "Connectors", mn: "Холбогч", ko: "커넥터" }, resolvedLang);

  const cell = (
    item: (typeof APP_NAV)[number] | (typeof desktopLinks)[number],
    desktopOnly = false,
  ) => {
    const label = pickCopy(item.label, resolvedLang);
    const Icon = item.icon;
    const active =
      item.to === "/" ? pathname === "/" : pathname.startsWith(item.to) && !council && !connectors;
    return (
      <Link
        key={item.to}
        activeOptions={{ exact: true, includeSearch: true, explicitUndefined: true }}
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
      <MiningAutoResume />
      {chrome && !council && <MiningStatusPill lang={resolvedLang} />}
      <div
        data-compact={compact}
        data-council={council}
        data-home={pathname === "/"}
        inert={!chrome}
        data-feed-dock={council ? undefined : true}
        data-workspace-nav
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
            {!compact && <Link to="/">Evermind</Link>}
            <button
              type="button"
              onClick={onToggle}
              aria-expanded={!compact}
              aria-label={toggleLabel}
              title={toggleLabel}
              className="grid size-11 place-items-center rounded-lg text-muted-foreground hover:bg-muted hover:text-foreground"
            >
              {compact ? <PanelLeftOpen size={16} /> : <PanelLeftClose size={16} />}
            </button>
          </div>
          {cell(home)}
          {cell(search)}
          {cell(chats)}
          {cell(create)}
          {cell(desktopLinks[0], true)}
          {isCouncilFounderUser(user) && (
            <Link
              to="/chats/council"
              className="hidden lg:flex"
              title="AI Council"
              aria-label="AI Council"
              aria-current={council ? "page" : undefined}
            >
              <Sparkles />
              <span>AI Council</span>
            </Link>
          )}
          <Link
            to="/settings"
            search={{ panel: "connectors" }}
            title={connectorLabel}
            aria-label={connectorLabel}
            aria-current={connectors ? "page" : undefined}
            className="hidden lg:flex"
          >
            <Plug />
            <span>{connectorLabel}</span>
          </Link>
          <NotificationCenter lang={resolvedLang} />
          <span aria-hidden className="hidden lg:block lg:flex-1" />
          {cell(desktopLinks[1], true)}
          <div className="contents lg:hidden">{cell(profile)}</div>
          <div className="hidden shrink-0 border-t border-border pt-2 lg:block">
            <AccountMenu compact={compact} />
          </div>
        </nav>
      </div>
    </>
  );
}
