import { memo } from "react";
import { Button } from "@/components/ui/button";
import type { LangCode } from "@/lib/languages";

export const EpisodeIndicatorDots = memo(function EpisodeIndicatorDots({
  current,
  total,
  lang,
  onSelect,
}: {
  current: number;
  total: number;
  lang: LangCode;
  onSelect: (index: number) => void;
}) {
  if (total < 2 || current < 1 || current > total) return null;
  const count = Math.min(total, 7);
  const start = Math.max(0, Math.min(current - 4, total - count));
  const label =
    lang === "mn" ? "Төслийн бичлэгүүд" : lang === "ko" ? "프로젝트 동영상" : "Project episodes";
  return (
    <nav
      aria-label={label}
      className="episode-dots absolute inset-x-4 bottom-[calc(env(safe-area-inset-bottom)+8.25rem)] z-30 flex justify-center"
      onPointerDown={(event) => event.stopPropagation()}
      onPointerUp={(event) => event.stopPropagation()}
    >
      <div className="flex items-center justify-center">
        {Array.from({ length: count }, (_, offset) => {
          const index = start + offset;
          const edge = (offset === 0 && start > 0) || (offset === count - 1 && index < total - 1);
          const active = index + 1 === current;
          const name =
            lang === "mn"
              ? `${total} бичлэгийн ${index + 1}-р бичлэг`
              : lang === "ko"
                ? `${total}개 중 ${index + 1}번째 동영상`
                : `Episode ${index + 1} of ${total}`;
          return (
            <Button
              key={index}
              type="button"
              variant="ghost"
              size="icon"
              aria-label={name}
              aria-current={active ? "true" : undefined}
              title={name}
              className="h-6 w-[11px] min-w-0 shrink-0 rounded-full p-0 hover:bg-transparent focus-visible:ring-episode-active"
              onClick={() => {
                if (!active) onSelect(index);
              }}
            >
              <span
                aria-hidden="true"
                className={`size-[6px] shrink-0 rounded-full transition-transform ${edge ? "scale-[0.6]" : ""} ${active ? "bg-episode-active" : "bg-episode-inactive"}`}
              />
            </Button>
          );
        })}
      </div>
    </nav>
  );
});
