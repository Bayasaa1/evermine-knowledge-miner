import { useEffect, useState } from "react";
import { Check, Copy, Send, Users, Plus, Loader2, MessageCircle, X, Search, SlidersHorizontal, Share2 } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { EntityImage } from "@/components/entity-image";
import { RoomAvatar } from "@/components/chat/room-media";
import { imageIdentity } from "@/lib/avatar-image";
import { Dialog, DialogContent, DialogTitle } from "@/components/ui/dialog";
import { useAuth } from "@/hooks/use-auth";
import { pickCopy, useLang } from "@/lib/i18n";
import { loadGraph, openDm, type Person } from "@/lib/friends";
import { addMind, removeMind, loadRoom, dmPartnerDetails, listMyRooms, postMessage, type DmPartner, type Room } from "@/lib/chat-rooms";
import { participantId, shareUrl, evermindShareUrl, shareTargets, uniqueShareRooms, type ShareContent } from "@/lib/share-content";


const COPY = {
  en: { title: "Share", direct: "Friends & chats", add: "Add to chat", external: "External", note: "Add a message…", friends: "Friends", rooms: "Recent chats", empty: "No matching friends or chats", send: "Send", sent: "Sent", drop: "Drop into chat room", added: "Mind added", undo: "Undo", copy: "Copy link", copied: "Link copied", system: "Device share", signin: "Sign in to share with friends and chats", search: "Find a friend or chat", confirm: "Add this Mind as a participant?", cancel: "Cancel", already: "Already in this chat", failed: "Could not load chats. Try again.", retry: "Try again" },
  mn: { title: "Хуваалцах", direct: "Найзууд ба чат", add: "Чатад нэмэх", external: "Гадагш", note: "Мессеж нэмэх…", friends: "Найзууд", rooms: "Сүүлийн чатууд", empty: "Тохирох найз эсвэл чат алга", send: "Илгээх", sent: "Илгээгдлээ", drop: "Чатад Mind нэмэх", added: "Mind нэмэгдлээ", undo: "Буцаах", copy: "Холбоос хуулах", copied: "Холбоос хуулагдлаа", system: "Төхөөрөмжөөр хуваалцах", signin: "Найз болон чат руу илгээхийн тулд нэвтэрнэ үү", search: "Найз эсвэл чат хайх", confirm: "Энэ Mind-ийг чатад оролцогчоор нэмэх үү?", cancel: "Болих", already: "Энэ чатад байгаа", failed: "Чатууд ачаалагдсангүй. Дахин оролдоно уу.", retry: "Дахин оролдох" },
  ko: { title: "공유", direct: "친구와 채팅", add: "채팅에 추가", external: "외부 공유", note: "메시지 추가…", friends: "친구", rooms: "최근 채팅", empty: "일치하는 친구나 채팅 없음", send: "보내기", sent: "보냄", drop: "채팅방에 추가", added: "마인드 추가됨", undo: "실행 취소", copy: "링크 복사", copied: "링크 복사됨", system: "기기 공유", signin: "친구 및 채팅 공유를 위해 로그인하세요", search: "친구 또는 채팅 검색", confirm: "이 마인드를 참여자로 추가할까요?", cancel: "취소", already: "이미 참여 중", failed: "채팅을 불러오지 못했습니다", retry: "다시 시도" },
};

