import { LanguageSelector } from "@/components/language-selector";
import { Link, useRouterState } from "@tanstack/react-router";
import { Search, Home, Plus, User, MessageCircle } from "lucide-react";

import { MiningStatusPill } from "@/components/mining-status-pill";
import { NotificationCenter } from "@/components/notification-center";
import { useChromeVisible } from "@/hooks/use-chrome-visible";
import { pickCopy, useLang, type Lang } from "@/lib/i18n";

type Item = { to: "/" | "/search" | "/creator" | "/profile" | "/chats"; label: string; icon: typeof Home };

const ITEMS: { en: Item[] } & Partial<Record<Lang, Item[]>> = {
  en: [
    { to: "/", label: "Home", icon: Home },
    { to: "/search", label: "Search", icon: Search },
    { to: "/chats", label: "Chats", icon: MessageCircle },
    { to: "/creator", label: "Create", icon: Plus },
    { to: "/profile", label: "Profile", icon: User },
  ],
  mn: [
    { to: "/", label: "Нүүр", icon: Home },
    { to: "/search", label: "Хайлт", icon: Search },
    { to: "/chats", label: "Чат", icon: MessageCircle },
    { to: "/creator", label: "Бүтээх", icon: Plus },
    { to: "/profile", label: "Профайл", icon: User },
  ],
  ko: [
    { to: "/", label: "홈", icon: Home },
    { to: "/search", label: "검색", icon: Search },
    { to: "/chats", label: "채팅", icon: MessageCircle },
    { to: "/creator", label: "만들기", icon: Plus },
    { to: "/profile", label: "프로필", icon: User },
  ],
};

/**
 * Floating frosted-glass dock: five icons, no labels, no colour.
 *
 * Home, Search, Create, Alerts, Profile. The bar sits above the content with
 * a blurred translucent backdrop so the video keeps showing through it.
 */
export function BottomNav({ lang }: { lang?: Lang }) {
  const { lang: activeLang } = useLang();
  const resolvedLang = lang ?? activeLang;
  const pathname = useRouterState({ select: (s) => s.location.pathname });
  const items = pickCopy(ITEMS, resolvedLang);
  const [home, search, chats, create, profile] = items as [Item, Item, Item, Item, Item];
  // The feed fades every control away while a video plays; the dock follows.
  const chrome = useChromeVisible();


  const cell = (item: Item) => {
    const Icon = item.icon;
    const active = item.to === "/" ? pathname === "/" : pathname.startsWith(item.to);
    return (
      <Link
        key={item.to}
        to={item.to}
        aria-label={item.label}
        className={`flex h-11 w-11 items-center justify-center rounded-full transition-colors ${
          active ? "text-foreground" : "text-foreground/90 hover:text-foreground"
        }`}
      >
        <Icon className={`h-6 w-6 ${active ? "stroke-[2.6]" : "stroke-[2.2]"}`} />
      </Link>
    );
  };

  return (
    <>
      <MiningStatusPill lang={resolvedLang} />
      <div
        style={{ bottom: "calc(12px + env(safe-area-inset-bottom))" }}
        className={`pointer-events-none fixed inset-x-0 z-50 flex justify-center px-4 transition-opacity duration-500 ${
          chrome ? "opacity-100" : "opacity-0"
        }`}
      >
        {/* Real frosted glass: heavy blur + saturation over a barely-there tint,
            so the video underneath stays visible through the bar. */}
        <nav
          className={`${chrome ? "pointer-events-auto" : "pointer-events-none"} flex items-center gap-0 sm:gap-1 rounded-full border border-border bg-background px-1 sm:px-3 py-1.5 shadow-2xl`}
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
  );
}
