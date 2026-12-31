import { useEffect, useRef, useState } from "react";
import { ChevronDown, ChevronUp, Maximize, Minimize, Play } from "lucide-react";
import { EntityImage } from "@/components/entity-image";
import { BookmarkButton } from "@/components/social/social-bookmarks";
import { Popover, PopoverTrigger } from "@/components/ui/popover";
import { pickCopy } from "@/lib/i18n";
import type { FeedAction, FeedViewProps } from "./feed-view";
import "./FeedDesktop.css";

const COPY = {
  en: {
    feed: "For you",
    previous: "Previous video",
    next: "Next video",
    upcoming: "Up next",
    expand: "Full screen",
    exit: "Exit full screen",
  },
  mn: {
    feed: "Танд зориулсан",
    previous: "Өмнөх бичлэг",
    next: "Дараагийн бичлэг",
    upcoming: "Дараагийн бичлэгүүд",
    expand: "Бүтэн дэлгэц",
    exit: "Бүтэн дэлгэцээс гарах",
  },
  ko: {
    feed: "추천",
    previous: "이전 동영상",
    next: "다음 동영상",
    upcoming: "다음 동영상",
    expand: "전체 화면",
    exit: "전체 화면 종료",
  },
};

export function DesktopViewport({ children, ...props }: React.ComponentProps<"main">) {
  return (
    <main
      {...props}
      className="h-dvh snap-y snap-mandatory overflow-y-auto overscroll-contain [scrollbar-width:none]"
    >
      {children}
    </main>
  );
}

function DesktopAction({ action }: { action: FeedAction }) {
  if (action.id === "save")
    return <BookmarkButton rail className="desk-action" item={action.item} />;
  const Icon = action.icon;
  const button = (
    <button
      type="button"
      data-action={action.id}
      onClick={action.onClick}
      title={action.name}
      aria-label={action.name}
      aria-pressed={action.pressed}
      className="desk-action"
    >
      <Icon aria-hidden className={action.id === "like" && action.pressed ? "fill-current" : ""} />
      {action.id !== "captions" && action.label && (
        <span>{action.id === "chat" ? action.name : action.label}</span>
      )}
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

export function FeedDesktop(p: FeedViewProps) {
  const d = p.desktop;
  const t = pickCopy(COPY, d?.lang ?? "en");
  const player = useRef<HTMLDivElement>(null);
  const [full, setFull] = useState(false);
  const [canExpand, setCanExpand] = useState(false);
  useEffect(() => {
    if (!d?.active) return;
    setCanExpand(document.fullscreenEnabled);
    const sync = () => setFull(document.fullscreenElement === player.current);
    sync();
    document.addEventListener("fullscreenchange", sync);
    return () => document.removeEventListener("fullscreenchange", sync);
  }, [d?.active]);
  const goTo = d?.goTo;
  const index = d?.index;
  useEffect(() => {
    if (!d?.active || !goTo || index === undefined) return;
    const navigate = (event: KeyboardEvent) => {
      if (
        event.defaultPrevented ||
        event.altKey ||
        event.ctrlKey ||
        event.metaKey ||
        event.shiftKey ||
        document.fullscreenElement ||
        document.querySelector('[role="dialog"]')
      )
        return;
      if (event.target !== document.body && event.target !== player.current?.closest("main"))
        return;
      if (event.key !== "ArrowDown" && event.key !== "ArrowUp") return;
      event.preventDefault();
      goTo(index + (event.key === "ArrowDown" ? 1 : -1));
    };
    document.addEventListener("keydown", navigate);
    return () => document.removeEventListener("keydown", navigate);
  }, [d?.active, goTo, index]);

  const chat = p.actions.find((a) => a.id === "chat");
  const playback = p.actions.filter((a) => a.id === "mute" || a.id === "captions");
  const social = p.actions.filter((a) => a !== chat && !playback.includes(a));
  const hidden = !p.chrome;
  return (
    <section {...p.card} data-feed-platform="desktop" className="desk-card" data-focus={hidden}>
      <header inert={hidden} className="desk-heading">
        <h1>{t.feed}</h1>
        {d && (
          <div className="flex items-center gap-2">
            <button
              type="button"
              aria-label={t.previous}
              title={t.previous}
              disabled={!d.index}
              onClick={() => d.goTo(d.index - 1)}
            >
              <ChevronUp />
            </button>
            <button
              type="button"
              aria-label={t.next}
              title={t.next}
              disabled={d.index + 1 >= d.total}
              onClick={() => d.goTo(d.index + 1)}
            >
              <ChevronDown />
            </button>
          </div>
        )}
      </header>
      <div ref={player} className="desk-player">
        <div className="desk-screen">
          <div ref={p.stageRef} data-feed-stage data-wide={p.wide} className="desk-stage">
            {p.media}
            {p.subtitle && (
              <p
                data-feed-subtitle
                className="pointer-events-none absolute inset-x-4 z-30 mx-auto line-clamp-3 w-fit max-w-[90%] rounded-md bg-black/80 px-3 py-1.5 text-center font-semibold leading-snug text-balance break-words text-white"
                style={{ bottom: `${p.subtitlePosition}%`, fontSize: p.subtitleSize }}
              >
                {p.subtitle}
              </p>
            )}
          </div>
        </div>
        <div className="desk-controls" inert={hidden}>
          {p.seek}
          <div className="desk-transport">
            <div ref={p.controlsRef} data-player-controls>
              {d?.nativeControls}
            </div>
            {playback.map((a) => (
              <DesktopAction key={a.id} action={a} />
            ))}
            {d?.time && <span className="desk-time">{d.time}</span>}
            {d?.active && canExpand && (
              <button
                type="button"
                className="desk-action ml-auto"
                aria-label={full ? t.exit : t.expand}
                title={full ? t.exit : t.expand}
                onClick={() =>
                  void (
                    full ? document.exitFullscreen() : player.current?.requestFullscreen()
                  )?.catch(() => setFull(false))
                }
              >
                {full ? <Minimize /> : <Maximize />}
              </button>
            )}
          </div>
        </div>
      </div>
      <aside inert={hidden} className="desk-panel">
        <div ref={p.infoRef} data-feed-info>
          {p.info}
        </div>
        {chat && <DesktopAction action={chat} />}
        <div data-feed-rail className="desk-social">
          {social.map((a) => (
            <DesktopAction key={a.id} action={a} />
          ))}
        </div>
        {p.episodes}
        {p.markers && <div className="desk-markers">{p.markers}</div>}
        {!!d?.upcoming.length && (
          <div className="desk-queue">
            <h2>{t.upcoming}</h2>
            {d.upcoming.map((video, offset) => (
              <button
                key={d.index + offset + 1}
                type="button"
                onClick={() => d.goTo(d.index + 1 + offset)}
              >
                <span className="relative">
                  <EntityImage
                    kind="video"
                    src={video.poster}
                    name={video.title}
                    className="aspect-video w-full rounded-lg"
                  />
                  <Play
                    aria-hidden
                    className="absolute bottom-1.5 left-1.5 size-4 fill-white drop-shadow-md"
                  />
                </span>
                <span className="min-w-0">
                  <span className="line-clamp-2 text-sm font-medium leading-snug">
                    {video.title}
                  </span>
                  <span className="mt-1 block truncate text-xs text-white/65">{video.creator}</span>
                </span>
              </button>
            ))}
          </div>
        )}
      </aside>
    </section>
  );
}
