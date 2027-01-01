import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { useCallback, useEffect, useState } from "react";
import {
  Bot,
  Check,
  CirclePlus,
  Download,
  Loader2,
  LogIn,
  Search,
  Sparkles,
  SquarePen,
  Trash2,
  Users,
  X,
} from "lucide-react";
import { toast } from "sonner";

import { StoryBar } from "@/components/story-bar";
import { EntityImage } from "@/components/entity-image";
import { ASSISTANT_HUB_COPY, ASSISTANT_HUB_THREAD_ID } from "@/lib/assistant-hub";
import { AI_COUNCIL_COPY, isCouncilFounderUser } from "@/lib/ai-council";
import { imageIdentity, type ImageKind } from "@/lib/avatar-image";
import { TalkToMindModal } from "@/components/talk-to-mind-modal";
import { useAuth } from "@/hooks/use-auth";
import { useLang, pickCopy } from "@/lib/i18n";
import { supabase } from "@/integrations/supabase/client";
import {
  createRoom,
  deleteRoom,
  dmPartnerDetails,
  joinByCode,
  leaveRoom,
  listMyRooms,
  listRoomAvatarParticipants,
  mindLabel,
  resolveMindNames,
  roomMediaUrl,
  type DmPartner,
  type Room,
  type RoomAvatarParticipant,
} from "@/lib/chat-rooms";
import { StackedRoomAvatars } from "@/components/chat/room-media";
import { openDm } from "@/lib/friends";
import {
  filterChatDirectory,
  loadChatDirectory,
  loadMindImages,
  mergeChatDirectory,
  type ChatDirectoryItem,
} from "@/lib/chat-search";

