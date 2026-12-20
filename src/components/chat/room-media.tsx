import { useEffect, useRef, useState } from "react";
import { ExternalLink, ImageOff } from "lucide-react";
import { startVisibleInterval } from "@/hooks/use-visible-interval";
import { roomMediaUrl, type RoomAttachment, type RoomAvatarParticipant } from "@/lib/chat-rooms";
import { SharedContentCard } from "@/components/chat/shared-content-card";
import { EntityImage } from "@/components/entity-image";
import type { ShareContent } from "@/lib/share-content";

export function RoomMedia({ attachment, onMind, openLabel, onAdd, compact = false }: { attachment: RoomAttachment; onMind: (id: string) => void; openLabel: string; onAdd?: (content: ShareContent) => void; compact?: boolean }) {
  const [url, setUrl] = useState("");
  const [error, setError] = useState(false);
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const resumeRef = useRef<{ t: number; playing: boolean } | null>(null);
  const path = attachment.kind === "mind" ? "" : attachment.path;
  useEffect(() => {
    let live = true;
    let refreshing = false;
    setUrl(""); setError(false);
    const refresh = () => { if (path && !refreshing) { refreshing = true; void roomMediaUrl(path).then((u) => {
      if (!live) return;
      // The signed URL rotates every 50s; remember playback position so the video does not restart.
      const v = videoRef.current;
      if (v && v.currentTime > 0) resumeRef.current = { t: v.currentTime, playing: !v.paused };
      setUrl(u);
    }).catch(() => { if (live) setError(true); }).finally(() => { refreshing = false; }); } };
    refresh();
    const stopTimer = path ? startVisibleInterval(refresh, 50 * 1000) : () => {};
    return () => { live = false; stopTimer(); };
  }, [path]);
  if (attachment.kind === "mind" && attachment.share) return <div className="my-2"><SharedContentCard content={attachment.share} onMind={onMind} {...(onAdd ? { onAdd } : {})} /></div>;
  if (attachment.kind === "mind") return <div className="my-2"><SharedContentCard content={{ kind: attachment.mindId.startsWith("project:") ? "project" : "mind", id: attachment.mindId, mindId: attachment.mindId, title: attachment.name, url: `https://evermind.pages.dev/search?q=${encodeURIComponent(attachment.name)}` }} onMind={onMind} {...(onAdd ? { onAdd } : {})} /></div>;
  if (error) return <div className="flex items-center gap-2 py-3 text-muted-foreground"><ImageOff className="h-4 w-4" />{attachment.name}</div>;
  if (!url) return <div aria-label={attachment.name} className={`${compact ? "h-20 w-24" : "my-2 h-32"} animate-pulse rounded-lg bg-muted`} />;
  return attachment.kind === "image"
    ? <a href={url} target="_blank" rel="noopener noreferrer" aria-label={openLabel}><img src={url} alt={attachment.name} loading="lazy" onError={() => setError(true)} className={compact ? "h-20 w-24 rounded-lg object-cover" : "my-2 max-h-80 w-full rounded-lg object-contain"} /></a>
    : <video ref={videoRef} src={url} controls playsInline preload="metadata" className={compact ? "h-20 w-24 rounded-lg object-cover" : "my-2 max-h-80 w-full rounded-lg"} onLoadedMetadata={() => {
        const r = resumeRef.current;
        if (r && videoRef.current) {
          videoRef.current.currentTime = r.t;
          if (r.playing) void videoRef.current.play().catch(() => {});
          resumeRef.current = null;
        }
      }} />;
}

export function StackedRoomAvatars({ items, title, className = "h-10 w-10" }: { items: RoomAvatarParticipant[]; title: string; className?: string }) {
  const [first, second] = items.slice(0, 2);
  if (!first) return <EntityImage kind="room" name={title} className={`${className} rounded-full`} />;
  if (!second) return <EntityImage kind={first.kind} entityId={first.entityId} src={first.src} name={first.name} className={`${className} rounded-full`} />;
  return <span role="img" aria-label={title} className={`relative inline-block shrink-0 ${className}`}>
    {[first, second].map((item, index) => <EntityImage key={item.key} kind={item.kind} entityId={item.entityId} src={item.src} name={item.name}
      className={`absolute h-[72%] w-[72%] rounded-full border-2 border-background text-xs ${index === 0 ? "left-0 top-0" : "bottom-0 right-0"}`} />)}
  </span>;
}

export function RoomAvatar({ path, title, className = "h-10 w-10", participants = [] }: { path: string | null; title: string; className?: string; participants?: RoomAvatarParticipant[] }) {
  const [url, setUrl] = useState("");
  useEffect(() => {
    let live = true;
    setUrl("");
    if (path) void roomMediaUrl(path).then((u) => { if (live) setUrl(u); }).catch(() => {});
    return () => { live = false; };
  }, [path]);
  const items = [...(url ? [{ key: `room:${path}`, name: title, kind: "room" as const, src: url }] : []), ...participants];
  return <StackedRoomAvatars items={items} title={title} className={className} />;
}

export function SharedLink({ url, openLabel }: { url: string; openLabel: string }) {
  let parsed: URL;
  try { parsed = new URL(url); } catch { return null; }
  if (!["https:", "http:"].includes(parsed.protocol)) return null;
  const youtube = ["www.youtube.com", "youtube.com", "m.youtube.com", "youtu.be"].includes(parsed.hostname);
  const id = parsed.hostname === "youtu.be" ? parsed.pathname.slice(1) : parsed.searchParams.get("v") || parsed.pathname.match(/\/(?:shorts|embed)\/([\w-]+)/)?.[1];
  return <a href={parsed.href} target="_blank" rel="noopener noreferrer" className="my-2 flex min-w-0 flex-col overflow-hidden rounded-lg border border-border bg-background text-foreground">
    {youtube && id && /^[\w-]{11}$/.test(id) && <EntityImage kind="video" src={`https://i.ytimg.com/vi/${id}/hqdefault.jpg`} className="aspect-video w-full" />}
    <span className="flex items-center gap-2 p-3 text-xs"><ExternalLink className="h-3 w-3 shrink-0" /><span className="min-w-0 truncate">{openLabel} · {parsed.hostname}</span></span>
  </a>;
}