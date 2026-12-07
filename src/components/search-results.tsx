import { useState } from "react";
import { FolderOpen, Tag, Users, Video } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Localized } from "@/components/localized";
import { ShareTrigger } from "@/components/share-trigger";
import { pickCopy, useLang } from "@/lib/i18n";

export type SearchHit = {
  id: string;
  kind: "personas" | "projects" | "videos" | "topics";
  title: string;
  subtitle: string;
  tags: string[];
  avatar?: string | null;
  url?: string;
  views?: number;
  youtubeId?: string;
  projectId?: string;
};

function Thumbnail({ hit }: { hit: SearchHit }) {
  const [failed, setFailed] = useState(false);
  const [fallback, setFallback] = useState(false);
  const src = hit.youtubeId
    ? `https://i.ytimg.com/vi/${hit.youtubeId}/${fallback ? "mqdefault" : "hqdefault"}.jpg`
    : hit.avatar;
  return <span className="flex aspect-video w-full items-center justify-center overflow-hidden rounded-md bg-muted text-muted-foreground">
    {src && !failed ? <img src={src} alt="" loading="lazy" className="h-full w-full object-cover"
      onLoad={(event) => { if (event.currentTarget.naturalWidth <= 120) { if (!fallback) setFallback(true); else setFailed(true); } }}
      onError={() => { if (hit.youtubeId && !fallback) setFallback(true); else setFailed(true); }} />
      : <Video className="size-8" />}
  </span>;
}

function HitShare({ hit }: { hit: SearchHit }) {
  return <ShareTrigger content={{
    kind: hit.kind === "personas" ? "mind" : hit.kind === "projects" ? "project" : "video",
    id: hit.id.replace(/^[^:]+:/, ""), mindId: hit.kind !== "videos" ? hit.id : null,
    title: hit.title, creator: hit.kind === "personas" ? hit.title : hit.subtitle,
    ...(hit.kind === "personas" ? { handle: hit.subtitle } : {}),
    image: hit.avatar, topics: hit.tags.slice(0, 4),
    projectId: hit.projectId,
    url: hit.url || `https://ever-mind.dev/search?q=${encodeURIComponent(hit.title)}`,
  }} />;
}

function HitAvatar({ hit }: { hit: SearchHit }) {
  const [failed, setFailed] = useState(false);
  return <span className={`flex size-12 shrink-0 items-center justify-center overflow-hidden bg-muted text-muted-foreground ${hit.kind === "personas" ? "rounded-full" : "rounded-md"}`}>
    {hit.avatar && !failed ? <img src={hit.avatar} alt="" className="h-full w-full object-cover" onError={() => setFailed(true)} />
      : hit.kind === "personas" ? hit.title.slice(0, 2).toUpperCase() || <Users /> : <FolderOpen />}
  </span>;
}

export function SearchResults({ hits, discover = false, onOpen, onTopic }: {
  hits: SearchHit[];
  discover?: boolean;
  onOpen: (hit: SearchHit) => void;
  onTopic: (topic: string) => void;
}) {
  const { lang } = useLang();
  const t = pickCopy({
    en: { videos: "Videos", personas: "Creators", projects: "Projects", topics: "Topics", views: "views" },
    mn: { videos: "Бичлэгүүд", personas: "Бүтээгчид", projects: "Төслүүд", topics: "Сэдвүүд", views: "үзэлт" },
    ko: { videos: "영상", personas: "크리에이터", projects: "프로젝트", topics: "주제", views: "조회" },
  }, lang);
  const groups = ["videos", "personas", "projects", "topics"] as const;
  return <div className="space-y-7">{groups.map((kind) => {
    const items = hits.filter((hit) => hit.kind === kind);
    if (!items.length) return null;
    return <section key={kind} aria-label={t[kind]}>
      {!discover && <h2 className="mb-3 text-base font-semibold text-foreground">{t[kind]}</h2>}
      <div className={kind === "videos" ? `grid grid-cols-2 gap-2 ${discover ? "sm:grid-cols-3" : ""}` : kind === "topics" ? "flex flex-wrap gap-2" : "space-y-3"}>
        {items.map((hit) => kind === "topics" ? <Button key={hit.id} variant="secondary" size="sm" className="h-auto max-w-full whitespace-normal rounded-full" onClick={() => onTopic(hit.title)}>
          <Tag /><Localized text={hit.title} /><span className="text-muted-foreground">{hit.subtitle} {t.videos}</span>
        </Button> : kind === "videos" ? <article key={hit.id} className="min-w-0 pb-3">
          <Button variant="ghost" onClick={() => onOpen(hit)} className="h-auto w-full flex-col items-start gap-2 whitespace-normal p-0 text-left hover:bg-transparent">
            <Thumbnail hit={hit} />
            <span className="line-clamp-2 min-h-10 w-full break-words text-sm font-medium leading-5"><Localized text={hit.title} /></span>
          </Button>
          <p className="mt-1 truncate text-xs text-muted-foreground"><Localized text={hit.subtitle} /></p>
          <div className="mt-1 flex flex-wrap items-center justify-between gap-1">
            <span className="text-xs text-muted-foreground">{new Intl.NumberFormat(lang === "mn" ? "mn-MN" : lang === "ko" ? "ko-KR" : "en-US", { notation: "compact" }).format(hit.views ?? 0)} {t.views}</span>
            {!discover && <HitShare hit={hit} />}
          </div>
        </article> : <article key={hit.id} className={`flex items-center gap-2 ${kind === "projects" ? "rounded-lg border border-border p-3" : "border-b border-border py-3"}`}>
          <Button variant="ghost" className="h-auto min-w-0 flex-1 justify-start gap-3 whitespace-normal p-0 text-left hover:bg-transparent" onClick={() => onOpen(hit)}>
            <HitAvatar hit={hit} />
            <span className="min-w-0 flex-1">
              <span className="block break-words text-sm font-semibold"><Localized text={hit.title} /></span>
              <span className="block truncate text-xs text-muted-foreground">{kind === "personas" ? `@${hit.subtitle.replace(/^@/, "")}` : <Localized text={hit.subtitle} />}</span>
              {kind === "projects" && <span className="mt-2 flex flex-wrap gap-1">{hit.tags.slice(0, 3).map((tag) => <span key={tag} className="rounded bg-muted px-1.5 py-0.5 text-xs text-muted-foreground"><Localized text={tag} /></span>)}</span>}
            </span>
          </Button>
          <HitShare hit={hit} />
        </article>)}
      </div>
    </section>;
  })}</div>;
}