export const Route = createFileRoute("/chats/")({
  head: () => ({
    meta: [
      { title: "Chats — Evermind" },
      {
        name: "description",
        content:
          "Your stories, group rooms, direct messages and every Mind conversation in one list.",
      },
      { property: "og:title", content: "Chats — Evermind" },
      { property: "og:description", content: "Stories, group chats and AI Minds on Evermind." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: ChatsPage,
});

const COPY = {
  en: {
    title: "Chats",
    edit: "Edit",
    done: "Done",
    newRoom: "New group",
    name: "Group name",
    create: "Create",
    join: "Invite code",
    joinBtn: "Join",
    empty: "No chats yet. Talk to a Mind under any video or start a new chat.",
    signIn: "Sign in to use chats",
    write: "New message",
    search: "Search @accounts, #projects or chats",
    notMutual: "You can only message people who subscribe to each other.",
    del: "Delete",
    confirm: "Delete or leave the selected chats?",
    noMsg: "No messages yet",
    mindChat: "Mind chat",
    messages: "messages",
    personas: "Personas",
    accounts: "Accounts",
    projects: "Projects",
    chats: "Chats",
    clearSearch: "Clear search",
    noResults: "No matching results",
  },
  mn: {
    title: "Чат",
    edit: "Засах",
    done: "Болсон",
    newRoom: "Шинэ бүлэг",
    name: "Бүлгийн нэр",
    create: "Үүсгэх",
    join: "Урилгын код",
    joinBtn: "Нэгдэх",
    empty: "Одоогоор чат алга. Бичлэг дээр Mind-тай ярилцах эсвэл шинэ чат эхлүүлээрэй.",
    signIn: "Чат ашиглахын тулд нэвтэрнэ үү",
    write: "Шинэ мессеж",
    search: "@бүртгэл, #төсөл эсвэл чат хайх",
    notMutual: "Зөвхөн бие биеэ дагасан хүмүүстэй мессеж бичих боломжтой.",
    del: "Устгах",
    confirm: "Сонгосон чатуудыг устгах/гарах уу?",
    noMsg: "Мессеж алга",
    mindChat: "Mind чат",
    messages: "мессеж",
    personas: "Персонажууд",
    accounts: "Бүртгэлүүд",
    projects: "Төслүүд",
    chats: "Чатууд",
    clearSearch: "Хайлтыг цэвэрлэх",
    noResults: "Тохирох илэрц алга",
  },
  ko: {
    title: "채팅",
    edit: "편집",
    done: "완료",
    newRoom: "새 그룹",
    name: "그룹 이름",
    create: "만들기",
    join: "초대 코드",
    joinBtn: "참여",
    empty: "아직 채팅이 없습니다. 영상에서 마인드와 대화하거나 새 채팅을 시작하세요.",
    signIn: "채팅을 사용하려면 로그인하세요",
    write: "새 메시지",
    search: "@계정, #프로젝트 또는 채팅 검색",
    notMutual: "서로 구독한 사람에게만 메시지를 볼 수 있습니다.",
    del: "삭제",
    confirm: "선택한 채팅을 삭제/나갈까요?",
    noMsg: "메시지 없음",
    mindChat: "마인드 채팅",
    messages: "메시지",
    personas: "페르소나",
    accounts: "계정",
    projects: "프로젝트",
    chats: "채팅",
    clearSearch: "검색 지우기",
    noResults: "일치하는 결과가 없습니다",
  },
};

type MindThread = { mindId: string; last: string; count: number; snippet: string };
type RoomRow = Room & { unread: boolean };

function when(iso: string, lang: string) {
  const d = new Date(iso);
  const now = new Date();
  if (d.toDateString() === now.toDateString())
    return d.toLocaleTimeString(lang, { hour: "2-digit", minute: "2-digit", hour12: false });
  if (now.getTime() - d.getTime() < 6 * 864e5)
    return d.toLocaleDateString(lang, { weekday: "short" });
  return d.toLocaleDateString(lang, { month: "2-digit", day: "2-digit" });
}

function Avatar({
  label,
  image,
  kind = "user",
  entityId,
  participants = [],
}: {
  label: string;
  image: string | null;
  kind?: ImageKind;
  entityId?: string | null | undefined;
  participants?: RoomAvatarParticipant[] | undefined;
}) {
  const items = [
    ...(image
      ? [
          {
            key: `primary:${label}`,
            name: label,
            kind,
            entityId: entityId ?? undefined,
            src: image,
          },
        ]
      : []),
    ...participants,
  ];
  if (items.length > 1)
    return <StackedRoomAvatars items={items} title={label} className="h-14 w-14" />;
  return (
    <EntityImage
      kind={kind}
      entityId={entityId}
      src={image}
      name={label}
      className="h-14 w-14 rounded-full text-lg font-semibold"
    />
  );
}

function ChatsPage() {
  const { lang } = useLang();
  const t = pickCopy(COPY, lang);
  const assistantT = pickCopy(ASSISTANT_HUB_COPY, lang);
  const { isAuthenticated, loading, profile, user, userId } = useAuth();
  const isFounder = isCouncilFounderUser(user);
  const navigate = useNavigate();
  const [rooms, setRooms] = useState<RoomRow[] | null>(null);
  const [threads, setThreads] = useState<MindThread[]>([]);
  const [assistantPreview, setAssistantPreview] = useState<{ snippet: string; at: string } | null>(
    null,
  );
  const [lastMsg, setLastMsg] = useState<Map<string, { body: string; author: string; at: string }>>(
    new Map(),
  );
  const [name, setName] = useState("");
  const [code, setCode] = useState("");
  const [busy, setBusy] = useState(false);
  const [panel, setPanel] = useState<"none" | "group" | "write">("none");
  const [editing, setEditing] = useState(false);
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [inbox, setInbox] = useState(0);
  const [q, setQ] = useState("");
  const [baseDirectory, setBaseDirectory] = useState<ChatDirectoryItem[]>([]);
  const [remoteDirectory, setRemoteDirectory] = useState<ChatDirectoryItem[]>([]);
  const [openMind, setOpenMind] = useState<string | null>(null);
  const [names, setNames] = useState<Map<string, string>>(new Map());
  const [dmPartners, setDmPartners] = useState<Map<string, DmPartner>>(new Map());
  const [mindImages, setMindImages] = useState<Map<string, string>>(new Map());
  const [roomImages, setRoomImages] = useState<Map<string, string>>(new Map());
  const [roomOwnerImages, setRoomOwnerImages] = useState<Map<string, string>>(new Map());
  const [roomParticipants, setRoomParticipants] = useState<Map<string, RoomAvatarParticipant[]>>(
    new Map(),
  );
  const label = (id: string) => names.get(id) ?? (id.startsWith("project:") ? "…" : mindLabel(id));

  const refresh = useCallback(async () => {
    if (!userId) return;
    try {
      const rs = await listMyRooms();
      setRooms(rs);
      void listRoomAvatarParticipants(rs.map((room) => room.id))
        .then(setRoomParticipants)
        .catch(() => {});
      void dmPartnerDetails(
        rs.filter((r) => r.kind === "dm").map((r) => r.id),
        userId,
      )
        .then(setDmPartners)
        .catch(() => {});
      void Promise.all(
        rs
          .filter((r) => r.avatar_path)
          .map(async (r) => [r.id, await roomMediaUrl(r.avatar_path!)] as const),
      )
        .then((entries) => setRoomImages(new Map(entries)))
        .catch(() => setRoomImages(new Map()));
      const ownerIds = [...new Set(rs.filter((r) => r.kind !== "dm").map((r) => r.owner_id))];
      if (ownerIds.length) {
        void supabase
          .from("profiles")
          .select("id,avatar_url")
          .in("id", ownerIds)
          .then(({ data }) => {
            const avatars = new Map((data ?? []).map((p) => [p.id, p.avatar_url]));
            setRoomOwnerImages(
              new Map(
                rs
                  .filter((r) => r.kind !== "dm")
                  .map((r) => [r.id, avatars.get(r.owner_id) ?? ""])
                  .filter((entry): entry is [string, string] => !!entry[1]),
              ),
            );
          });
      } else setRoomOwnerImages(new Map());
      if (rs.length) {
        const { data: msgs } = await supabase
          .from("chat_room_messages")
          .select("room_id,body,author_name,created_at")
          .in(
            "room_id",
            rs.map((r) => r.id),
          )
          .order("created_at", { ascending: false })
          .limit(500);
        const m = new Map<string, { body: string; author: string; at: string }>();
        for (const r of msgs ?? [])
          if (!m.has(r.room_id))
            m.set(r.room_id, { body: r.body, author: r.author_name, at: r.created_at });
        setLastMsg(m);
      }
      const { data } = await supabase
        .from("chat_messages")
        .select("mind_id,created_at,body")
        .eq("user_id", userId)
        .order("created_at", { ascending: false })
        .limit(1000);
      const map = new Map<string, MindThread>();
      let hubLatest: { snippet: string; at: string } | null = null;
      for (const r of data ?? []) {
        if (r.mind_id === ASSISTANT_HUB_THREAD_ID) {
          hubLatest ??= { snippet: (r.body ?? "").slice(0, 120), at: r.created_at };
          continue;
        }
        const cur = map.get(r.mind_id);
        if (cur) cur.count++;
        else
          map.set(r.mind_id, {
            mindId: r.mind_id,
            last: r.created_at,
            count: 1,
            snippet: r.body ?? "",
          });
      }
      setAssistantPreview(hubLatest);
      setThreads([...map.values()]);
      setNames(await resolveMindNames([...map.keys()]));
      void loadMindImages([...map.keys()])
        .then(setMindImages)
        .catch(() => {});
    } catch (e) {
      toast.error((e as Error).message);
    }
  }, [userId]);

  useEffect(() => {
    setRooms(null);
    setThreads([]);
    setAssistantPreview(null);
    setQ("");
    setBaseDirectory([]);
    setRemoteDirectory([]);
    setDmPartners(new Map());
    setMindImages(new Map());
    setRoomImages(new Map());
    setRoomOwnerImages(new Map());
    setRoomParticipants(new Map());
    void refresh();
  }, [refresh]);

  useEffect(() => {
    if (panel !== "write" || !userId) return;
    let live = true;
    void loadChatDirectory("")
      .then((rows) => {
        if (live) setBaseDirectory(rows);
      })
      .catch(() => {});
    return () => {
      live = false;
    };
  }, [panel, userId]);

  useEffect(() => {
    if (panel !== "write" || !userId || !q.trim()) return;
    let live = true;
    const id = setTimeout(() => {
      void loadChatDirectory(q)
        .then((rows) => {
          if (live) setRemoteDirectory(rows);
        })
        .catch(() => {});
    }, 150);
    return () => {
      live = false;
      clearTimeout(id);
    };
  }, [q, panel, userId]);

  const exportThread = async (mindId: string, format: "md" | "json") => {
    const { data, error } = await supabase
      .from("chat_messages")
      .select("role,body,created_at")
      .eq("user_id", userId!)
      .eq("mind_id", mindId)
      .order("created_at");
    if (error) {
      toast.error(error.message);
      return;
    }
    const rows = data ?? [];
    const n = label(mindId);
    const content =
      format === "json"
        ? JSON.stringify({ mind: n, mindId, messages: rows }, null, 2)
        : `# ${n}\n\n` +
          rows.map((r) => `**${r.role === "user" ? "You" : n}:** ${r.body}\n`).join("\n");
    const href = URL.createObjectURL(new Blob([content], { type: "text/plain" }));
    const a = document.createElement("a");
    a.href = href;
    a.download = `${n.replace(/[^\w-]+/g, "_")}.${format}`;
    a.click();
    URL.revokeObjectURL(href);
  };

  const toggle = (k: string) =>
    setSelected((s) => {
      const n = new Set(s);
      if (n.has(k)) n.delete(k);
      else n.add(k);
      return n;
    });

  const removeSelected = async () => {
    if (!selected.size || !confirm(t.confirm)) return;
    setBusy(true);
    const failed = new Set<string>();
    let firstError: string | null = null;
    try {
      for (const k of selected) {
        try {
          if (k.startsWith("r")) {
            const r = rooms?.find((x) => x.id === k.slice(1));
            if (r) await (r.owner_id === userId ? deleteRoom(r.id) : leaveRoom(r.id));
          } else {
            const { error } = await supabase
              .from("chat_messages")
              .delete()
              .eq("user_id", userId!)
              .eq("mind_id", k.slice(1));
            if (error) throw new Error(error.message);
          }
        } catch (err) {
          failed.add(k);
          firstError ??= err instanceof Error ? err.message : String(err);
        }
      }
      setSelected(failed);
      if (failed.size === 0) setEditing(false);
      else if (firstError) toast.error(firstError);
      await refresh();
    } catch (e) {
      toast.error((e as Error).message);
    } finally {
      setBusy(false);
    }
  };

  if (!loading && !isAuthenticated) {
    return (
      <main className="min-h-screen bg-background px-4 pb-36 pt-16 text-foreground">
        <Link
          to="/auth"
          className="mx-auto flex max-w-sm items-center justify-center gap-2 rounded-full border border-border px-5 py-3"
        >
          <LogIn className="h-4 w-4" /> {t.signIn}
        </Link>
      </main>
    );
  }

  const items = [
    ...(rooms ?? []).map((r) => ({
      at: lastMsg.get(r.id)?.at ?? r.updated_at,
      key: `r${r.id}`,
      room: r as RoomRow | null,
      th: null as MindThread | null,
    })),
    ...threads.map((th) => ({
      at: th.last,
      key: `m${th.mindId}`,
      room: null as RoomRow | null,
      th,
    })),
  ].sort((a, b) => b.at.localeCompare(a.at));
  const tabs = lang === "mn" ? ["Бүгд", "Хувийн", "Бүлэг", "AI"] :
    lang === "ko" ? ["전체", "개인", "그룹", "AI"] : ["All", "Direct", "Groups", "AI"];
  const visible = items.filter(({ room }) => editing || !inbox ||
    inbox === (!room ? 3 : room.kind === "dm" ? 1 : 2));
  const roomImage = (room: RoomRow) => {
    const direct = roomImages.get(room.id) ?? dmPartners.get(room.id)?.avatar;
    const participants = roomParticipants.get(room.id);
    return (
      direct ??
      (room.kind !== "dm" && participants && participants.length > 1
        ? null
        : (roomOwnerImages.get(room.id) ?? null))
    );
  };
  const chatItems: ChatDirectoryItem[] = [
    {
      id: ASSISTANT_HUB_THREAD_ID,
      kind: "chat",
      title: assistantT.title,
      subtitle: assistantPreview?.snippet || assistantT.pinnedSubtitle,
      image: null,
      updatedAt: assistantPreview?.at ?? new Date().toISOString(),
    },
    ...items.map(({ key, room: r, th, at }) => {
      const title = r
        ? r.kind === "dm"
          ? (dmPartners.get(r.id)?.name ?? r.title)
          : r.title
        : label(th!.mindId);
      const lm = r ? lastMsg.get(r.id) : null;
      return {
        id: key,
        kind: "chat" as const,
        title,
        subtitle: r ? (lm ? lm.body : t.noMsg) : th!.snippet || t.mindChat,
        image: r ? roomImage(r) : (mindImages.get(th!.mindId) ?? null),
        updatedAt: at,
      };
    }),
  ];
  const searching = q.trim().length > 0;
  const searchItems = filterChatDirectory(
    mergeChatDirectory(remoteDirectory, baseDirectory, chatItems),
    q,
  );
  const searchGroups = [
    { kind: "persona", title: t.personas },
    { kind: "account", title: t.accounts },
    { kind: "project", title: t.projects },
    { kind: "chat", title: t.chats },
  ] as const;
  const openResult = async (item: ChatDirectoryItem) => {
    if (item.kind === "account") {
      try {
        const id = await openDm(item.id);
        void navigate({ to: "/chats/$roomId", params: { roomId: id } });
      } catch (e) {
        toast.error((e as Error).message === "not_mutual" ? t.notMutual : (e as Error).message);
      }
      return;
    }
    if (item.kind === "chat" && item.id === ASSISTANT_HUB_THREAD_ID) {
      void navigate({ to: "/chats/assistant" });
      return;
    }
    if (item.kind === "chat" && item.id.startsWith("r")) {
      void navigate({ to: "/chats/$roomId", params: { roomId: item.id.slice(1) } });
      return;
    }
    const mindId = item.kind === "chat" ? item.id.slice(1) : item.id;
    setNames((current) => new Map(current).set(mindId, item.title));
    setOpenMind(mindId);
  };

  return (
    <main className="min-h-screen bg-background pt-[calc(env(safe-area-inset-top)+12px)] text-foreground">
      <div className="workspace-page mx-auto max-w-xl">
        <header className="flex items-center justify-between px-4 py-2 lg:mb-5 lg:justify-start lg:gap-3 lg:border-b lg:border-border lg:px-0 lg:pb-5">
          <button
            type="button"
            onClick={() => {
              setEditing((v) => !v);
              setSelected(new Set());
            }}
            className="rounded-full bg-card px-4 py-2 text-base font-medium"
          >
            {editing ? t.done : t.edit}
          </button>
          <h1 className="text-lg font-semibold lg:order-first lg:mr-auto">{t.title}</h1>
          <div className="flex items-center gap-1 rounded-full bg-card px-2 py-1">
            <button
              type="button"
              aria-label={t.newRoom}
              onClick={() => setPanel((p) => (p === "group" ? "none" : "group"))}
              className="flex h-9 w-9 items-center justify-center rounded-full"
            >
              <CirclePlus className="h-5 w-5" />
            </button>
            <button
              type="button"
              aria-label={t.write}
              onClick={() => setPanel((p) => (p === "write" ? "none" : "write"))}
              className="flex h-9 w-9 items-center justify-center rounded-full"
            >
              <SquarePen className="h-5 w-5" />
            </button>
          </div>
        </header>

        {panel === "group" && (
          <section className="mx-4 mb-3 space-y-2 rounded-2xl border border-border bg-card p-3">
            <div className="flex gap-2">
              <input
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder={t.name}
                className="min-w-0 flex-1 rounded-full border border-border bg-background px-4 py-2 text-sm"
              />
              <button
                disabled={busy}
                onClick={async () => {
                  setBusy(true);
                  try {
                    const id = await createRoom(name || t.newRoom, profile?.displayName ?? "");
                    void navigate({ to: "/chats/$roomId", params: { roomId: id } });
                  } catch (e) {
                    toast.error((e as Error).message);
                  } finally {
                    setBusy(false);
                  }
                }}
                className="rounded-full bg-primary px-4 py-2 text-sm font-semibold text-primary-foreground"
              >
                {t.create}
              </button>
            </div>
            <div className="flex gap-2">
              <input
                value={code}
                onChange={(e) => setCode(e.target.value)}
                placeholder={t.join}
                className="min-w-0 flex-1 rounded-full border border-border bg-background px-4 py-2 text-sm"
              />
              <button
                disabled={busy || !code.trim()}
                onClick={async () => {
                  setBusy(true);
                  try {
                    const id = await joinByCode(code, profile?.displayName ?? "");
                    void navigate({ to: "/chats/$roomId", params: { roomId: id } });
                  } catch (e) {
                    toast.error((e as Error).message);
                  } finally {
                    setBusy(false);
                  }
                }}
                className="rounded-full border border-border px-4 py-2 text-sm"
              >
                {t.joinBtn}
              </button>
            </div>
          </section>
        )}

        {panel === "write" && (
          <section className="mx-4 mb-3 rounded-2xl border border-border bg-card p-2">
            <div className="flex items-center gap-2 rounded-full border border-border bg-background px-3">
              <Search className="h-4 w-4 shrink-0 text-muted-foreground" />
              <input
                autoFocus
                value={q}
                onChange={(e) => setQ(e.target.value)}
                placeholder={t.search}
                className="min-w-0 flex-1 bg-transparent py-2 text-base outline-none"
              />
              <button
                type="button"
                onClick={() => {
                  setQ("");
                  setRemoteDirectory([]);
                  setPanel("none");
                }}
                aria-label={t.clearSearch}
                className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
          </section>
        )}

        <div className={searching ? "" : "lg:grid lg:grid-cols-[minmax(0,1fr)_minmax(21rem,33%)] lg:items-start lg:gap-6"}>
        {!searching && (
          <aside className="lg:col-start-2 lg:row-start-1 lg:min-w-0 lg:space-y-3">
          <div className="px-4 pb-2">
            <StoryBar />
          </div>
          <div className="px-4 pb-1">
            <Link
              to="/chats/assistant"
              className="flex w-full items-center gap-3 rounded-2xl border border-primary/25 bg-primary/5 px-3 py-2.5 transition-colors hover:bg-primary/10"
            >
              <span className="flex h-12 w-12 shrink-0 items-center justify-center rounded-full bg-primary/15 text-primary">
                <Sparkles className="h-5 w-5" />
              </span>
              <span className="min-w-0 flex-1">
                <span className="flex items-center gap-2">
                  <span className="truncate font-semibold text-foreground">{assistantT.title}</span>
                  <span className="shrink-0 rounded-full bg-primary/15 px-2 py-0.5 text-[10px] font-semibold text-primary">
                    {assistantT.badge}
                  </span>
                </span>
                <span className="mt-0.5 line-clamp-1 block text-xs text-muted-foreground">
                  {assistantPreview?.snippet || assistantT.pinnedSubtitle}
                </span>
              </span>
              {assistantPreview?.at && (
                <span className="shrink-0 text-xs text-muted-foreground">
                  {when(assistantPreview.at, lang)}
                </span>
              )}
            </Link>
            {isFounder && (
              <Link
                to="/chats/council"
                className="mt-1.5 flex w-full items-center gap-3 rounded-2xl border border-border bg-card/70 px-3 py-2.5 transition-colors hover:bg-muted/60"
              >
                <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-violet-500/15 text-violet-700 dark:text-violet-300">
                  <Users className="h-5 w-5" />
                </span>
                <span className="min-w-0 flex-1">
                  <span className="flex items-center gap-2">
                    <span className="truncate font-semibold text-foreground">
                      {pickCopy(AI_COUNCIL_COPY, lang).title}
                    </span>
                    <span className="shrink-0 rounded-full bg-violet-500/15 px-2 py-0.5 text-[10px] font-semibold text-violet-700 dark:text-violet-300">
                      {pickCopy(AI_COUNCIL_COPY, lang).badge}
                    </span>
                  </span>
                  <span className="mt-0.5 line-clamp-1 block text-xs text-muted-foreground">
                    {pickCopy(AI_COUNCIL_COPY, lang).pinnedSubtitle}
                  </span>
                </span>
              </Link>
            )}
          </div>
          </aside>
        )}

        <div className="lg:col-start-1 lg:row-start-1 lg:min-w-0 lg:rounded-2xl lg:border lg:border-border lg:py-2">
        {!searching && !editing && (
          <div className="flex flex-wrap gap-1 px-3 py-2">
            {tabs.map((name, i) => (
              <button key={i} type="button" aria-pressed={inbox === i} onClick={() => setInbox(i)}
                className="rounded-full px-3 py-2 text-sm font-medium text-muted-foreground hover:bg-muted aria-pressed:bg-primary aria-pressed:text-primary-foreground">
                {name}
              </button>
            ))}
          </div>
        )}
        {searching ? (
          <div className="pb-40 lg:grid lg:grid-cols-2 lg:gap-5 lg:pb-0">
            {searchGroups.map((group) => {
              const rows = searchItems.filter((item) => item.kind === group.kind);
              if (!rows.length) return null;
              return (
                <section key={group.kind} aria-label={group.title} className="mb-3">
                  <h2 className="px-4 pb-1 pt-2 text-sm font-semibold text-muted-foreground">
                    {group.title}
                  </h2>
                  <ul>
                    {rows.map((item) => (
                      <li key={`${item.kind}:${item.id}`}>
                        <button
                          type="button"
                          onClick={() => void openResult(item)}
                          className="flex w-full items-center gap-3 px-4 py-2 text-left hover:bg-muted"
                        >
                          <Avatar
                            label={item.title}
                            kind={
                              item.kind === "account"
                                ? "user"
                                : item.kind === "chat"
                                  ? "room"
                                  : item.kind
                            }
                            entityId={
                              item.kind === "account" ? item.id : imageIdentity(item.id).entityId
                            }
                            image={item.image}
                            participants={
                              item.kind === "chat" && item.id.startsWith("r")
                                ? roomParticipants.get(item.id.slice(1))
                                : undefined
                            }
                          />
                          <span className="min-w-0 flex-1">
                            <span className="block truncate font-semibold">
                              {item.kind === "project" ? `#${item.title}` : item.title}
                            </span>
                            {item.subtitle && (
                              <span className="block truncate text-sm text-muted-foreground">
                                {item.subtitle}
                              </span>
                            )}
                          </span>
                        </button>
                      </li>
                    ))}
                  </ul>
                </section>
              );
            })}
            {!searchItems.length && (
              <p className="px-4 py-8 text-center text-sm text-muted-foreground">{t.noResults}</p>
            )}
          </div>
        ) : rooms === null ? (
          <div className="flex justify-center py-8">
            <Loader2 className="h-5 w-5 animate-spin" />
          </div>
        ) : visible.length === 0 ? (
          <p className="px-4 py-8 text-center text-sm text-muted-foreground">{t.empty}</p>
        ) : (
          <ul className="pb-40 lg:pb-0 lg:[&_li]:hover:bg-muted/60">
            {visible.map(({ key, room: r, th, at }) => {
              const title = r
                ? r.kind === "dm"
                  ? (dmPartners.get(r.id)?.name ?? r.title)
                  : r.title
                : label(th!.mindId);
              const lm = r ? lastMsg.get(r.id) : null;
              const snippet = r
                ? lm
                  ? r.kind === "dm"
                    ? lm.body
                    : `${lm.author}: ${lm.body}`
                  : t.noMsg
                : th!.snippet || t.mindChat;
              const body = (
                <>
                  {editing && (
                    <span
                      className={`flex h-6 w-6 shrink-0 items-center justify-center rounded-full border ${selected.has(key) ? "border-primary bg-primary text-primary-foreground" : "border-muted-foreground"}`}
                    >
                      {selected.has(key) && <Check className="h-4 w-4" />}
                    </span>
                  )}
                  <Avatar
                    label={title}
                    kind={r ? (r.kind === "dm" ? "user" : "room") : imageIdentity(th?.mindId).kind}
                    entityId={
                      r
                        ? r.kind === "dm"
                          ? dmPartners.get(r.id)?.id
                          : undefined
                        : imageIdentity(th?.mindId).entityId
                    }
                    image={(r ? roomImage(r) : mindImages.get(th?.mindId ?? "")) ?? null}
                    participants={r ? roomParticipants.get(r.id) : undefined}
                  />
                  <span className="flex min-w-0 flex-1 items-start gap-2 border-b border-border py-3">
                    <span className="min-w-0 flex-1">
                      <span className="block truncate font-semibold">{title}</span>
                      <span className="line-clamp-2 text-sm text-muted-foreground">{snippet}</span>
                    </span>
                    <span className="flex shrink-0 flex-col items-end gap-2">
                      <span className="text-xs text-muted-foreground">{when(at, lang)}</span>
                      {r?.unread && (
                        <span className="h-5 min-w-5 rounded-full bg-primary px-1.5 text-center text-xs leading-5 text-primary-foreground">
                          •
                        </span>
                      )}
                      {th && !editing && (
                        <span className="rounded-full bg-muted px-2 text-xs leading-5">
                          {th.count}
                        </span>
                      )}
                    </span>
                  </span>
                </>
              );
              const cls = "flex w-full items-center gap-3 px-4 text-left";
              if (editing)
                return (
                  <li key={key}>
                    <button type="button" onClick={() => toggle(key)} className={cls}>
                      {body}
                    </button>
                  </li>
                );
              return r ? (
                <li key={key}>
                  <Link to="/chats/$roomId" params={{ roomId: r.id }} className={cls}>
                    {body}
                  </Link>
                </li>
              ) : (
                <li key={key}>
                  <button type="button" onClick={() => setOpenMind(th!.mindId)} className={cls}>
                    {body}
                  </button>
                </li>
              );
            })}
          </ul>
        )}

        </div>
        </div>
        {editing && (
          <div className="fixed inset-x-0 bottom-24 lg:bottom-6 lg:left-[var(--workspace-rail)] z-50 flex justify-center gap-2 px-4">
            {[...selected].filter((k) => k.startsWith("m")).length === 1 && (
              <>
                <button
                  onClick={() => void exportThread([...selected][0]!.slice(1), "md")}
                  className="flex items-center gap-1 rounded-full border border-border bg-card px-4 py-2 text-sm"
                >
                  <Download className="h-4 w-4" />
                  MD
                </button>
                <button
                  onClick={() => void exportThread([...selected][0]!.slice(1), "json")}
                  className="rounded-full border border-border bg-card px-4 py-2 text-sm"
                >
                  JSON
                </button>
              </>
            )}
            <button
              disabled={!selected.size || busy}
              onClick={() => void removeSelected()}
              className="flex items-center gap-1 rounded-full bg-destructive px-5 py-2 text-sm font-semibold text-destructive-foreground disabled:opacity-50"
            >
              <Trash2 className="h-4 w-4" /> {t.del} {selected.size > 0 && `(${selected.size})`}
            </button>
          </div>
        )}
      </div>
      <TalkToMindModal
        open={!!openMind}
        onClose={() => {
          setOpenMind(null);
          void refresh();
        }}
        mindId={openMind}
        mindName={openMind ? label(openMind) : ""}
        lang={lang}
      />
    </main>
  );
}
