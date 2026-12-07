import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { Pin } from "lucide-react";
import { StoryViewer } from "@/components/story-viewer";
import { listFeaturedStories } from "@/lib/community";
import { pickCopy, useLang } from "@/lib/i18n";

export function StoryHighlights({ userId }: { userId: string }) {
  const { lang } = useLang();
  const title = pickCopy({ en: "Featured stories", mn: "Онцолсон story", ko: "고정된 스토리" }, lang);
  const [selected, setSelected] = useState<string | null>(null);
  const { data: stories = [], refetch } = useQuery({
    queryKey: ["stories", "featured", userId],
    queryFn: () => listFeaturedStories(userId),
    staleTime: 30_000,
  });
  if (!stories.length) return null;
  return <section aria-label={title} className="mt-4">
    <h2 className="mb-2 flex items-center gap-1.5 text-xs font-semibold text-muted-foreground"><Pin className="size-3.5" />{title}</h2>
    <div className="flex gap-3 overflow-x-auto pb-2">{stories.map((story) => <button key={story.id} type="button" onClick={() => setSelected(story.id)} className="flex w-16 shrink-0 flex-col items-center gap-1.5">
      <span className="rounded-full border border-primary/50 p-0.5">{story.mediaKind === "video" ? <video src={story.mediaUrl ?? undefined} muted className="size-14 rounded-full object-cover" /> : <img src={story.mediaUrl ?? undefined} alt="" className="size-14 rounded-full object-cover" />}</span>
      <time className="w-16 truncate text-center text-[10px] text-muted-foreground" dateTime={story.createdAt}>{new Date(story.createdAt).toLocaleDateString(lang, { month: "short", day: "numeric" })}</time>
    </button>)}</div>
    {selected && <StoryViewer stories={stories} initialStoryId={selected} onClose={() => setSelected(null)} onChanged={() => { void refetch(); }} onDeleted={() => setSelected(null)} />}
  </section>;
}
