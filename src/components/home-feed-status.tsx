import { Link } from "@tanstack/react-router";
import { Play, RefreshCw, Search } from "lucide-react";
import { Button } from "@/components/ui/button";
import { supabaseErrorMessage } from "@/integrations/supabase/display-error";
import { pickCopy, useLang } from "@/lib/i18n";

type Props = {
  state: "loading" | "empty" | "error";
  error: unknown;
  onRetry: () => void;
};

type HomeCopy = Record<Props["state"] | "title" | "search" | "retry", string>;

const copy = {
  en: {
    title: "Discover Evermind",
    loading: "Loading public videos…",
    empty: "No public videos are available yet. Try searching for a creator or topic.",
    error: "We couldn’t load the videos.",
    search: "Search Evermind",
    retry: "Try again",
  },
  mn: {
    title: "Evermind-ийг нээх",
    loading: "Нийтийн бичлэгүүдийг ачаалж байна…",
    empty: "Одоогоор нийтэд нээлттэй бичлэг алга. Бүтээгч эсвэл сэдвээр хайж үзээрэй.",
    error: "Бичлэгүүдийг ачаалж чадсангүй.",
    search: "Evermind-ээс хайх",
    retry: "Дахин оролдох",
  },
  ko: {
    title: "Evermind 둘러보기",
    loading: "공개 동영상을 불러오는 중…",
    empty: "아직 공개 동영상이 없습니다. 크리에이터나 주제를 검색해 보세요.",
    error: "동영상을 불러오지 못했습니다.",
    search: "Evermind 검색",
    retry: "다시 시도",
  },
} satisfies Record<"en" | "mn" | "ko", HomeCopy>;

// Render a navigable Home even before hydration or when no clip is playable.
export function HomeFeedStatus({ state, error, onRetry }: Props) {
  const { lang } = useLang();
  const c = pickCopy(copy, lang);
  return (
    <section className="flex min-h-full snap-start flex-col items-center justify-center gap-4 bg-feed-canvas px-6 pb-24 pt-12 text-center">
      <div className="rounded-full bg-primary/15 p-4 text-primary">
        <Play className="size-7" aria-hidden />
      </div>
      <h1 className="text-2xl font-semibold tracking-tight">{c.title}</h1>
      <p role="status" className="max-w-sm text-sm leading-relaxed text-white/75">
        {c[state]}
      </p>
      {state === "error" && (
        <p
          role="alert"
          className="max-w-full break-words text-sm text-red-300 [overflow-wrap:anywhere] sm:max-w-lg"
        >
          {supabaseErrorMessage(error)}
        </p>
      )}
      <div className="mt-2 flex flex-wrap justify-center gap-3">
        <Button asChild className="min-h-11">
          <Link to="/search" search={{ q: "" }}>
            <Search aria-hidden />
            {c.search}
          </Link>
        </Button>
        {state !== "loading" && (
          <Button type="button" variant="outline" className="min-h-11" onClick={onRetry}>
            <RefreshCw aria-hidden />
            {c.retry}
          </Button>
        )}
      </div>
    </section>
  );
}
