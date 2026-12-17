import { useEffect, useState } from "react";
import { Link, useRouterState } from "@tanstack/react-router";
import { X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { useAuth } from "@/hooks/use-auth";
import { pickCopy, type Lang } from "@/lib/i18n";
import { useLang } from "@/lib/i18n";

/** Messenger-style minimized chats: small round bubbles bottom-right. */
export type Head = { id: string; title: string };
const LEGACY_KEY = "evermind.chatHeads";
const EVT = "evermind-chat-heads";

export function chatHeadsKey(userId: string | null | undefined): string | null {
  return userId ? `evermind:${userId}:chatHeads` : null;
}

export function parseChatHeads(raw: string | null): Head[] {
  if (!raw) return [];
  try {
    const parsed = JSON.parse(raw) as unknown;
    if (!Array.isArray(parsed)) return [];
    return parsed
      .filter((item): item is Head =>
        Boolean(item) && typeof item === "object" && typeof (item as Head).id === "string" && typeof (item as Head).title === "string" && Boolean((item as Head).id.trim()),
      )
      .slice(0, 6);
  } catch {
    return [];
  }
}

export function readChatHeads(userId: string | null | undefined, storage: Pick<Storage, "getItem" | "removeItem"> | undefined = typeof window !== "undefined" ? window.localStorage : undefined): Head[] {
  if (!storage) return [];
  try {
    storage.removeItem(LEGACY_KEY);
    const key = chatHeadsKey(userId);
    if (!key) return [];
    return parseChatHeads(storage.getItem(key));
  } catch {
    return [];
  }
}

function writeChatHeads(userId: string | null | undefined, list: Head[]) {
  const key = chatHeadsKey(userId);
  if (!key || typeof window === "undefined") return;
  try {
    window.localStorage.setItem(key, JSON.stringify(list.slice(0, 6)));
    window.dispatchEvent(new Event(EVT));
  } catch {
    /* storage unavailable */
  }
}

export function rememberChatHead(h: Head, userId?: string | null) {
  if (!userId) return;
  writeChatHeads(userId, [h, ...readChatHeads(userId).filter((x) => x.id !== h.id)]);
}

export function ChatHeads() {
  const { lang } = useLang();
  const { userId, isAuthenticated } = useAuth();
  const closeLabel = pickCopy({ en: "Close minimized chat", mn: "Жижигрүүлсэн чатыг хаах", ko: "최소화된 채팅 닫기" }, lang);
  const [heads, setHeads] = useState<Head[]>([]);
  const path = useRouterState({ select: (s) => s.location.pathname });
  useEffect(() => {
    const sync = () => setHeads(isAuthenticated && userId ? readChatHeads(userId) : []);
    sync();
    window.addEventListener(EVT, sync);
    window.addEventListener("storage", sync);
    return () => { window.removeEventListener(EVT, sync); window.removeEventListener("storage", sync); };
  }, [isAuthenticated, userId]);
  if (!isAuthenticated || !userId) return null;
  const shown = heads.filter((h) => path !== `/chats/${h.id}`);
  if (!shown.length) return null;
  return (
    <div className="fixed bottom-20 right-3 z-40 flex flex-col-reverse gap-2">
      {shown.map((h) => (
        <div key={h.id} className="group relative">
          <Link to="/chats/$roomId" params={{ roomId: h.id }} title={h.title} aria-label={h.title} className="flex h-12 w-12 items-center justify-center rounded-full border-2 border-background bg-primary text-lg font-bold text-primary-foreground shadow-lg">
            {(h.title.trim()[0] || "💬").toUpperCase()}
          </Link>
          <Button type="button" variant="secondary" size="icon-sm" aria-label={closeLabel} title={closeLabel} onClick={() => writeChatHeads(userId, readChatHeads(userId).filter((x) => x.id !== h.id))} className="absolute -right-2 -top-2 flex rounded-full border border-background shadow">
            <X className="h-4 w-4" />
          </Button>
        </div>
      ))}
    </div>
  );
}
