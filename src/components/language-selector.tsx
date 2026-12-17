import { Languages, Check } from "lucide-react";
import {
  DropdownMenu,
  DropdownMenuTrigger,
  DropdownMenuContent,
  DropdownMenuItem,
} from "@/components/ui/dropdown-menu";

import { useRouterState } from "@tanstack/react-router";

import { useChromeVisible } from "@/hooks/use-chrome-visible";
import { useLang } from "@/lib/i18n";
import { LANGUAGES, LANG_LIST } from "@/lib/languages";

type Props = {
  /** Floating pill (default) or an inline trigger inside another toolbar. */
  variant?: "floating" | "inline";
  compact?: boolean;
  className?: string;
};

/**
 * Global 20-language switcher. Writes to the shared language store, so every
 * open tab (Mining, Vaults, Feed, Profile, Settings) re-renders instantly.
 */
export function LanguageSelector({ variant = "floating", compact = false, className = "" }: Props) {
  const { lang, setLang } = useLang();
  // Fades out with the rest of the controls while a feed video plays.
  const chrome = useChromeVisible();
  // Over the feed video the icon stays white; elsewhere it follows the theme.
  const onFeed = useRouterState({ select: (s) => s.location.pathname }) === "/";

  return (
    <div
      {...(variant === "floating"
        ? { style: { top: "calc(env(safe-area-inset-top) + 0.75rem)" } }
        : {})}
      className={`${
        variant === "floating"
          ? `fixed right-3 z-[70] transition-opacity duration-500 ${chrome ? "opacity-100" : "pointer-events-none opacity-0"}`
          : "relative"
      } ${className}`}
    >
      <DropdownMenu>
        <DropdownMenuTrigger asChild>
          <button
            type="button"
            aria-label={`${lang === "mn" ? "Хэл солих" : lang === "ko" ? "언어 변경" : "Change language"} — ${LANGUAGES[lang].native}`}
            title={LANGUAGES[lang].native}
            className={
              compact
                ? "flex h-11 w-11 items-center justify-center rounded-full"
                : variant === "floating"
                  ? `inline-flex h-10 w-10 items-center justify-center rounded-full ${onFeed ? "text-white [filter:drop-shadow(0_1px_3px_rgba(0,0,0,0.7))]" : "text-foreground"}`
                  : "inline-flex h-9 items-center gap-1.5 rounded-full border border-border bg-card/90 px-3 text-xs font-medium text-foreground shadow-sm backdrop-blur-md transition-colors hover:bg-muted"
            }
          >
            <Languages className="h-6 w-6 stroke-[2.2]" />
            {variant === "inline" && !compact && LANGUAGES[lang].native}
          </button>
        </DropdownMenuTrigger>
        <DropdownMenuContent
          align="end"
          collisionPadding={8}
          className="z-[200] max-h-[min(60vh,var(--radix-dropdown-menu-content-available-height))] w-56 overflow-y-auto"
        >
          {LANG_LIST.map((l) => (
            <DropdownMenuItem
              key={l.code}
              onSelect={() => setLang(l.code)}
              className={`flex w-full items-center justify-between px-3 py-2.5 text-left text-sm ${
                l.code === lang ? "bg-primary/15 text-primary" : "text-foreground hover:bg-muted"
              }`}
            >
              <span>
                {l.native}
                <span className="ml-2 text-[11px] text-muted-foreground">{l.name}</span>
              </span>
              {l.code === lang && <Check className="h-4 w-4" />}
            </DropdownMenuItem>
          ))}
        </DropdownMenuContent>
      </DropdownMenu>
    </div>
  );
}
