import { profileSearch, type ProfileTab } from "./profile-search";
export interface NotificationLinkInput {
  kind?: string;
  href?: string;
  roomId?: string | null;
  actorHandle?: string | null;
  projectId?: string | null;
  mindId?: string | null;
  videoId?: string | null;
  postId?: string | null;
  deleted?: boolean;
}
const pages = [
  "/",
  "/search",
  "/chats",
  "/chats/assistant",
  "/community",
  "/creator",
  "/mining",
  "/keys",
  "/profile",
  "/settings",
  "/auth",
] as const;
type Page = (typeof pages)[number];
export type ResolvedNotificationLink = { href: string } & (
  | { to: "/profile"; search: { tab: ProfileTab; create?: "persona" }; params?: never }
  | { to: Page; params?: never; search?: never }
  | { to: "/"; search: { video: string; project?: string }; params?: never }
  | { to: "/settings"; search: { panel: "connectors" | "earnings" }; params?: never }
  | { to: "/project/$id" | "/persona/$id"; params: { id: string }; search?: never }
  | { to: "/u/$handle"; params: { handle: string }; search?: never }
  | { to: "/chats/$roomId"; params: { roomId: string }; search?: never }
);
function uuid(id?: string | null): id is string {
  return !!id && /^[a-f\d]{8}-(?:[a-f\d]{4}-){3}[a-f\d]{12}$/i.test(id);
}
const page = (to: Page): ResolvedNotificationLink => ({ to, href: to });
function target(mind?: string | null): ResolvedNotificationLink {
  const id = mind?.replace(/^(project|persona):/, "");
  if (!uuid(id)) return page("/profile");
  const persona = mind?.startsWith("persona:");
  return {
    to: persona ? "/persona/$id" : "/project/$id",
    params: { id },
    href: (persona ? "/persona/" : "/project/") + id,
  };
}
export function resolveNotificationHref(n: NotificationLinkInput): ResolvedNotificationLink {
  const { kind, roomId, actorHandle: handle, projectId, videoId } = n;
  switch (kind) {
    case "chat":
    case "dm":
    case "room_message":
    case "room_turn":
      return uuid(roomId)
        ? { to: "/chats/$roomId", params: { roomId }, href: "/chats/" + roomId }
        : page("/chats");
    case "assistant":
    case "agent_run":
    case "agent_approval":
      return page("/chats/assistant");
    case "post":
    case "comment":
    case "like":
    case "reply":
      return page("/community");
    case "user":
    case "follower":
    case "friend":
      return handle && /^[\w-][\w.-]{0,31}$/.test(handle)
        ? { to: "/u/$handle", params: { handle }, href: "/u/" + handle }
        : page("/profile");
    case "mind":
    case "persona":
    case "project":
    case "creator_update":
    case "mind_update":
      return n.deleted ? page("/profile") : target(uuid(projectId) ? projectId : n.mindId);
    case "video": {
      if (!videoId || (!uuid(videoId) && !/^[\w-]{11}$/.test(videoId))) return page("/");
      const search = { video: videoId, ...(uuid(projectId) ? { project: projectId } : {}) };
      return { to: "/", search, href: "/?" + new URLSearchParams(search) };
    }
    case "mining_running":
    case "mining_queued":
    case "mining_paused":
    case "mining_paused_quota":
    case "mining_paused_user":
    case "mining_error":
    case "mining_abandoned":
      return page("/mining");
    case "mining_done":
      return !n.deleted && uuid(projectId) ? target(projectId) : page("/profile");
    case "missing_key":
    case "setup_key":
    case "quota":
      return page("/keys");
    case "connector":
    case "purchase":
    case "subscription":
    case "payout":
    case "earnings": {
      const panel = kind === "connector" ? "connectors" : "earnings";
      return { to: "/settings", search: { panel }, href: "/settings?panel=" + panel };
    }
    default: {
      const href = n.href ?? "";
      if (!/^\/(?!\/)/.test(href) || href.includes("\\")) return page("/");
      const [path = "", query] = href.split("#")[0]!.split("?");
      const q = new URLSearchParams(query);
      if (path === "/" && q.has("mind")) {
        const link = target(q.get("mind"));
        return link.to === "/profile" || n.deleted ? page("/") : link;
      }
      if (path === "/" && q.has("video"))
        return resolveNotificationHref({
          kind: "video",
          videoId: q.get("video"),
          projectId: q.get("project"),
        });
      if (path === "/settings" && ["connectors", "earnings"].includes(q.get("panel") ?? ""))
        return resolveNotificationHref({
          kind: q.get("panel") === "connectors" ? "connector" : "earnings",
        });
      if (path === "/profile" || path === "/vaults") {
        const { tab, create } = profileSearch({ tab: q.get("tab"), create: q.get("create") });
        if (!tab) return page("/profile");
        const search = create ? { tab, create } : { tab };
        return { to: "/profile", search, href: "/profile?" + new URLSearchParams(search) };
      }
      const direct = pages.find((p) => p === path);
      if (direct) return page(direct);
      const [, route, id, extra] = path.split("/");
      if (extra === undefined && id) {
        if ((route === "project" || route === "persona") && uuid(id) && !n.deleted)
          return target(route + ":" + id);
        if (route === "chats" && uuid(id))
          return resolveNotificationHref({ kind: "chat", roomId: id });
        if (route === "u") return resolveNotificationHref({ kind: "user", actorHandle: id });
      }
      return page("/");
    }
  }
}
