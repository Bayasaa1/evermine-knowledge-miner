import type { ReactNode } from "react";
import { BookmarkButton } from "@/components/social/social-bookmarks";
import { Popover, PopoverTrigger } from "@/components/ui/popover";
import type { FeedAction, FeedViewProps } from "./feed-view";
import styles from "./FeedSafari.module.css";

export function SafariViewport({ children }: { children: ReactNode }) {
  return <main className={styles["viewport"]}>{children}</main>;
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
      <Icon aria-hidden />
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

/** Original phone geometry from 5d1f7833. Keep adjustments for other browsers in their own view. */
export function FeedSafari(p: FeedViewProps) {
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
      <div
        ref={p.stageRef}
        data-feed-stage
        className={p.wide ? styles["wide"] : styles["vertical"]}
      >
        {p.media}
      </div>
      {p.subtitle && (
        <p
          data-feed-subtitle
          className="pointer-events-none absolute left-3 right-16 z-30 mx-auto line-clamp-3 w-fit max-w-[calc(100%-5rem)] overflow-hidden rounded-md bg-feed-shade/75 px-3 py-1.5 text-center font-semibold leading-snug text-balance break-words hyphens-auto text-feed-ink feed-text-contrast"
          style={{
            fontSize: p.subtitleSize,
            bottom: `max(calc(var(--info-bottom) + var(--feed-info-height, 8rem) + 1rem), ${p.wide ? "calc(50% - 31vw)" : p.subtitlePosition + "%"})`,
          }}
        >
          {p.subtitle}
        </p>
      )}
      {p.markers && <div className={styles["markers"]}>{p.markers}</div>}
      <div className={`feed-bottom-scrim ${styles["scrim"]}`} />
      <div data-feed-rail className={styles["rail"]} inert={!p.chrome}>
        {p.actions.map((action) => (
          <SafariAction action={action} key={action.id} />
        ))}
      </div>
      <div ref={p.infoRef} data-feed-info className={styles["info"]} inert={!p.chrome}>
        {p.info}
      </div>
      {p.episodes}
      {p.seek && (
        <div className={styles["seek"]} inert={!p.chrome}>
          {p.seek}
        </div>
      )}
    </section>
  );
}
