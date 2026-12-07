import { useRef, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Loader2, Plus } from "lucide-react";
import { toast } from "sonner";
import { EntityImage } from "@/components/entity-image";
import { StoryViewer } from "@/components/story-viewer";
import { createStory, listActiveStories } from "@/lib/community";
import { pickCopy, useLang } from "@/lib/i18n";

const COPY = {
  en: { view: "View active story", add: "Add story", posted: "Story posted — it stays active for 24 hours", failed: "Could not post your story", signIn: "Sign in to post a story" },
  mn: { view: "Идэвхтэй story харах", add: "Story нэмэх", posted: "Story нийтлэгдлээ — 24 цаг идэвхтэй байна", failed: "Story нийтэлж чадсангүй", signIn: "Story тавихын тулд нэвтэрнэ үү" },
  ko: { view: "활성 스토리 보기", add: "스토리 추가", posted: "스토리가 올라갔습니다 — 24시간 동안 활성 상태입니다", failed: "스토리를 올리지 못했습니다", signIn: "스토리를 올리려면 로그인하세요" },
} as const;

export function StoryAvatar({ userId, name, src, owner = false, className = "size-20", onChanged }: {
  userId: string;
  name: string;
  src?: string | null | undefined;
  owner?: boolean;
  className?: string;
  onChanged?: () => void;
}) {
  const { lang } = useLang();
  const t = pickCopy(COPY, lang);
  const queryClient = useQueryClient();
  const input = useRef<HTMLInputElement>(null);
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const { data: stories = [], refetch } = useQuery({
    queryKey: ["stories", "active", userId],
    queryFn: () => listActiveStories(userId),
    staleTime: 30_000,
  });
  const active = stories.length > 0;
  const view = () => {
    if (!active) { if (owner) input.current?.click(); return; }
    setOpen(true);
    void refetch();
  };
  const upload = async (file: File | undefined) => {
    if (!file || busy) return;
    setBusy(true);
    try {
      await createStory({ file, authorName: name, authorAvatar: src });
      toast.success(t.posted);
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ["stories", "active"] }),
        queryClient.invalidateQueries({ queryKey: ["stories", "archive"] }),
      ]);
      onChanged?.();
    } catch { toast.error(t.failed); }
    finally { setBusy(false); if (input.current) input.current.value = ""; }
  };
  return <>
    {owner && <input ref={input} type="file" accept="image/*,video/*" className="hidden" onChange={(event) => void upload(event.target.files?.[0])} />}
    <span className={`relative inline-flex rounded-full ${active ? "p-[3px] ring-2 ring-primary/80 ring-offset-2 ring-offset-background shadow-[0_0_18px_color-mix(in_oklab,var(--primary)_24%,transparent)]" : ""}`}>
      <button type="button" onClick={view} disabled={!owner && !active} aria-label={active ? t.view : t.add} className={`relative rounded-full disabled:cursor-default ${className}`}>
        <EntityImage kind="user" entityId={userId} src={src} name={name} className={`h-full w-full rounded-full ${className}`} />
        {busy && <span className="absolute inset-0 flex items-center justify-center rounded-full bg-background/70"><Loader2 className="size-5 animate-spin" /></span>}
      </button>
      {owner && <button type="button" disabled={busy} onClick={() => input.current?.click()} aria-label={t.add} title={t.add} className="absolute -bottom-0.5 -right-0.5 z-10 flex size-7 items-center justify-center rounded-full border-2 border-background bg-primary text-primary-foreground shadow-sm"><Plus className="size-4" /></button>}
    </span>
    {open && active && <StoryViewer stories={stories} initialStoryId={stories[0]!.id} onClose={() => setOpen(false)} onChanged={() => { void queryClient.invalidateQueries({ queryKey: ["stories"] }); }} />}
  </>;
}
