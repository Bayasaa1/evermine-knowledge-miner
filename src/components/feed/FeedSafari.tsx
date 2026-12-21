import { BookmarkButton } from "@/components/social/social-bookmarks";
import { Popover, PopoverTrigger } from "@/components/ui/popover";
import type { FeedAction, FeedViewProps } from "./feed-view";
import styles from "./FeedSafari.module.css";

export function SafariViewport({ children, ...props }: React.ComponentProps<"main">) {
  return (
    <main {...props} className={styles["viewport"]}>
      {children}
    </main>
  );
}

function SafariAction({ action }: { action: FeedAction }) {
  if (action.id === "save") return <BookmarkButton rail item={action.item} />;
  const Icon = action.icon;
  const button = (
    <button
      type="button"
      aria-label={action.name}
      title={action.name}
      onClick={action.onClick}
      aria-pressed={action.pressed}
      data-action={action.id}
    >
      <span data-rail-glyph aria-hidden="true">
        <Icon aria-hidden />
      </span>
      {action.label && <span>{action.label}</span>}
    </button>
  );
  return action.settings ? (
    <Popover>
      <PopoverTrigger asChild>{button}</PopoverTrigger>
      {action.settings}
    </Popover>
  ) : (
    button
  );
}

export function FeedSafari(p: FeedViewProps) {
  const rail = (
    <div data-feed-rail inert={!p.chrome} className={styles["rail"]}>
      {p.actions.map((action) => (
        <SafariAction action={action} key={action.id} />
      ))}
    </div>
  );
  const subtitleEl = p.subtitle ? (
    <p
      data-feed-subtitle
      className={p.wide ? styles["subtitleWide"] : styles["subtitlePortrait"]}
      style={{
        fontSize: p.subtitleSize,
        ...(p.wide
          ? {}
          : {
              bottom: `max(calc(var(--info-bottom) + var(--feed-info-height, 8rem) + 0.75rem), ${p.subtitlePosition}%)`,
            }),
      }}
    >
      {p.subtitle}
    </p>
  ) : null;

  return (
    <section
      {...p.card}
      data-feed-platform="safari"
      data-series={p.series}
      data-wide={p.wide}
      data-chrome={p.chrome}
      className={styles["card"]}
    >
      {p.wide && p.backdrop && (
        <img alt="" aria-hidden className={styles["backdrop"]} src={p.backdrop} />
      )}
      {p.wide ? (
        <div className={styles["wideStack"]}>
          <div ref={p.infoRef} data-feed-info className={styles["infoWide"]} inert={!p.chrome}>
            {p.info}
          </div>
          <div ref={p.stageRef} data-feed-stage className={styles["wide"]}>
            {p.media}
          </div>
          <div className={styles["footer"]}>
            <div className={styles["belowVideo"]}>
              {subtitleEl}
              <div ref={p.controlsRef} data-player-controls inert={!p.chrome} />
              {p.markers && <div className={styles["markersWide"]}>{p.markers}</div>}
            </div>
            {rail}
          </div>
        </div>
      ) : (
        <>
          <div ref={p.stageRef} data-feed-stage className={styles["vertical"]}>
            {p.media}
          </div>
          {subtitleEl}
          {p.markers && <div className={styles["markers"]}>{p.markers}</div>}
          <div ref={p.infoRef} data-feed-info className={styles["info"]} inert={!p.chrome}>
            {p.info}
          </div>
        </>
      )}
      <div className={`feed-bottom-scrim ${styles["scrim"]}`} />
      {!p.wide && rail}
      {p.episodes}
      {p.seek && (
        <div className={styles["seek"]} inert={!p.chrome}>
          {p.seek}
        </div>
      )}
    </section>
  );
}
