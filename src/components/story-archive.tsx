import { useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Loader2, Pin } from "lucide-react";
import { StoryViewer } from "@/components/story-viewer";
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle } from "@/components/ui/sheet";
import { listStoryArchive } from "@/lib/community";
import { pickCopy, useLang } from "@/lib/i18n";
import { isStoryActive } from "@/lib/story-model";

const COPY = {
  en: { title: "Story Archive", description: "Your stories stay here after their active 24 hours. Only you can see expired stories unless you feature them.", empty: "No stories in your archive yet.", active: "Active", failed: "Could not load your Story Archive." },
  mn: { title: "Стори архив", description: "Таны story 24 цагийн идэвхтэй хугацааны дараа энд хадгалагдана. Онцлоогүй хуучин story-г зөвхөн та харна.", empty: "Таны архивт одоогоор story алга.", active: "Идэвхтэй", failed: "Стори архивыг ачаалж чадсангүй." },
  ko: { title: "스토리 보관함", description: "활성 24시간이 지나도 스토리는 여기에 남습니다. 고정하지 않은 지난 스토리는 본인만 볼 수 있습니다.", empty: "보관함에 스토리가 아직 없습니다.", active: "활성", failed: "스토리 보관함을 불러오지 못했습니다." },
} as const;

export function StoryArchive({ open, onOpenChange }: { open: boolean; onOpenChange: (open: boolean) => void }) {
  const { lang } = useLang();
  const t = pickCopy(COPY, lang);
  const queryClient = useQueryClient();
  const [selected, setSelected] = useState<string | null>(null);
  const { data: stories = [], isLoading, error } = useQuery({
    queryKey: ["stories", "archive"],
    queryFn: listStoryArchive,
    enabled: open,
    retry: false,
  });
  return <>
    <Sheet open={open} onOpenChange={onOpenChange}>
      <SheetContent side="bottom" className="inset-x-0 mx-auto flex h-[88dvh] w-full max-w-3xl flex-col rounded-t-3xl p-0">
        <SheetHeader className="border-b border-border px-5 py-5 pr-14 text-left">
          <SheetTitle>{t.title}</SheetTitle>
          <SheetDescription className="max-w-xl leading-5">{t.description}</SheetDescription>
        </SheetHeader>
        <div className="min-h-0 flex-1 overflow-y-auto p-3 pb-[calc(env(safe-area-inset-bottom)+24px)]">
          {isLoading ? <div className="flex justify-center py-16"><Loader2 className="size-5 animate-spin text-muted-foreground" /></div> : error ? <p role="alert" className="py-16 text-center text-sm text-muted-foreground">{t.failed}</p> : stories.length === 0 ? <p className="py-16 text-center text-sm text-muted-foreground">{t.empty}</p> : <div className="grid grid-cols-3 gap-1.5">{stories.map((story) => {
            const active = isStoryActive(story.expiresAt);
            return <button key={story.id} type="button" onClick={() => setSelected(story.id)} className="group relative aspect-[3/4] min-w-0 overflow-hidden rounded-lg border border-border bg-card text-left">
              {story.mediaKind === "video" ? <video src={story.mediaUrl ?? undefined} muted playsInline className="h-full w-full object-cover" /> : <img src={story.mediaUrl ?? undefined} alt={story.caption} loading="lazy" className="h-full w-full object-cover transition-transform group-hover:scale-[1.02]" />}
              <span className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-background/95 to-transparent px-2 pb-2 pt-8 text-[10px] font-medium text-foreground">{active ? t.active : new Date(story.createdAt).toLocaleDateString(lang, { year: "numeric", month: "short", day: "numeric" })}</span>
              {story.isFeatured && <span className="absolute right-1.5 top-1.5 flex size-6 items-center justify-center rounded-full bg-background/85 text-primary"><Pin className="size-3" /></span>}
            </button>;
          })}</div>}
        </div>
      </SheetContent>
    </Sheet>
    {selected && <StoryViewer stories={stories} initialStoryId={selected} onClose={() => setSelected(null)} onChanged={() => { void queryClient.invalidateQueries({ queryKey: ["stories"] }); }} onDeleted={() => setSelected(null)} />}
  </>;
}
