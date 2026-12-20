import type { ReactNode } from "react";
import { BookmarkButton } from "@/components/social/social-bookmarks";
import { Popover, PopoverTrigger } from "@/components/ui/popover";
import type { FeedAction, FeedViewProps } from "./feed-view";
import styles from "./FeedAndroid.module.css";

export function AndroidViewport({ children }: { children: ReactNode }) {
  return <main className={styles["viewport"]}>{children}</main>;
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
      <Icon aria-hidden />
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
      <div className={p.wide ? styles["cinema"] : styles["portrait"]}>
        <div data-feed-stage ref={p.stageRef} className={styles["stage"]}>
          {p.media}
        </div>
      </div>
      {p.markers && <div className={styles["markers"]}>{p.markers}</div>}
      <div className={`feed-bottom-scrim ${styles["shade"]}`} />
      {p.subtitle && (
        <p
          data-feed-subtitle
          className="pointer-events-none absolute left-3 right-16 z-30 mx-auto line-clamp-3 w-fit max-w-[calc(100%-5rem)] overflow-hidden rounded-md bg-feed-shade/75 px-3 py-1.5 text-center font-semibold leading-snug text-balance break-words hyphens-auto text-feed-ink feed-text-contrast"
          style={{
            fontSize: p.subtitleSize,
            bottom: `max(calc(var(--info-bottom) + var(--feed-info-height, 8rem) + 0.5rem), ${p.wide ? "calc(50% - 29vw + var(--dock) / 2)" : p.subtitlePosition + "%"})`,
          }}
        >
          {p.subtitle}
        </p>
      )}
      <div data-feed-rail className={styles["rail"]} inert={!p.chrome}>
        {p.actions.map((action) => (
          <AndroidAction key={action.id} action={action} />
        ))}
      </div>
      <div data-feed-info className={styles["info"]} ref={p.infoRef} inert={!p.chrome}>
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
