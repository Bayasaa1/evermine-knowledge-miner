import { useState } from "react";
import {
  Search,
  SlidersHorizontal,
  Plus,
  FileText,
  Table2,
  Presentation,
  Plug,
  Globe,
  Webhook,
  Workflow,
  DraftingCompass,
} from "lucide-react";
import { catalog, groups, filterApps } from "@/lib/connectors/catalog";
import type { ConnectorPreset } from "@/lib/connectors/presets";
import { useLang } from "@/lib/i18n";

const glyphs = {
  docs: [FileText, "#2974e6"],
  sheets: [Table2, "#099461"],
  slides: [Presentation, "#e8990a"],
  excel: [Table2, "#12764b"],
  word: [FileText, "#1653a9"],
  ppt: [Presentation, "#c84221"],
  cad: [DraftingCompass, "#c32742"],
  flow: [Workflow, "#7d30de"],
  plug: [Plug, "#475569"],
  web: [Globe, "#2563eb"],
  hook: [Webhook, "#7253ce"],
} as const;
export function AppIcon({ icon }: { icon: string }) {
  const glyph = glyphs[icon as keyof typeof glyphs];
  if (glyph) {
    const [Icon, color] = glyph;
    return (
      <span
        aria-hidden
        className="grid size-10 shrink-0 place-items-center rounded-xl text-white shadow-sm"
        style={{ backgroundColor: color }}
      >
        <Icon size={24} />
      </span>
    );
  }
  return (
    <img
      alt=""
      width={40}
      height={40}
      className={`size-10 shrink-0 object-contain ${["github-icon", "vercel-icon", "linear-icon"].includes(icon) ? "dark:invert" : ""}`}
      src={`/connectors/${icon}.svg`}
    />
  );
}

