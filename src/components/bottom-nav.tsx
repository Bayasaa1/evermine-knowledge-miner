import { LanguageSelector } from "@/components/language-selector";
import { Link, useRouterState } from "@tanstack/react-router";
import { APP_NAV } from "@/lib/app-nav";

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
  const resolvedLang = lang ?? activeLang;
  const pathname = useRouterState({ select: (s) => s.location.pathname });
  const [home, search, chats, create, profile] = APP_NAV;
  // The feed fades every control away while a video plays; the dock follows.
  const chrome = useChromeVisible();

  const cell = (item: (typeof APP_NAV)[number]) => {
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
        className={`flex h-11 min-w-11 gap-2 px-2.5 py-1.5 lg:px-4 items-center justify-center rounded-full transition-colors ${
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
      <MiningStatusPill lang={resolvedLang} />
      <LanguageSelector variant="floating" className={pathname === "/" ? "" : "hidden lg:block"} />
      <div
        style={{ bottom: "calc(8px + env(safe-area-inset-bottom))" }}
        className={`pointer-events-none fixed inset-x-0 z-50 flex justify-center px-3 transition-opacity duration-500 ${
          chrome ? "opacity-100" : "opacity-0"
        }`}
      >
        {/* Real frosted glass: heavy blur + saturation over a barely-there tint,
            so the video underneath stays visible through the bar. */}
        <nav
          aria-label={pickCopy(COPY, resolvedLang).navigation}
          className={`${chrome ? "pointer-events-auto" : "pointer-events-none"} flex items-center gap-1 sm:gap-2 rounded-full border border-border bg-background/90 backdrop-blur-md px-2 sm:px-3 py-1.5 shadow-2xl`}
        >
          {cell(home)}
          {cell(search)}
          {cell(chats)}
          {cell(create)}
          <NotificationCenter lang={resolvedLang} />
          {cell(profile)}
        </nav>
      </div>
    </>
  );
}