export function ShareModal({ open, onClose, content, targetRoomId, onTuneFeed }: { open: boolean; onClose: () => void; content: ShareContent; targetRoomId?: string; onTuneFeed?: (() => void) | undefined }) {
  const { lang } = useLang(); const t = pickCopy(COPY, lang);
  const { isAuthenticated, userId, profile } = useAuth();
  const [tab, setTab] = useState("direct"); const [rooms, setRooms] = useState<Room[]>([]);
  const [friends, setFriends] = useState<Person[]>([]); const [names, setNames] = useState(new Map<string, string>());
  const [partners, setPartners] = useState(new Map<string, DmPartner>());
  const [loading, setLoading] = useState(false); const [failed, setFailed] = useState(false); const [reload, setReload] = useState(0);
  const [busy, setBusy] = useState(""); const [sent, setSent] = useState<string[]>([]);
  const [note, setNote] = useState(""); const [query, setQuery] = useState(""); const [confirm, setConfirm] = useState<Room | null>(null);
  const [undoInvite, setUndoInvite] = useState<{ id: string; roomId: string } | null>(null);
  const labels = pickCopy({
    en: { video: "This Video", project: "Project", mind: "Creator", close: "Close", tune: "Tune feed", updated: "Updated", share: "Share" },
    mn: { video: "Энэ бичлэг", project: "Төсөл", mind: "Бүтээгч", close: "Хаах", tune: "Сонирхол", updated: "Шинэчлэгдсэн", share: "Хуваалцах" },
    ko: { video: "이 영상", project: "프로젝트", mind: "크리에이터", close: "닫기", tune: "관심사", updated: "업데이트", share: "공유" },
  }, lang);
  const [targetKind, setTargetKind] = useState(content.kind);
  const [nativeShare, setNativeShare] = useState(false);
  const targets = shareTargets(content);
  const selected = targets.find((target) => target.kind === targetKind) || content;
  const mindId = participantId(selected);
  const url = evermindShareUrl(selected, typeof window === "undefined" ? "https://evermind.pages.dev" : window.location.origin);
  useEffect(() => { setNativeShare(typeof navigator.share === "function"); }, []);
  useEffect(() => {
    if (!open) return;
    setTargetKind(content.kind); setTab(targetRoomId ? "add" : "direct"); setSent([]); setNote(""); setQuery(""); setConfirm(null); setUndoInvite(null);
  }, [open, content.id, content.kind, targetRoomId]);
  useEffect(() => {
    let live = true; setRooms([]); setFriends([]); setNames(new Map()); setPartners(new Map());
    if (!open || !isAuthenticated || !userId) return;
    setLoading(true); setFailed(false);
    void Promise.all([listMyRooms(), loadGraph()]).then(async ([rs, graph]) => {
      const details = await dmPartnerDetails(rs.filter((r) => r.kind === "dm").map((r) => r.id), userId);
      if (live) { setRooms(uniqueShareRooms(rs)); setFriends(graph.friends.filter((f) => !graph.blocked.some((b) => b.id === f.id))); setPartners(details); setNames(new Map([...details].map(([id, partner]) => [id, partner.name]))); }
    }).catch(() => { if (live) setFailed(true); }).finally(() => { if (live) setLoading(false); });
    return () => { live = false; };
  }, [open, isAuthenticated, userId, reload]);
  const send = async (key: string, roomId?: string, friendId?: string) => {
    setBusy(key);
    try {
      const id = roomId || (friendId ? await openDm(friendId) : "");
      if (!id) return;
      await postMessage(id, { body: note.trim(), authorName: profile?.displayName || "Me", attachment: { kind: "mind", mindId: selected.mindId || `shared:${selected.kind}:${selected.id}`, name: selected.title, share: { ...selected, url } } });
      setSent((s) => [...s, key]); toast.success(t.sent);
    } catch (e) { toast.error((e as Error).message); } finally { setBusy(""); }
  };
  const invite = async (room: Room) => {
    if (!mindId) return; setBusy(room.id);
    try {
      const current = await loadRoom(room.id);
      if (current.minds.some((m) => m.mind_id === mindId)) { toast.info(t.already); setConfirm(null); return; }
      await addMind(room.id, mindId, selected.title, "debater", Math.max(-1, ...current.minds.map((m) => m.sort)) + 1);
      const updated = await loadRoom(room.id); const added = updated.minds.find((m) => m.mind_id === mindId);
      setSent((s) => [...s, `add:${room.id}`]); setConfirm(null);
      if (added) setUndoInvite({ id: added.id, roomId: room.id });
      toast.success(t.added, { action: added ? { label: t.undo, onClick: () => { void removeMind(added.id).then(() => setSent((s) => s.filter((k) => k !== `add:${room.id}`))).catch((e) => toast.error(e.message)); } } : undefined });
    } catch (e) { toast.error((e as Error).message); } finally { setBusy(""); }
  };
  const filter = (s: string) => s.toLowerCase().includes(query.toLowerCase());
  const roomName = (r: Room) => r.kind === "dm" ? names.get(r.id) || r.title : r.title;
  const roomList = rooms.filter((r) => filter(roomName(r)) && (tab !== "add" || (r.owner_id === userId && r.kind !== "dm" && (!targetRoomId || targetRoomId === r.id))));
  const duplicateNames = new Set(roomList.filter((room, index, list) => list.some((other, otherIndex) => otherIndex !== index && roomName(other) === roomName(room))).map(roomName));
  const chip = (key: string, name: string, avatar: string | null, action: () => void, subtitle = "", added = false) => <Button key={key} variant="ghost" aria-label={`${added ? t.add : t.send}: ${name}${subtitle ? ` · ${subtitle}` : ""}`} disabled={!!busy || sent.includes(key)} onClick={action} className="h-auto w-20 shrink-0 flex-col gap-1.5 whitespace-normal px-1 py-2 hover:bg-transparent">
    <span className="relative flex size-12 shrink-0 items-center justify-center overflow-hidden rounded-full bg-muted text-foreground">{busy === key ? <Loader2 className="size-5 animate-spin" /> : sent.includes(key) ? <Check className="size-5" /> : key.startsWith("friend:") ? <EntityImage entityId={key.slice(7)} src={avatar} name={name} /> : partners.get(key)?.id ? <EntityImage entityId={partners.get(key)?.id} src={partners.get(key)?.avatar} name={name} /> : <RoomAvatar path={rooms.find((room) => room.id === key.replace(/^add:/, ""))?.avatar_path ?? null} title={name} className="h-full w-full" />}</span>
    <span className="w-full truncate text-xs font-medium">{sent.includes(key) ? t.sent : name}</span>{subtitle && <span className="w-full truncate text-[10px] text-muted-foreground">{subtitle}</span>}
  </Button>;
  const copyLink = () => void navigator.clipboard.writeText(url).then(() => toast.success(t.copied)).catch((e) => toast.error(e.message));
  const external = (label: string, icon: React.ReactNode, action: () => void) => <Button key={label} variant="ghost" onClick={action} aria-label={label} title={label} className="group h-auto w-[72px] shrink-0 flex-col gap-2 whitespace-normal px-0 py-1 hover:bg-transparent"><span className="flex size-12 items-center justify-center rounded-full border border-border bg-secondary group-hover:bg-accent">{icon}</span><span className="w-full text-center text-[11px] leading-4">{label}</span></Button>;
  const social = (destination: string) => { window.open(destination, "_blank", "noopener,noreferrer"); };
  return <Dialog open={open} onOpenChange={(value) => { if (!value) onClose(); }}><DialogContent className="share-bottom-sheet top-auto bottom-0 translate-y-0 z-[100] max-h-[85dvh] w-full max-w-lg gap-0 overflow-hidden p-0 [&>button]:hidden" aria-describedby={undefined}>
    <div className="mx-auto mt-2 h-1 w-9 rounded-full bg-muted-foreground/30" aria-hidden="true" />
    <div className="flex min-h-12 items-center justify-between px-4"><DialogTitle className="text-base">{t.title}</DialogTitle><Button variant="ghost" size="icon" aria-label={labels.close} onClick={onClose}><X /></Button></div>
    <div className="overflow-y-auto overscroll-contain px-4 pb-[max(16px,env(safe-area-inset-bottom))]">
      <div className="mb-3 flex items-center gap-3"><EntityImage {...(selected.kind === "video" ? { kind: "video" as const } : imageIdentity(participantId(selected)))} src={selected.image} name={selected.title} className="size-11 rounded-md" /><div className="min-w-0 flex-1"><p className="truncate text-sm font-medium">{selected.title}</p><p className="truncate text-xs text-muted-foreground">{selected.handle || selected.creator}</p></div></div>
      {targets.length > 1 && <div role="group" aria-label={t.title} className="mb-3 flex gap-1 rounded-full bg-muted p-1">{targets.map((target) => <Button key={target.kind} aria-pressed={selected.kind === target.kind} variant={selected.kind === target.kind ? "default" : "ghost"} size="sm" className="min-w-0 flex-1 rounded-full px-2" onClick={() => { setTargetKind(target.kind); setSent([]); setConfirm(null); if (target.kind === "video") setTab("direct"); }}>{labels[target.kind]}</Button>)}</div>}
      {undoInvite && <div className="mt-3 flex items-center justify-between border-b border-border pb-3 text-sm"><span>{t.added}</span><Button variant="outline" size="sm" onClick={() => { const undo = undoInvite; void removeMind(undo.id).then(() => { setSent((s) => s.filter((k) => k !== `add:${undo.roomId}`)); setUndoInvite(null); }).catch((e) => toast.error(e.message)); }}>{t.undo}</Button></div>}
      {mindId && isAuthenticated && <Button variant="ghost" size="sm" className="mb-2" onClick={() => { setTab(tab === "add" ? "direct" : "add"); setConfirm(null); }}><Plus />{tab === "add" ? t.direct : t.add}</Button>}
      {!isAuthenticated ? <p className="py-4 text-sm text-muted-foreground">{t.signin}</p> : <>
        <div className="relative"><Search className="absolute left-3 top-2.5 size-4 text-muted-foreground" /><input aria-label={t.search} placeholder={t.search} value={query} onChange={(e) => setQuery(e.target.value)} className="h-9 w-full rounded-md border border-input bg-background pl-9 pr-3 text-sm" /></div>
        {tab === "direct" && <input aria-label={t.note} placeholder={t.note} value={note} onChange={(e) => setNote(e.target.value)} maxLength={2000} className="mt-2 h-9 w-full rounded-md border border-input bg-background px-3 text-sm" />}
        {loading ? <div className="flex justify-center py-8"><Loader2 className="h-5 w-5 animate-spin" /></div> : failed ? <div className="py-4 text-sm">{t.failed}<Button variant="ghost" onClick={() => setReload((v) => v + 1)}>{t.retry}</Button></div> : <>
          <div className="mt-2 flex gap-1 overflow-x-auto" aria-label={t.rooms}>
            {roomList.map((room) => chip(tab === "add" ? `add:${room.id}` : room.id, roomName(room), null, () => tab === "add" ? setConfirm(room) : void send(room.id, room.id), duplicateNames.has(roomName(room)) ? `${new Date(room.updated_at).toLocaleDateString(lang, { month: "2-digit", day: "2-digit" })} · ${room.id.slice(-4)}` : "", tab === "add"))}
            {tab === "direct" && friends.filter((friend) => filter(friend.name)).map((friend) => chip(`friend:${friend.id}`, friend.name, friend.avatar, () => void send(`friend:${friend.id}`, undefined, friend.id)))}
          </div>
          {!roomList.length && (tab !== "direct" || !friends.some((f) => filter(f.name))) && <p className="py-4 text-sm text-muted-foreground">{t.empty}</p>}
          {confirm && <div className="mt-4 border-t border-border pt-4"><p className="text-sm font-medium">{t.confirm}</p><p className="mt-1 text-sm text-muted-foreground">{selected.title} → {confirm.title}</p><div className="mt-3 flex gap-2"><Button disabled={!!busy} onClick={() => void invite(confirm)}><Plus className="h-4 w-4" />{t.add}</Button><Button variant="ghost" onClick={() => setConfirm(null)}>{t.cancel}</Button></div></div>}
        </>}
      </>}
      <div className="mt-3 flex gap-2 overflow-x-auto border-t border-border pt-3" aria-label={t.external}>
        {external(t.copy, <Copy />, copyLink)}
        {nativeShare && external(labels.share, <Share2 />, () => { void navigator.share({ title: selected.title, url }).catch((e) => { if (e.name !== "AbortError") toast.error(e.message); }); })}
        {external("WhatsApp", <MessageCircle />, () => social(`https://wa.me/?text=${encodeURIComponent(url)}`))}
        {external("Messenger", <Send />, () => social(`fb-messenger://share/?link=${encodeURIComponent(url)}`))}
        {external("X", <X />, () => social(`https://twitter.com/intent/tweet?url=${encodeURIComponent(url)}`))}
      </div>
      {onTuneFeed && <Button variant="ghost" size="sm" className="mt-3 w-full" onClick={() => { onClose(); onTuneFeed(); }}><SlidersHorizontal />{labels.tune}</Button>}
    </div>
  </DialogContent></Dialog>;
}