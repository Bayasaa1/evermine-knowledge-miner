import { desktopTopicIds, rankSearchResults } from "@/lib/search-relevance";
import { loadDiscoveryIndex } from "@/lib/search-discovery";
import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { useInfiniteQuery } from "@tanstack/react-query";
import { useEffect, useMemo, useState } from "react";
import { Search as SearchIcon, X, Clock, Tag, LayoutGrid, List, ChevronDown } from "lucide-react";

import { supabase } from "@/integrations/supabase/client";
import { Localized } from "@/components/localized";
import { Button } from "@/components/ui/button";
import { SearchResults, type SearchHit } from "@/components/search-results";
import { RECENT_SEARCHES_KEY, recentSearches, rememberSearch } from "@/lib/recent-searches";
import { useAuth } from "@/hooks/use-auth";
import { pickCopy, useLang } from "@/lib/i18n";

export const Route = createFileRoute("/search")({
  validateSearch: (search: Record<string, unknown>) => ({ q: typeof search['q'] === "string" ? search['q'] : "" }),
  head: () => ({
    meta: [
      { title: "Search Evermind — Personas, projects and mined topics" },
      {
        name: "description",
        content:
          "Search Evermind for creator personas, published projects, mined videos and knowledge topics with instant real-time filters.",
      },
      { property: "og:title", content: "Search Evermind" },
      {
        property: "og:description",
        content: "Find personas, projects, mined videos and topics across the Evermind network.",
      },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
  }),
  component: SearchPage,
});

type Filter = "all" | "personas" | "projects" | "videos" | "topics";

const COPY = {
  en: {
    title: "Search", grid: "Grid view", list: "List view", more: "More topics", less: "Fewer topics",
    sub: "Personas, projects, mined videos and knowledge topics.",
    placeholder: "Search minds, creators, topics…",
    all: "Top",
    discover: "Discover", recent: "Recent searches", clear: "Clear", clearSearch: "Clear search",
    personas: "Creators",
    projects: "Projects",
    videos: "Videos",
    topics: "Topics",
    empty: "No matches yet. Try another word.",
    start: "Start typing to search the whole Evermind network.",
    loading: "Searching…",
    failed: "Search failed. Try again.", retry: "Try again",
  },
  mn: {
    title: "Хайлт", grid: "Тороор харах", list: "Жагсаалтаар харах", more: "Бусад сэдэв", less: "Хураах",
    sub: "Дүр, төсөл, задлагдсан бичлэг, мэдлэгийн сэдвүүд.",
    placeholder: "Оюун, бүтээгч, сэдэв хайх…",
    all: "Онцлох",
    discover: "Нээх", recent: "Сүүлийн хайлтууд", clear: "Цэвэрлэх", clearSearch: "Хайлтыг цэвэрлэх",
    personas: "Бүтээгчид",
    projects: "Төслүүд",
    videos: "Бичлэгүүд",
    topics: "Сэдвүүд",
    empty: "Илэрц алга. Өөр үг оруулна уу.",
    start: "Хайхын тулд бичиж эхлээрэй.",
    loading: "Хайж байна…",
    failed: "Хайлт амжилтгүй. Дахин оролдоно уу.", retry: "Дахин оролдох",
  },
  ko: {
    title: "검색", grid: "그리드 보기", list: "목록 보기", more: "주제 더보기", less: "접기",
    sub: "페르소나, 프로젝트, 마이닝된 영상과 지식 주제.",
    placeholder: "마인드, 크리에이터, 주제 검색…",
    all: "인기",
    discover: "둘러보기", recent: "최근 검색", clear: "지우기", clearSearch: "검색어 지우기",
    personas: "크리에이터",
    projects: "프로젝트",
    videos: "영상",
    topics: "주제",
    empty: "결과가 없습니다. 다른 단어로 검색해 보세요.",
    start: "검색을 시작하려면 입력하세요.",
    loading: "검색 중…",
    failed: "검색에 실패했습니다. 다시 시도해 주세요.", retry: "다시 시도",
  },
};

type Hit = SearchHit;

async function loadIndex(offset: number, query: string, filter: Filter, signal: AbortSignal): Promise<{ hits: Hit[]; more: boolean }> {
  if (query) {
    const { data, error } = await supabase.rpc("search_visible_entities", { _query: query, _kind: filter, _offset: offset }).abortSignal(signal);
    if (error) throw error;
    const rows = data ?? [];
    const hits: Hit[] = [];
    for (const row of rows.slice(0, 24)) {
      if (row.kind !== "personas" && row.kind !== "projects" && row.kind !== "videos" && row.kind !== "topics") continue;
      hits.push({ id: row.id, kind: row.kind, title: row.title, subtitle: row.subtitle, tags: row.tags,
        avatar: row.avatar, youtubeId: row.youtube_id, projectId: row.project_id, views: row.views,
        url: row.url || (row.youtube_id ? `https://www.youtube.com/watch?v=${row.youtube_id}` : `https://evermind.pages.dev/search?q=${encodeURIComponent(row.title)}`) });
    }
    return { hits, more: rows.length > 24 };
  }
  return loadDiscoveryIndex(supabase, offset, signal);
}

function SearchPage() {
  const { lang } = useLang();
  const t = pickCopy(COPY, lang);
  const navigate = useNavigate();
  const searchQ = Route.useSearch().q;
  const [q, setQ] = useState(searchQ);
  const [query, setQuery] = useState(searchQ.trim());
  useEffect(() => {
    setQ(searchQ);
    setQuery(searchQ.trim());
  }, [searchQ]);
  useEffect(() => {
    const timer = setTimeout(() => setQuery(q.trim()), 250);
    return () => clearTimeout(timer);
  }, [q]);
  const [layout, setLayout] = useState<"grid" | "list">("grid");
  const [allTopics, setAllTopics] = useState(false);
  const [filter, setFilter] = useState<Filter>("all");
  const { userId, loading: authLoading } = useAuth();
  const [recent, setRecent] = useState<string[]>([]);
  const [recentOwner, setRecentOwner] = useState<string | null>(null);
  useEffect(() => {
    if (authLoading) return;
    try {
      const saved = JSON.parse(localStorage.getItem(RECENT_SEARCHES_KEY) ?? "null");
      setRecent(saved?.owner === userId ? recentSearches(saved?.terms) : []);
    } catch { setRecent([]); }
    setRecentOwner(userId);
  }, [userId, authLoading]);
  const saveRecent = (terms: string[]) => {
    setRecent(terms);
    setRecentOwner(userId);
    try { localStorage.setItem(RECENT_SEARCHES_KEY, JSON.stringify({ owner: userId, terms })); } catch { /* Storage can be unavailable. */ }
  };
  const remember = (term: string) => {
    if (!authLoading && term.trim()) saveRecent(rememberSearch(recentOwner === userId ? recent : [], term));
  };
  const chooseTopic = (term: string) => { setQ(term); setFilter("all"); remember(term); };
  const discover = !q.trim() && (filter === "all" || filter === "videos");

  const searchQuery = useInfiniteQuery({
    queryKey: ["search-index", userId, query, filter],
    queryFn: ({ pageParam, signal }) => loadIndex(pageParam, query, filter, signal),
    initialPageParam: 0,
    getNextPageParam: (last, pages) => last.more ? pages.length * 24 : undefined,
    staleTime: 60_000,
    gcTime: 5 * 60_000,
  });
  const isLoading = searchQuery.isPending || query !== q.trim();
  const index = useMemo(() => [...new Map((searchQuery.data?.pages.flatMap((page) => page.hits) ?? []).map((hit) => [hit.id, hit])).values()], [searchQuery.data]);

  const [resultPage, setResultPage] = useState(1);
  useEffect(() => setResultPage(1), [q, filter]);
  const ranked = useMemo(() => {
    const visible = index.filter((h) => discover ? h.kind === "videos" : filter === "all" || h.kind === filter);
    return rankSearchResults(visible, q);
  }, [index, q, filter, discover]);
  const results = ranked.slice(0, 24 * resultPage);

  const chips: Filter[] = ["all", "videos", "personas", "projects", "topics"];
  const popularTopics = useMemo(() => index.filter((hit) => hit.kind === "topics")
    .sort((a, b) => Number(b.subtitle) - Number(a.subtitle)).slice(0, 20), [index]);

  const topicLimit = 5;
  const desktopTopics = desktopTopicIds(popularTopics, allTopics ? Infinity : topicLimit);
  const showLayout = filter === "all" || filter === "videos";

  return (
    <div className="search-page h-dvh overflow-y-auto bg-background px-4 pb-36 pt-6">
      <div className="workspace-page mx-auto max-w-3xl" data-layout={layout}>
        <h1 className="text-xl font-semibold text-foreground lg:hidden">{t.title}</h1>
        <div className="search-tools sticky top-0 z-30 -mx-4 bg-background px-4 pb-3 pt-4">
          <h1 className="hidden lg:block">{t.title}</h1>
          <form onSubmit={(event) => { event.preventDefault(); remember(q); }} className="flex items-center gap-2 rounded-full border border-border bg-card py-2 pl-4 pr-2">
            <SearchIcon className="h-4 w-4 shrink-0 text-muted-foreground" />
            <input value={q} onChange={(event) => setQ(event.target.value)} onBlur={() => remember(q)}
              placeholder={t.placeholder} aria-label={t.placeholder}
              className="min-w-0 flex-1 bg-transparent text-sm text-foreground outline-none placeholder:text-muted-foreground" />
            {q && <Button type="button" variant="ghost" size="icon-sm" className="rounded-full" aria-label={t.clearSearch} title={t.clearSearch} onClick={() => setQ("")}><X /></Button>}
          </form>
          <div className={`hidden rounded-xl border border-border bg-card p-1 ${showLayout ? "lg:flex" : ""}`} role="group" aria-label={t.videos}>
            {(["grid", "list"] as const).map((mode) => (
              <Button key={mode} size="icon" variant="ghost" className="size-11 rounded-lg text-muted-foreground aria-pressed:bg-muted aria-pressed:text-foreground"
                title={t[mode]} aria-label={t[mode]} aria-pressed={layout === mode} onClick={() => setLayout(mode)}>
                {mode === "grid" ? <LayoutGrid /> : <List />}
              </Button>
            ))}
          </div>
          <div role="tablist" aria-label={t.title} className="mt-3 flex overflow-x-auto border-b border-border">
            {chips.map((tab) => <Button key={tab} role="tab" aria-selected={filter === tab} variant="ghost"
              onClick={() => { remember(q); setFilter(tab); }}
              className={`h-10 shrink-0 rounded-none border-b-2 px-3 text-xs sm:px-4 sm:text-sm ${filter === tab ? "border-primary text-foreground" : "border-transparent text-muted-foreground"}`}>{t[tab]}</Button>)}
          </div>
        </div>
        {!q.trim() && !authLoading && recentOwner === userId && recent.length > 0 && <section className="mb-5" aria-label={t.recent}>
          <div className="mb-2 flex items-center justify-between"><h2 className="text-sm font-medium">{t.recent}</h2><Button variant="ghost" size="sm" onClick={() => saveRecent([])}>{t.clear}</Button></div>
          <div className="flex flex-wrap gap-2">{recent.map((term) => <Button key={term} variant="secondary" size="sm" className="h-auto max-w-full whitespace-normal rounded-full" onClick={() => chooseTopic(term)}><Clock /><span className="break-words">{term}</span></Button>)}</div>
        </section>}
        {discover && <>
          <h2 className="mb-3 mt-2 text-lg font-semibold">{t.discover}</h2>
          {popularTopics.length > 0 && <div aria-label={t.topics} className="topic-strip mb-4 flex gap-2 overflow-x-auto pb-2">
            {popularTopics.map(hit => (
              <Button key={hit.id} variant="secondary" size="sm"
                className={`shrink-0 rounded-full ${desktopTopics.has(hit.id) ? "" : "lg:hidden"}`}
                onClick={() => chooseTopic(hit.title)}><Tag /><Localized text={hit.title} /></Button>
            ))}
            {desktopTopicIds(popularTopics).size > topicLimit && <Button className="hidden rounded-full lg:inline-flex" variant="outline"
              aria-expanded={allTopics} onClick={() => setAllTopics(value => !value)}>
              {allTopics ? t.less : t.more}<ChevronDown className={allTopics ? "rotate-180" : ""} />
            </Button>}
          </div>}
        </>}
        {isLoading && <p className="py-8 text-center text-sm text-muted-foreground">{t.loading}</p>}
        {!isLoading && searchQuery.isError && <div className="py-12 text-center text-sm text-muted-foreground">{t.failed}<Button variant="link" onClick={() => void searchQuery.refetch()}>{t.retry}</Button></div>}
        {!isLoading && !searchQuery.isError && !results.length && <p className="py-12 text-center text-sm text-muted-foreground">{t.empty}</p>}

        <SearchResults hits={results} discover={discover} onTopic={chooseTopic} onOpen={(hit) => {
          remember(q);
          if (hit.kind === "videos") void navigate({ to: "/", search: { video: hit.id.replace(/^video:/, ""), project: hit.projectId ?? "" } });
          else if (hit.kind === "personas") void navigate({ to: "/persona/$id", params: { id: hit.id.replace(/^persona:/, "") } });
          else if (hit.kind === "projects") void navigate({ to: "/project/$id", params: { id: hit.id.replace(/^project:/, "") } });
        }} />
        {(ranked.length > results.length || searchQuery.hasNextPage) && <Button className="lg:mx-auto lg:mt-6 lg:flex lg:h-11" variant="outline" disabled={searchQuery.isFetchingNextPage} onClick={async () => { if (searchQuery.hasNextPage) await searchQuery.fetchNextPage(); setResultPage((p) => p + 1); }}>{pickCopy({ en: "Load more", mn: "Цааш үзэх", ko: "더 보기" }, lang)}</Button>}
      </div>
    </div>
  );
}
