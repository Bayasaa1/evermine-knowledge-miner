import { useEffect, useMemo, useRef, useState } from "react";
import { Link } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import * as DialogPrimitive from "@radix-ui/react-dialog";
import { ChevronLeft, ChevronRight, Loader2, Pin, PinOff, Trash2, X } from "lucide-react";
import { toast } from "sonner";
import { EntityImage } from "@/components/entity-image";
import { useAuth } from "@/hooks/use-auth";
import { loadAccountHandles } from "@/lib/account-handles";
import { deleteStory, setStoryFeatured, type UserStory } from "@/lib/community";
import { pickCopy, useLang } from "@/lib/i18n";
import { adjacentStoryIndex } from "@/lib/story-model";

const COPY = {
  en: { close: "Close stories", previous: "Previous story", next: "Next story", delete: "Delete story", confirmDelete: "Permanently delete this story? This cannot be undone.", deleted: "Story deleted", pin: "Feature on profile", unpin: "Remove from featured", failed: "Story update failed", profile: "Open creator profile" },
  mn: { close: "Story хаах", previous: "Өмнөх story", next: "Дараагийн story", delete: "Story устгах", confirmDelete: "Энэ story-г бүрмөсөн устгах уу? Үүнийг буцаах боломжгүй.", deleted: "Story устгагдлаа", pin: "Профайлд онцлох", unpin: "Онцлохоос болих", failed: "Story шинэчлэгдсэнгүй", profile: "Бүтээгчийн профайл нээх" },
  ko: { close: "스토리 닫기", previous: "이전 스토리", next: "다음 스토리", delete: "스토리 삭제", confirmDelete: "이 스토리를 영구적으로 삭제할까요? 되돌릴 수 없습니다.", deleted: "스토리를 삭제했습니다", pin: "프로필에 고정", unpin: "고정 해제", failed: "스토리를 업데이트하지 못했습니다", profile: "크리에이터 프로필 열기" },
} as const;

