import { Languages, Check, ChevronRight } from "lucide-react";
import {
  DropdownMenu,
  DropdownMenuTrigger,
  DropdownMenuContent,
  DropdownMenuItem,
} from "@/components/ui/dropdown-menu";

import { useLang } from "@/lib/i18n";
import { LANGUAGES, LANG_LIST } from "@/lib/languages";

export function LanguageSelector({ label }: { label: string }) {
  const { lang, setLang } = useLang();
  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <button
          type="button"
          className="flex min-h-12 w-full items-center gap-3 rounded-xl px-3 py-2 text-left text-sm hover:bg-muted/60 focus-visible:ring-2 focus-visible:ring-ring"
        >
          <Languages className="size-5 shrink-0 text-muted-foreground" aria-hidden />
          <span className="flex-1">{label}</span>
          <span className="truncate text-muted-foreground">{LANGUAGES[lang].native}</span>
          <ChevronRight className="size-4 shrink-0 text-muted-foreground" aria-hidden />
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
  );
}
