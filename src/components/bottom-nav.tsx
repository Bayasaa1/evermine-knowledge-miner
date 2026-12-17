import { LanguageSelector } from "@/components/language-selector";
import { Link, useRouterState } from "@tanstack/react-router";
import { Pickaxe, Users } from "lucide-react";
import { useAuth } from "@/hooks/use-auth";
import { ACCOUNT_COPY, ACCOUNT_NAV, APP_NAV } from "@/lib/app-nav";

import { MiningStatusPill } from "@/components/mining-status-pill";
import { NotificationCenter } from "@/components/notification-center";
import { useChromeVisible } from "@/hooks/use-chrome-visible";
import { pickCopy, useLang, type Lang } from "@/lib/i18n";

const COPY = {
  en: { navigation: "Main navigation" },
  mn: { navigation: "Үндсэн цэс" },
  ko: { navigation: "주 메뉴" },
};

export function BottomNav({ lang }: { lang?: Lang }) {
  const { lang: activeLang } = useLang();
  const { isAuthenticated } = useAuth();
  const resolvedLang = lang ?? activeLang;
  const pathname = useRouterState({ select: (s) => s.location.pathname });
  const [home, search, chats, create, profile] = APP_NAV;
  // The feed fades every control away while a video plays; the dock follows.
  const chrome = useChromeVisible();

  const room = /^\/chats\/[^/]+\/?$/.test(pathname);
  const extra = [
    ACCOUNT_NAV[1],
    { to: "/mining", icon: Pickaxe, label: { en: "Mining", mn: "Олборлолт", ko: "마이닝" } },
    ACCOUNT_NAV[2],
    { to: "/community", icon: Users, label: { en: "Community", mn: "Нийгэмлэг", ko: "커뮤니티" } },
    ACCOUNT_NAV[4],
  ] as const;
  const cell = (item: (typeof APP_NAV)[number] | (typeof extra)[number]) => {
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
        className={`flex h-11 gap-2 px-2 py-1.5 lg:px-4 lg:justify-start lg:w-full items-center justify-center rounded-full transition-colors ${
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
      <aside className="fixed inset-y-0 left-0 z-40 hidden w-60 flex-col gap-5 overflow-y-auto border-r border-border bg-card/85 px-4 py-6 backdrop-blur-xl lg:flex">
        <div className="flex items-center justify-between pl-3">
          <Link to="/" className="text-xl font-bold tracking-tight">Evermind</Link>
          <NotificationCenter lang={resolvedLang} />
        </div>
        <nav aria-label={pickCopy(COPY, resolvedLang).navigation} className="space-y-1">
          {APP_NAV.map(cell)}
          <div className="my-4 border-t" />
          {extra.map(cell)}
        </nav>
        <div className="mt-auto space-y-2 border-t pt-4">
          <Link to={isAuthenticated ? profile.to : "/auth"} className="flex items-center gap-2 rounded-full px-4 py-2 text-sm font-medium hover:bg-muted">
            <profile.icon className="size-5" />
            {isAuthenticated ? pickCopy(profile.label, resolvedLang) : pickCopy(ACCOUNT_COPY, resolvedLang).signIn}
          </Link>
          <LanguageSelector variant="inline" />
        </div>
      </aside>
      {!room && (
        <>
          <MiningStatusPill lang={resolvedLang} />
          <div
            style={{ bottom: "calc(12px + env(safe-area-inset-bottom))" }}
            className={`pointer-events-none fixed inset-x-0 z-50 flex lg:hidden justify-center px-4 transition-opacity duration-500 ${
              chrome ? "opacity-100" : "opacity-0"
            }`}
          >
            {/* Real frosted glass: heavy blur + saturation over a barely-there tint,
                so the video underneath stays visible through the bar. */}
            <nav
              aria-label={pickCopy(COPY, resolvedLang).navigation}
              className={`max-w-full max-[359px]:[&>a]:px-1 ${chrome ? "pointer-events-auto" : "pointer-events-none"} flex items-center gap-0 sm:gap-1 rounded-full border border-border bg-background px-1 sm:px-3 py-1.5 shadow-2xl`}
            >
              {cell(home)}
              {cell(search)}
              {cell(chats)}
              {cell(create)}
              <NotificationCenter lang={resolvedLang} />
              {cell(profile)}
              <LanguageSelector variant="inline" compact />
            </nav>
          </div>
        </>
      )}
    </>
  );
}