export function ConnectorMarket({ onAdd }: { onAdd: (preset: ConnectorPreset) => void }) {
  const { lang } = useLang();
  const i = lang === "mn" ? 1 : lang === "ko" ? 2 : 0;
  const [search, setSearch] = useState("");
  const [group, setGroup] = useState(-1);
  const apps = filterApps(search, group);
  const all = ["All categories", "Бүх ангилал", "모든 카테고리"][i];
  const placeholder = ["Search apps or tasks", "Апп эсвэл хийх ажлаа хайх", "앱 또는 작업 검색"][i];
  const add = ["Add", "Нэмэх", "추가"][i];
  const featured = catalog.find((a) => a.preset.name === "Google Drive")!;
  return (
    <div className="space-y-5">
      <div className="flex gap-2">
        <label className="flex min-w-0 flex-1 items-center gap-2 rounded-xl border border-border bg-muted/50 px-3 focus-within:ring-2 focus-within:ring-ring">
          <Search size={16} className="shrink-0 text-muted-foreground" />
          <input
            type="search"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            aria-label={placeholder}
            placeholder={placeholder}
            className="h-11 min-w-0 flex-1 bg-transparent text-base outline-none sm:text-sm"
          />
        </label>
        <label className="relative flex min-h-11 min-w-11 items-center justify-center gap-2 rounded-xl border border-border bg-muted/50 px-3 focus-within:ring-2 focus-within:ring-ring">
          <SlidersHorizontal size={16} />
          <span className="hidden text-xs font-medium sm:block">{groups[group]?.[i] ?? all}</span>
          <select
            aria-label={all}
            className="absolute inset-0 size-full cursor-pointer text-base opacity-0"
            value={group}
            onChange={(e) => setGroup(Number(e.target.value))}
          >
            <option value={-1}>{all}</option>
            {groups.map((g, n) => (
              <option key={n} value={n}>
                {g[i]}
              </option>
            ))}
          </select>
        </label>
      </div>
      {group >= 0 && (
        <button
          className="rounded-full bg-muted px-3 py-2 text-sm sm:hidden"
          onClick={() => setGroup(-1)}
        >
          {groups[group]?.[i]} ×
        </button>
      )}
      {group < 0 && !search.trim() && (
        <section className="grid overflow-hidden rounded-3xl border border-border bg-card sm:grid-cols-[1.12fr_1fr]">
          <div
            aria-hidden
            className="relative min-h-32 overflow-hidden bg-[radial-gradient(ellipse_at_15%_0%,#5069c2,transparent_65%),radial-gradient(ellipse_at_85%_100%,#4030ad,transparent_65%),linear-gradient(125deg,#142445,#101323)]"
          >
            {[
              "docs",
              "sheets",
              "google-gmail-2020",
              "google-calendar-2020",
              "slides",
              "google-drive-2020",
            ].map((icon, n) => (
              <div
                key={icon}
                className={`absolute grid size-14 place-items-center rounded-2xl border border-white/20 bg-slate-950/70 shadow-xl ${["left-[7%] top-[14%] -rotate-12", "bottom-[6%] left-[22%] rotate-6", "right-[8%] top-[10%] rotate-12", "right-[18%] bottom-[5%] -rotate-6", "left-[32%] -top-8 rotate-6", "left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 scale-125 bg-white"][n]}`}
              >
                <AppIcon icon={icon} />
              </div>
            ))}
          </div>
          <div className="space-y-2 p-5 sm:p-6">
            <h2 className="text-lg font-semibold tracking-tight">Google Drive</h2>
            <p className="text-sm leading-relaxed text-muted-foreground">
              {
                [
                  "Connect with Google to list app files and create folders.",
                  "Google-ээр зөвшөөрөл өгч, аппын файлуудыг харах, хавтас үүсгэх.",
                  "Google로 연결하여 앱 파일을 보고 폴더를 만드세요.",
                ][i]
              }
            </p>
            <button
              className="inline-flex min-h-11 items-center gap-1 rounded-full bg-blue-600 px-4 text-sm font-semibold text-white hover:bg-blue-700"
              onClick={() => onAdd(featured.preset)}
            >
              <Plus size={16} />
              {["Connect Google Drive","Google Drive холбох","Google Drive 연결"][i]}
            </button>
          </div>
        </section>
      )}
      {!apps.length && (
        <div role="status" className="py-10 text-center text-sm">
          {["No matches", "Илэрц олдсонгүй", "검색 결과 없음"][i]}{" "}
          <button
            className="ml-2 underline"
            onClick={() => {
              setSearch("");
              setGroup(-1);
            }}
          >
            {["Reset", "Цэвэрлэх", "초기화"][i]}
          </button>
        </div>
      )}
      {groups.map((g, n) => {
        const rows = apps.filter((a) => a.group === n);
        if (!rows.length) return null;
        return (
          <section key={n} className="pt-3">
            <h2 className="mb-2 flex items-center gap-2 px-2 text-base font-semibold">
              {g[i]}
              <span className="text-xs font-normal text-muted-foreground">{rows.length}</span>
            </h2>
            <div className="grid gap-x-5 gap-y-1 md:grid-cols-2">
              {rows.map((a) => (
                <button
                  type="button"
                  key={a.preset.name}
                  onClick={() => onAdd(a.preset)}
                  aria-label={add + " " + a.preset.name}
                  className="group flex min-h-[76px] min-w-0 items-center gap-3 rounded-2xl px-2 py-3 text-left transition-colors hover:bg-muted focus-visible:ring-2 focus-visible:ring-ring"
                >
                  <AppIcon icon={a.icon} />
                  <span className="min-w-0 flex-1">
                    <span className="block text-sm font-semibold">{a.preset.name}</span>
                    <span className="mt-0.5 block text-xs leading-5 text-muted-foreground">
                      {a.copy[i]}
                    </span>
                  </span>
                  <Plus
                    size={17}
                    className="shrink-0 text-muted-foreground group-hover:text-foreground"
                  />
                </button>
              ))}
            </div>
          </section>
        );
      })}
    </div>
  );
}