export function StoryViewer({ stories, initialStoryId, onClose, onChanged, onDeleted }: {
  stories: UserStory[];
  initialStoryId: string;
  onClose: () => void;
  onChanged?: () => void;
  onDeleted?: (id: string) => void;
}) {
  const { lang } = useLang();
  const t = pickCopy(COPY, lang);
  const { userId } = useAuth();
  const initial = Math.max(0, stories.findIndex((story) => story.id === initialStoryId));
  const [index, setIndex] = useState(initial);
  const [busy, setBusy] = useState(false);
  const [featured, setFeatured] = useState<Record<string, boolean>>({});
  const touchStart = useRef<number | null>(null);
  const ids = useMemo(() => [...new Set(stories.map((story) => story.userId))].sort(), [stories]);
  const { data: handles } = useQuery({
    queryKey: ["story-account-handles", ids],
    queryFn: () => loadAccountHandles(ids),
    staleTime: 5 * 60_000,
  });
  const safeIndex = Math.min(index, Math.max(0, stories.length - 1));
  const story = stories[safeIndex];

  useEffect(() => {
    if (!stories.length) onClose();
    else if (index !== safeIndex) setIndex(safeIndex);
  }, [stories.length, index, safeIndex, onClose]);

  useEffect(() => {
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    const keydown = (event: KeyboardEvent) => {
      if (event.key === "Escape") onClose();
      if (event.key === "ArrowLeft") setIndex((current) => adjacentStoryIndex(current, -1, stories.length));
      if (event.key === "ArrowRight") setIndex((current) => adjacentStoryIndex(current, 1, stories.length));
    };
    window.addEventListener("keydown", keydown);
    return () => {
      document.body.style.overflow = previousOverflow;
      window.removeEventListener("keydown", keydown);
    };
  }, [onClose, stories.length]);

  if (!story) return null;
  const isOwner = story.userId === userId;
  const isFeatured = featured[story.id] ?? story.isFeatured;
  const handle = handles?.get(story.userId);
  const move = (direction: -1 | 1) => setIndex((current) => adjacentStoryIndex(current, direction, stories.length));
  const remove = async () => {
    if (!isOwner || busy || !window.confirm(t.confirmDelete)) return;
    setBusy(true);
    try {
      await deleteStory(story.id);
      toast.success(t.deleted);
      onDeleted?.(story.id);
      onChanged?.();
      onClose();
    } catch (error) { toast.error(error instanceof Error ? error.message : t.failed); }
    finally { setBusy(false); }
  };
  const toggleFeatured = async () => {
    if (!isOwner || busy) return;
    setBusy(true);
    try {
      await setStoryFeatured(story.id, !isFeatured);
      setFeatured((current) => ({ ...current, [story.id]: !isFeatured }));
      onChanged?.();
    } catch (error) { toast.error(error instanceof Error ? error.message : t.failed); }
    finally { setBusy(false); }
  };
  const creator = <span className="flex min-w-0 items-center gap-2">
    <EntityImage kind="user" entityId={story.userId} src={story.authorAvatar} name={story.authorName} className="size-8 rounded-full text-[10px]" />
    <span className="min-w-0"><span className="block truncate text-sm font-semibold">{story.authorName}</span><time className="block text-[11px] text-muted-foreground" dateTime={story.createdAt}>{new Date(story.createdAt).toLocaleString(lang, { month: "short", day: "numeric", hour: "2-digit", minute: "2-digit" })}</time></span>
  </span>;

  return <DialogPrimitive.Root open onOpenChange={(open) => { if (!open) onClose(); }}>
    <DialogPrimitive.Portal>
      <DialogPrimitive.Overlay className="fixed inset-0 z-[100] bg-background/80" />
      <DialogPrimitive.Content className="fixed inset-0 z-[100] flex flex-col bg-background text-foreground outline-none" onTouchStart={(event) => { touchStart.current = event.touches[0]?.clientY ?? null; }} onTouchEnd={(event) => { const start = touchStart.current; const end = event.changedTouches[0]?.clientY; if (start !== null && end !== undefined && end - start > 90) onClose(); touchStart.current = null; }}>
        <DialogPrimitive.Title className="sr-only">{story.authorName}</DialogPrimitive.Title>
        <DialogPrimitive.Description className="sr-only">{story.caption || story.authorName}</DialogPrimitive.Description>
    <div className="mx-auto flex w-full max-w-2xl flex-1 flex-col px-3 pb-[calc(env(safe-area-inset-bottom)+16px)] pt-[calc(env(safe-area-inset-top)+12px)]">
      <div className="flex gap-1" aria-hidden="true">{stories.map((item, itemIndex) => <span key={item.id} className="h-0.5 flex-1 overflow-hidden rounded-full bg-muted"><span className={`block h-full ${itemIndex <= safeIndex ? "w-full bg-primary" : "w-0"}`} /></span>)}</div>
      <header className="flex min-h-16 items-center gap-2 py-2">
        {handle ? <Link to="/u/$handle" params={{ handle }} aria-label={t.profile} className="min-w-0 flex-1 rounded-lg hover:bg-muted/60">{creator}</Link> : <div className="min-w-0 flex-1">{creator}</div>}
        {isOwner && <button type="button" disabled={busy} onClick={() => void toggleFeatured()} aria-label={isFeatured ? t.unpin : t.pin} title={isFeatured ? t.unpin : t.pin} className="flex size-10 shrink-0 items-center justify-center rounded-full text-muted-foreground hover:bg-muted hover:text-foreground disabled:opacity-50">{busy ? <Loader2 className="size-4 animate-spin" /> : isFeatured ? <PinOff className="size-4" /> : <Pin className="size-4" />}</button>}
        {isOwner && <button type="button" disabled={busy} onClick={() => void remove()} aria-label={t.delete} title={t.delete} className="flex size-10 shrink-0 items-center justify-center rounded-full text-muted-foreground hover:bg-muted hover:text-foreground disabled:opacity-50"><Trash2 className="size-4" /></button>}
        <button type="button" autoFocus onClick={onClose} aria-label={t.close} className="flex size-10 shrink-0 items-center justify-center rounded-full hover:bg-muted"><X className="size-5" /></button>
      </header>
      <div className="relative flex min-h-0 flex-1 items-center justify-center overflow-hidden rounded-2xl border border-border bg-card">
        {story.mediaKind === "video" ? <video key={story.id} src={story.mediaUrl ?? undefined} controls autoPlay playsInline className="max-h-full w-full object-contain" /> : <img key={story.id} src={story.mediaUrl ?? undefined} alt={story.caption || story.authorName} className="max-h-full w-full object-contain" />}
        <button type="button" disabled={safeIndex === 0} onClick={() => move(-1)} aria-label={t.previous} className="absolute inset-y-16 left-0 flex w-1/3 items-center justify-start px-2 text-muted-foreground disabled:opacity-0"><ChevronLeft className="size-7" /></button>
        <button type="button" disabled={safeIndex === stories.length - 1} onClick={() => move(1)} aria-label={t.next} className="absolute inset-y-16 right-0 flex w-1/3 items-center justify-end px-2 text-muted-foreground disabled:opacity-0"><ChevronRight className="size-7" /></button>
      </div>
      {story.caption && <p className="max-h-24 overflow-y-auto px-3 py-4 text-center text-sm leading-6">{story.caption}</p>}
    </div>
      </DialogPrimitive.Content>
    </DialogPrimitive.Portal>
  </DialogPrimitive.Root>;
}
