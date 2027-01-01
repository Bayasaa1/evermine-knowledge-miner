import type { ComponentPropsWithRef, ReactNode, Ref } from "react";
import type { FeedItem } from "@/lib/feed";
import type { Lang } from "@/lib/i18n";
import type { LucideIcon } from "lucide-react";
import type { BookmarkItem } from "@/components/social/social-bookmarks";

export type FeedAction =
  | { id: "save"; item: BookmarkItem }
  | {
      id: "mute" | "captions" | "like" | "comment" | "chat" | "team" | "share" | "robot";
      icon: LucideIcon;
      name: string;
      label?: string;
      pressed?: boolean;
      onClick?: () => void;
      settings?: ReactNode;
    };

// The player and its stateful tools are mounted once. Each view owns placement and styling.
export type FeedViewProps = {
  card: Pick<
    ComponentPropsWithRef<"section">,
    "id" | "ref" | "onPointerDown" | "onPointerUp" | "onPointerCancel"
  >;
  desktop?: {
    lang: Lang;
    index: number;
    total: number;
    active: boolean;
    upcoming: Pick<FeedItem, "id" | "title" | "poster" | "creator">[];
    goTo: (index: number) => void;
    time: string;
    nativeControls: ReactNode;
  } | undefined;
  controlsRef?: Ref<HTMLDivElement>;
  stageRef: Ref<HTMLDivElement>;
  infoRef: Ref<HTMLDivElement>;
  wide: boolean;
  backdrop?: string;
  series: boolean;
  chrome: boolean;
  media: ReactNode;
  subtitle: string | null;
  subtitlePosition: number;
  subtitleSize: number;
  markers: ReactNode;
  actions: FeedAction[];
  info: ReactNode;
  episodes: ReactNode;
  seek: ReactNode;
};
