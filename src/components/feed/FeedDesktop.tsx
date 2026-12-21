import { BookmarkButton } from "@/components/social/social-bookmarks";
import { Button } from "@/components/ui/button";
import { Popover, PopoverTrigger } from "@/components/ui/popover";
import type { FeedAction, FeedViewProps } from "./feed-view";

export function DesktopViewport({ children, ...props }: React.ComponentProps<"main">) {
  return (
    <main {...props} className="h-[100dvh] snap-y snap-mandatory overflow-y-scroll [&_[data-feed-video]]:h-full [&_[data-feed-video]]:w-full [&_[data-feed-video]]:object-cover md:[&_[data-feed-video]]:object-contain md:[&_[data-feed-video]]:bg-black">
      {children}
    </main>
  );
}

const railBtn =
  "h-12 w-12 shrink-0 flex-col justify-start gap-1 rounded-full border border-white/10 bg-black/60 backdrop-blur-md p-0 pt-1 text-feed-ink hover:bg-black/80 hover:text-feed-ink feed-icon-contrast [&_svg]:size-6";
const railIcon = "h-6 w-6 stroke-[2.2]";
const railLabel =
  "block w-max whitespace-nowrap text-center text-xs font-medium leading-3 text-feed-muted";

function DesktopAction({ action }: { action: FeedAction }) {
  if (action.id === "save") return <BookmarkButton rail className={railBtn} item={action.item} />;
  const Icon = action.icon;
  const button = (
    <Button
      variant="ghost"
      type="button"
      onClick={action.onClick}
      title={action.name}
      aria-label={action.name}
      aria-pressed={action.pressed}
      className={action.id === "captions" && !action.pressed ? railBtn + " opacity-50" : railBtn}
    >
      <Icon
        className={action.id === "like" && action.pressed ? railIcon + " fill-current" : railIcon}
      />
      {action.label && <span className={railLabel}>{action.label}</span>}
    </Button>
  );
  if (!action.settings) return button;
  return (
    <Popover>
      <PopoverTrigger asChild>{button}</PopoverTrigger>
      {action.settings}
    </Popover>
  );
}

export function FeedDesktop({
  card,
  wide,
  series,
  chrome,
  controlsRef,
  stageRef,
  media,
  subtitle,
  subtitleSize,
  subtitlePosition,
  markers,
  actions,
  infoRef,
  info,
  episodes,
  seek,
}: FeedViewProps) {
  const chromeCls = chrome ? "opacity-100" : "pointer-events-none opacity-0";
  return (
    <section
      {...card}
      data-feed-platform="desktop"
      className="relative flex h-[100dvh] w-full snap-start items-center justify-center overflow-hidden bg-feed-canvas text-feed-ink"
    >
      <div
        ref={stageRef}
        data-feed-stage
        className={
          wide
            ? "relative w-full shrink-0 overflow-hidden rounded-xl [aspect-ratio:16/9] @container md:h-auto md:w-[min(calc((100dvh-2rem)*16/9),94%)] md:rounded-lg md:border md:border-white/10 md:shadow-2xl"
            : "relative h-[100dvh] w-full overflow-hidden @container md:h-auto md:w-[min(calc((100dvh-2rem)*9/16),92vw)] md:shrink-0 md:rounded-lg md:border md:border-white/10 md:shadow-2xl md:[aspect-ratio:9/16] 2xl:w-[min(calc((100dvh-3rem)*9/16),92vw)]"
        }
      >
        {media}
      </div>
      {subtitle && (
        <p
          data-feed-subtitle
          className="pointer-events-none absolute left-3 right-16 z-30 mx-auto line-clamp-3 w-fit max-w-[calc(100%-5rem)] overflow-hidden rounded-md bg-feed-shade/75 px-3 py-1.5 text-center font-semibold leading-snug text-balance break-words hyphens-auto text-feed-ink feed-text-contrast"
          style={{
            bottom: `max(calc(env(safe-area-inset-bottom) + ${series ? "10rem" : "7.5rem"} + var(--feed-info-height, 8rem) + 1rem), ${wide ? "calc(50% - 31vw)" : `${subtitlePosition}%`})`,
            fontSize: `${subtitleSize}px`,
          }}
        >
          {subtitle}
        </p>
      )}
      {markers && (
        <div
          className={`pointer-events-none absolute left-3 z-20 flex max-w-[58%] items-center gap-1.5 transition-opacity duration-500 ${chromeCls}`}
          style={{ top: `calc(env(safe-area-inset-top) + ${wide ? "10rem" : "4rem"})` }}
        >
          {markers}
        </div>
      )}
      <div
        className={`pointer-events-none absolute inset-x-0 bottom-0 h-[45%] feed-bottom-scrim transition-opacity duration-500 ${chromeCls}`}
      />

      {/* Right action rail — floating icon buttons that fade with everything else */}
      <div
        inert={!chrome}
        data-feed-rail
        className={`absolute right-2 z-30 flex w-12 max-h-[calc(100dvh-14rem)] overflow-y-auto [scrollbar-width:none] flex-col items-center gap-2 md:gap-4 transition-opacity duration-500 ${chromeCls}`}
        style={{ bottom: "calc(env(safe-area-inset-bottom) + 10rem)" }}
      >
        {actions.map((action) => (
          <DesktopAction key={action.id} action={action} />
        ))}
      </div>
      <div
        ref={infoRef}
        inert={!chrome}
        data-feed-info
        className={`pointer-events-none absolute inset-x-0 z-30 px-3 pr-20 md:pr-16 transition-opacity duration-500 ${chromeCls}`}
        style={{
          bottom: episodes
            ? "calc(env(safe-area-inset-bottom) + 10rem)"
            : "calc(env(safe-area-inset-bottom) + 7.5rem)",
        }}
      >
        {info}
      </div>
      <div ref={controlsRef} data-player-controls className="absolute inset-x-16 top-5 z-30" inert={!chrome} />
      {episodes}
      {seek && (
        <div
          inert={!chrome}
          className={`pointer-events-none absolute inset-x-0 z-30 px-4 transition-opacity duration-500 ${chromeCls}`}
          style={{ bottom: "calc(env(safe-area-inset-bottom) + 5.25rem)" }}
        >
          {seek}
        </div>
      )}
    </section>
  );
}
