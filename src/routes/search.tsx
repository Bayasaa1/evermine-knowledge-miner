import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { useInfiniteQuery } from "@tanstack/react-query";
import { useEffect, useMemo, useState } from "react";
import { Search as SearchIcon, X, Clock, Tag } from "lucide-react";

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
    title: "Search",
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
    title: "Хайлт",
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
    title: "검색",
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
        url: row.url || (row.youtube_id ? `https://www.youtube.com/watch?v=${row.youtube_id}` : `https://ever-mind.dev/search?q=${encodeURIComponent(row.title)}`) });
    }
    return { hits, more: rows.length > 24 };
  }
  const [projects, content, personas, outlines] = await Promise.all([
    supabase
      .from("projects")
      .select("id,title,description,creator_name,creator_avatar_url,cover_url")
      .eq("published", true)
      .order("created_at", { ascending: false }).order("id", { ascending: false })
      .range(offset, offset + 23)
      .then((r) => r.data ?? []),
    supabase.from("project_content")
      .select("id,title,tags,youtube_id,thumbnail_url,source_url,project_id,view_count,projects!inner(creator_name,published)")
      .eq("kind", "VISUAL_CONTENT").eq("projects.published", true)
      .order("created_at", { ascending: false }).order("id", { ascending: false }).range(offset, offset + 23)
      .then((r) => r.data ?? []),
    supabase
      .from("creator_personas")
      .select("id,name,handle,bio,avatar_url")
      .order("id").range(offset, offset + 23)
      .then((r) => r.data ?? []),
    // Outline keywords: a small index, so search never scans mined payloads.
    supabase
      .from("project_outlines")
      .select("project_id,keywords,video_keywords")
      .limit(500)
      .then((r) => r.data ?? []),
  ]);
  const projectKeys = new Map(outlines.map((o) => [o.project_id, o.keywords ?? []]));
  const videoKeys = new Map<string, string[]>();
  for (const o of outlines) {
    const vk = (o.video_keywords ?? {}) as Record<string, unknown>;
    for (const [id, words] of Object.entries(vk)) if (Array.isArray(words)) videoKeys.set(id, words.map(String));
  }

  const hits: Hit[] = [];
  for (const p of personas) {
    hits.push({
      id: `persona:${p.id}`,
      kind: "personas",
      title: p.name,
      subtitle: p.handle,
      tags: [],
      avatar: p.avatar_url,
    });
  }
  for (const p of projects) {
    hits.push({
      id: `project:${p.id}`,
      kind: "projects",
      title: p.title,
      subtitle: p.creator_name,
      tags: projectKeys.get(p.id) ?? [],
      avatar: p.cover_url || p.creator_avatar_url,
    });
  }
  const topics = new Map<string, number>();
  for (const c of content) {
    hits.push({
      id: `video:${c.id}`,
      kind: "videos",
      title: c.title,
      subtitle: c.projects?.creator_name ?? "",
      tags: [...c.tags, ...(videoKeys.get(c.id) ?? [])],
      avatar: c.thumbnail_url || (c.youtube_id ? `https://i.ytimg.com/vi/${c.youtube_id}/hqdefault.jpg` : null),
      youtubeId: c.youtube_id, projectId: c.project_id, views: c.view_count,
      url: c.source_url || (c.youtube_id ? `https://www.youtube.com/watch?v=${c.youtube_id}` : `https://ever-mind.dev/search?q=${encodeURIComponent(c.title)}`),
    });
    for (const tag of new Set([...c.tags, ...(videoKeys.get(c.id) ?? [])])) {
      if (tag.trim()) topics.set(tag, (topics.get(tag) ?? 0) + 1);
    }
  }
  for (const [tag, count] of topics) {
    hits.push({ id: `topic:${tag}`, kind: "topics", title: tag, subtitle: `${count}`, tags: [] });
  }
  return { hits, more: projects.length === 24 || content.length === 24 || personas.length === 24 };
}

function SearchPage() {
  const { lang } = useLang();
  const t = pickCopy(COPY, lang);
  const navigate = useNavigate();
  const [q, setQ] = useState(Route.useSearch().q);
  const [query, setQuery] = useState(q.trim());
  useEffect(() => {
    const timer = setTimeout(() => setQuery(q.trim()), 250);
    return () => clearTimeout(timer);
  }, [q]);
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
  const results = useMemo(() => {
    const needle = q.trim().toLowerCase();
    return index
      .filter((h) => discover ? h.kind === "videos" : filter === "all" ? true : h.kind === filter)
      .filter(
        (h) =>
          !needle ||
          h.title.toLowerCase().includes(needle) ||
          h.subtitle.toLowerCase().includes(needle) ||
          h.tags.some((tag) => tag.toLowerCase().includes(needle)),
      )
      .slice(0, 24 * resultPage);
  }, [index, q, filter, discover, resultPage]);

  const chips: Filter[] = ["all", "videos", "personas", "projects", "topics"];
  const popularTopics = useMemo(() => index.filter((hit) => hit.kind === "topics")
    .sort((a, b) => Number(b.subtitle) - Number(a.subtitle)).slice(0, 20), [index]);

  return (
    <div className="h-dvh overflow-y-auto bg-background px-4 pb-36 pt-6">
      <div className="mx-auto max-w-3xl">
        <h1 className="text-xl font-semibold text-foreground">{t.title}</h1>
        <div className="sticky top-0 z-30 -mx-4 bg-background px-4 pb-3 pt-4">
          <form onSubmit={(event) => { event.preventDefault(); remember(q); }} className="flex items-center gap-2 rounded-full border border-border bg-card py-2 pl-4 pr-2">
            <SearchIcon className="h-4 w-4 shrink-0 text-muted-foreground" />
            <input value={q} onChange={(event) => setQ(event.target.value)} onBlur={() => remember(q)}
              placeholder={t.placeholder} aria-label={t.placeholder}
              className="min-w-0 flex-1 bg-transparent text-sm text-foreground outline-none placeholder:text-muted-foreground" />
            {q && <Button type="button" variant="ghost" size="icon-sm" className="rounded-full" aria-label={t.clearSearch} title={t.clearSearch} onClick={() => setQ("")}><X /></Button>}
          </form>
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
          {popularTopics.length > 0 && <div aria-label={t.topics} className="mb-4 flex gap-2 overflow-x-auto pb-2">{popularTopics.map((hit) => <Button key={hit.id} variant="secondary" size="sm" className="shrink-0 rounded-full" onClick={() => chooseTopic(hit.title)}><Tag /><Localized text={hit.title} /></Button>)}</div>}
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
        {(results.length === resultPage * 24 || searchQuery.hasNextPage) && <Button variant="outline" disabled={searchQuery.isFetchingNextPage} onClick={async () => { if (searchQuery.hasNextPage) await searchQuery.fetchNextPage(); setResultPage((p) => p + 1); }}>{pickCopy({ en: "Load more", mn: "Цааш үзэх", ko: "더 보기" }, lang)}</Button>}
      </div>
    </div>
  );
}
