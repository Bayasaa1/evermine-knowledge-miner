import { memo, useEffect, useRef } from "react";
import { Button } from "@/components/ui/button";
import type { LangCode } from "@/lib/languages";

export const EpisodeIndicatorDots = memo(function EpisodeIndicatorDots({
  current, total, lang, onSelect,
}: { current: number; total: number; lang: LangCode; onSelect: (index: number) => void }) {
  const row = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const element = row.current;
    const active = element?.children.item(current - 1);
    if (!element || !(active instanceof HTMLElement)) return;
    // Scroll only the dot strip, never the vertical feed or the whole page.
    element.scrollLeft = active.offsetLeft - element.offsetLeft - (element.clientWidth - active.clientWidth) / 2;
  }, [current, total]);
  if (total < 2 || current < 1 || current > total) return null;
  const label = lang === "mn" ? "Төслийн бичлэгүүд" : lang === "ko" ? "프로젝트 동영상" : "Project episodes";
  return (
    <nav aria-label={label} className="episode-dots absolute inset-x-4 bottom-[calc(env(safe-area-inset-bottom)+5.625rem)] z-30 flex justify-center"
      onPointerDown={(event) => event.stopPropagation()} onPointerUp={(event) => event.stopPropagation()}>
      <div ref={row} className="flex max-w-full overflow-x-auto overscroll-x-contain [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
        {Array.from({ length: total }, (_, index) => {
          const active = index + 1 === current;
          const name = lang === "mn" ? `${total} бичлэгийн ${index + 1}-р бичлэг` : lang === "ko" ? `${total}개 중 ${index + 1}번째 동영상` : `Episode ${index + 1} of ${total}`;
          return <Button key={index} type="button" variant="ghost" size="icon" aria-label={name}
            aria-current={active ? "true" : undefined} title={name}
            className="h-11 w-6 shrink-0 rounded-full p-0 hover:bg-transparent focus-visible:ring-episode-active"
            onClick={() => { if (!active) onSelect(index); }}>
            <span aria-hidden="true" className={`h-1.5 w-1.5 rounded-full ${active ? "bg-episode-active" : "bg-episode-inactive"}`} />
          </Button>;
        })}
      </div>
    </nav>
  );
});