import { BookmarkButton } from "@/components/social/social-bookmarks";
import { Popover, PopoverTrigger } from "@/components/ui/popover";
import type { FeedAction, FeedViewProps } from "./feed-view";
import styles from "./FeedAndroid.module.css";

export function AndroidViewport({ children, ...props }: React.ComponentProps<"main">) {
  return (
    <main {...props} className={styles["viewport"]}>
      {children}
    </main>
  );
}

function AndroidAction({ action }: { action: FeedAction }) {
  if (action.id === "save") return <BookmarkButton rail item={action.item} />;
  const Icon = action.icon;
  const button = (
    <button
      type="button"
      data-action={action.id}
      title={action.name}
      aria-label={action.name}
      aria-pressed={action.pressed}
      onClick={action.onClick}
    >
      <span data-rail-glyph aria-hidden="true">
        <Icon aria-hidden />
      </span>
      {action.label && <span>{action.label}</span>}
    </button>
  );
  if (!action.settings) return button;
  return (
    <Popover>
      <PopoverTrigger asChild>{button}</PopoverTrigger>
      {action.settings}
    </Popover>
  );
}

export function FeedAndroid(p: FeedViewProps) {
  const rail = (
    <div data-feed-rail inert={!p.chrome} className={styles["rail"]}>
      {p.actions.map((action) => (
        <AndroidAction key={action.id} action={action} />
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
              bottom: `max(calc(var(--info-bottom) + var(--feed-info-height, 8rem) + 0.5rem), ${p.subtitlePosition}%)`,
            }),
      }}
    >
      {p.subtitle}
    </p>
  ) : null;

  return (
    <section
      {...p.card}
      data-feed-platform="android"
      data-series={p.series}
      data-wide={p.wide}
      data-chrome={p.chrome}
      className={styles["card"]}
    >
      {p.wide && p.backdrop && (
        <img alt="" aria-hidden className={styles["backdrop"]} src={p.backdrop} />
      )}
      {p.wide ? (
        <div className={styles["cinema"]}>
          <div data-feed-info className={styles["infoWide"]} ref={p.infoRef} inert={!p.chrome}>
            {p.info}
          </div>
          <div data-feed-stage ref={p.stageRef} className={styles["stage"]}>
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
          <div className={styles["portrait"]}>
            <div data-feed-stage ref={p.stageRef} className={styles["stage"]}>
              {p.media}
            </div>
          </div>
          {p.markers && <div className={styles["markers"]}>{p.markers}</div>}
          {subtitleEl}
          <div data-feed-info className={styles["info"]} ref={p.infoRef} inert={!p.chrome}>
            {p.info}
          </div>
        </>
      )}
      <div className={`feed-bottom-scrim ${styles["shade"]}`} />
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
