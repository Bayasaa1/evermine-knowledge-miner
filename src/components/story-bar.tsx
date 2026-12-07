import { useCallback, useEffect, useRef, useState } from "react";
import { Plus } from "lucide-react";
import { startVisibleInterval } from "@/hooks/use-visible-interval";
import { toast } from "sonner";

import { StoryViewer } from "@/components/story-viewer";
import { createStory, listActiveStories, type UserStory } from "@/lib/community";
import { useAuth } from "@/hooks/use-auth";
import { pickCopy, useLang } from "@/lib/i18n";

const copy = {
  en: {
    yourStory: "Your story",
    signIn: "Sign in to post a story",
    posted: "Story posted — it stays active for 24 hours",
    failed: "Could not post your story",
    addStory: "Add story",
  },
  mn: {
    yourStory: "Таны story",
    signIn: "Story тавихын тулд нэвтэрнэ үү",
    posted: "Story нийтлэгдлээ — 24 цаг идэвхтэй байна",
    failed: "Story нийтэлж чадсангүй",
    addStory: "Story нэмэх",
  },
  ko: {
    yourStory: "내 스토리",
    signIn: "스토리를 올리려면 로그인하세요",
    posted: "스토리가 올라갔습니다 — 24시간 동안 활성 상태입니다",
    failed: "스토리를 올리지 못했습니다",
    addStory: "스토리 추가",
  },
} as const;

/** Round 24-hour stories, newest first, with an "add yours" button in front. */
export function StoryBar() {
  const { lang } = useLang();
  const c = pickCopy(copy, lang);
  const { profile, userId } = useAuth();
  const [stories, setStories] = useState<UserStory[]>([]);
  const [open, setOpen] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const fileRef = useRef<HTMLInputElement>(null);

  const refresh = useCallback(() => {
    void listActiveStories()
      .then(setStories)
      .catch(() => setStories([]));
  }, []);

  useEffect(() => {
    refresh();
    // Story links last 2 minutes; re-sign them before they expire.
    return startVisibleInterval(refresh, 90_000);
  }, [refresh]);

  const pick = () => {
    if (!userId) {
      toast.error(c.signIn);
      return;
    }
    fileRef.current?.click();
  };

  const upload = async (file: File | undefined) => {
    if (!file) return;
    setBusy(true);
    try {
      await createStory({ file, authorName: profile?.displayName ?? "Creator", authorAvatar: profile?.avatarUrl });
      toast.success(c.posted);
      refresh();
    } catch {
      toast.error(c.failed);
    } finally {
      setBusy(false);
      if (fileRef.current) fileRef.current.value = "";
    }
  };

  return (
    <div className="w-full">
      <input
        ref={fileRef}
        type="file"
        accept="image/*,video/*"
        className="hidden"
        onChange={(e) => void upload(e.target.files?.[0])}
      />
      <div className="flex gap-3 overflow-x-auto pb-2">
        <button type="button" onClick={pick} disabled={busy} className={stories.length === 0 ? "flex h-10 shrink-0 items-center gap-1.5 rounded-full border border-dashed border-border bg-card px-4 text-xs font-medium text-muted-foreground" : "flex w-16 shrink-0 flex-col items-center gap-1"}>
          <span className={stories.length === 0 ? "flex items-center" : "flex h-16 w-16 items-center justify-center rounded-full border border-dashed border-foreground/40 bg-card"}>
            <Plus className="h-5 w-5" />
          </span>
          <span className={stories.length === 0 ? "" : "w-16 truncate text-center text-[10px] text-muted-foreground"}>{stories.length === 0 ? c.addStory : c.yourStory}</span>
        </button>

        {stories.map((s) => (
          <button
            key={s.id}
            type="button"
            onClick={() => setOpen(s.id)}
            className="flex w-16 shrink-0 flex-col items-center gap-1"
          >
            <span className="rounded-full bg-gradient-to-tr from-foreground/70 to-foreground/20 p-[2px]">
              {s.mediaKind === "video" ? (
                <video src={s.mediaUrl ?? undefined} muted className="h-16 w-16 rounded-full object-cover" />
              ) : (
                <img src={s.mediaUrl ?? undefined} alt="" className="h-16 w-16 rounded-full object-cover" />
              )}
            </span>
            <span className="w-16 truncate text-center text-[10px] text-muted-foreground">{s.authorName}</span>
          </button>
        ))}
      </div>

      {open && <StoryViewer stories={stories} initialStoryId={open} onClose={() => setOpen(null)} onChanged={refresh} onDeleted={() => setOpen(null)} />}
    </div>
  );
}
