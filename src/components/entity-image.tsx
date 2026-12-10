import { createContext, useContext, useEffect, useRef, useState, type CSSProperties } from "react";
import { useQuery } from "@tanstack/react-query";
import { Bot, Users, Video } from "lucide-react";
import { loadAvatarImages } from "@/lib/avatar-directory";
import { resolvedImageCandidates, imageInitials, type ImageKind } from "@/lib/avatar-image";

export const ImageAccountContext = createContext<{ userId: string | null; ready: boolean }>({ userId: null, ready: false });

export function EntityImage({ kind = "user", entityId, src, thumbnail, ownerAvatar, name = "", className = "h-full w-full", imageClassName = "", imageStyle, }: {
  kind?: ImageKind; entityId?: string | null | undefined; src?: string | null | undefined;
  thumbnail?: string | null | undefined; ownerAvatar?: string | null | undefined;
  name?: string; className?: string; imageClassName?: string; imageStyle?: CSSProperties;
}) {
  const { userId, ready } = useContext(ImageAccountContext);
  const [failed, setFailed] = useState<string[]>([]);
  const element = useRef<HTMLSpanElement>(null);
  const [visible, setVisible] = useState(false);
  useEffect(() => {
    if (!element.current) return;
    const observer = new IntersectionObserver(([entry]) => setVisible(entry?.isIntersecting ?? false), { rootMargin: "150px" });
    observer.observe(element.current);
    return () => observer.disconnect();
  }, []);
  const { data } = useQuery({
    queryKey: ["entity-images", userId, kind, entityId],
    queryFn: () => loadAvatarImages(kind, entityId ?? ""),
    enabled: ready && visible && !!entityId && kind !== "room" && kind !== "video",
    staleTime: 60_000, refetchOnWindowFocus: true, retry: false,
  });
  const candidates = resolvedImageCandidates(kind, data, src, thumbnail, ownerAvatar);
  const image = candidates.find((candidate) => !failed.includes(candidate));
  const reject = (url: string) => setFailed((previous) => previous.includes(url) ? previous : [...previous, url]);
  return <span ref={element} className={`relative inline-flex shrink-0 items-center justify-center overflow-hidden bg-muted text-muted-foreground ${className}`}>
    {image ? <img key={image} src={image} alt={name} loading="lazy" decoding="async" className={`h-full w-full object-cover ${imageClassName}`} style={imageStyle}
      onError={() => reject(image)} onLoad={(event) => { if (image.includes("i.ytimg.com/") && event.currentTarget.naturalWidth <= 120) reject(image); }} />
      : kind === "user" ? imageInitials(name) : kind === "video" ? <Video className="size-5" /> : kind === "room" ? <Users className="size-5" /> : <Bot className="size-5" />}
  </span>;
}