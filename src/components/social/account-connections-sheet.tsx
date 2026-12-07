import { useEffect, useState } from "react";
import { Link, useNavigate } from "@tanstack/react-router";
import { Loader2, Search, UserCheck, UserPlus } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle } from "@/components/ui/sheet";
import { EntityImage } from "@/components/entity-image";
import { SocialLoading } from "@/components/social/social-loading";
import { useAuth } from "@/hooks/use-auth";
import { subscribe, unsubscribe } from "@/lib/friends";
import { pickCopy, useLang } from "@/lib/i18n";
import { filterSocialConnections, loadSocialConnections, withConnectionFollow, type ConnectionDirection, type SocialConnection } from "@/lib/social-connections";

const COPY = {
  en: { followers: "Followers", following: "Following", search: "Search people", follow: "Follow", followed: "Following", empty: "No people found.", failed: "Could not load this list.", retry: "Try again", signin: "Sign in to follow people.", actionFailed: "Could not update Follow. Please try again." },
  mn: { followers: "Дагагчид", following: "Дагасан", search: "Хүн хайх", follow: "Дагах", followed: "Дагасан", empty: "Хүн олдсонгүй.", failed: "Жагсаалтыг ачаалж чадсангүй.", retry: "Дахин оролдох", signin: "Хүн дагахын тулд нэвтрэнэ үү.", actionFailed: "Дагалтыг шинэчилж чадсангүй. Дахин оролдоно уу." },
  ko: { followers: "팔로워", following: "팔로잉", search: "사람 검색", follow: "팔로우", followed: "팔로잉", empty: "사람을 찾을 수 없습니다.", failed: "목록을 불러오지 못했습니다.", retry: "다시 시도", signin: "사람을 팔로우하려면 로그인하세요.", actionFailed: "팔로우 상태를 변경하지 못했습니다. 다시 시도하세요." },
} as const;

type Collections = Record<ConnectionDirection, SocialConnection[]>;

export function AccountConnectionsSheet({ accountId, accountName, open, initialTab, onOpenChange, onFollowChange }: {
  accountId: string;
  accountName: string;
  open: boolean;
  initialTab: ConnectionDirection;
  onOpenChange: (open: boolean) => void;
  onFollowChange?: (id: string, following: boolean) => void;
}) {
  const { lang } = useLang();
  const t = pickCopy(COPY, lang);
  const { userId } = useAuth();
  const navigate = useNavigate();
  const [tab, setTab] = useState<ConnectionDirection>(initialTab);
  const [query, setQuery] = useState("");
  const [collections, setCollections] = useState<Collections | null>(null);
  const [failed, setFailed] = useState(false);
  const [reload, setReload] = useState(0);
  const [busy, setBusy] = useState<string | null>(null);

  useEffect(() => {
    if (!open) return;
    let live = true;
    setTab(initialTab);
    setQuery("");
    setCollections(null);
    setFailed(false);
    void Promise.all([loadSocialConnections(accountId, "followers"), loadSocialConnections(accountId, "following")])
      .then(([followers, following]) => { if (live) setCollections({ followers, following }); })
      .catch(() => { if (live) setFailed(true); });
    return () => { live = false; };
  }, [open, accountId, initialTab, reload]);

  const toggle = async (person: SocialConnection) => {
    if (!userId) { toast.error(t.signin); await navigate({ to: "/auth" }); return; }
    if (busy) return;
    const previous = person.isFollowing;
    const next = !previous;
    setBusy(person.id);
    setCollections((current) => current ? {
      followers: withConnectionFollow(current.followers, person.id, next),
      following: withConnectionFollow(current.following, person.id, next),
    } : current);
    onFollowChange?.(person.id, next);
    try {
      if (next) await subscribe(person.id); else await unsubscribe(person.id);
    } catch {
      setCollections((current) => current ? {
        followers: withConnectionFollow(current.followers, person.id, previous),
        following: withConnectionFollow(current.following, person.id, previous),
      } : current);
      onFollowChange?.(person.id, previous);
      toast.error(t.actionFailed);
    } finally { setBusy(null); }
  };

  const visible = filterSocialConnections(collections?.[tab] ?? [], query);
  return <Sheet open={open} onOpenChange={onOpenChange}>
    <SheetContent side="bottom" closeLabel={pickCopy({ en: "Close", mn: "Хаах", ko: "닫기" }, lang)} className="mx-auto flex max-h-[82dvh] w-full max-w-xl flex-col rounded-t-3xl border-border p-0" aria-describedby="connection-sheet-description">
      <div className="mx-auto mt-2 h-1 w-9 rounded-full bg-muted-foreground/30" aria-hidden="true" />
      <SheetHeader className="px-5 pb-0 pt-2 text-left">
        <SheetTitle className="pr-8 text-base">{accountName}</SheetTitle>
        <SheetDescription id="connection-sheet-description" className="sr-only">{t.followers} / {t.following}</SheetDescription>
      </SheetHeader>
      <div className="grid grid-cols-2 border-b border-border" role="tablist">
        {(["followers", "following"] as const).map((item) => <button key={item} type="button" role="tab" aria-selected={tab === item} onClick={() => setTab(item)} className={`border-b-2 py-3 text-sm font-semibold ${tab === item ? "border-primary text-foreground" : "border-transparent text-muted-foreground"}`}>
          {t[item]} · {collections?.[item].length ?? "—"}
        </button>)}
      </div>
      <div className="px-5 pt-4">
        <div className="relative"><Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" /><input value={query} onChange={(event) => setQuery(event.target.value)} aria-label={t.search} placeholder={t.search} className="h-10 w-full rounded-full border border-border bg-card pl-9 pr-4 text-base outline-none focus:border-primary" /></div>
      </div>
      <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-5 pb-[max(20px,env(safe-area-inset-bottom))] pt-2">
        {failed ? <div className="py-10 text-center text-sm text-muted-foreground"><p>{t.failed}</p><Button variant="ghost" size="sm" onClick={() => setReload((value) => value + 1)}>{t.retry}</Button></div>
          : !collections ? <SocialLoading variant="connections" />
            : visible.length === 0 ? <div className="py-10 text-center text-sm text-muted-foreground"><p>{query ? t.empty : pickCopy(tab === "followers" ? { en: "No followers yet.", mn: "Одоогоор дагагч алга.", ko: "아직 팔로워가 없습니다." } : { en: "Not following anyone yet.", mn: "Одоогоор хэнийг ч дагаагүй.", ko: "아직 팔로우한 사람이 없습니다." }, lang)}</p><Button variant="ghost" size="sm" asChild><Link to="/search" search={{ q: "" }} onClick={() => onOpenChange(false)}>{t.search}</Link></Button></div>
              : <ul className="divide-y divide-border">{visible.map((person) => <li key={person.id} className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-2 py-3 sm:flex">
                <Link to="/u/$handle" params={{ handle: person.username }} onClick={() => onOpenChange(false)} className="flex min-w-0 flex-1 items-center gap-3">
                  <EntityImage kind="user" entityId={person.id} src={person.avatarUrl} name={person.name} className="size-11 shrink-0 rounded-full text-xs font-semibold" />
                  <span className="min-w-0"><span className="block truncate text-sm font-medium">{person.name}</span><span className="block truncate text-xs text-muted-foreground">@{person.username}</span></span>
                </Link>
                {person.id !== userId && <Button type="button" size="sm" variant={person.isFollowing ? "secondary" : "default"} disabled={busy === person.id} onClick={() => void toggle(person)} className="min-w-24 shrink-0 rounded-full">
                  {busy === person.id ? <Loader2 className="animate-spin" /> : person.isFollowing ? <UserCheck /> : <UserPlus />}{person.isFollowing ? t.followed : t.follow}
                </Button>}
              </li>)}</ul>}
      </div>
    </SheetContent>
  </Sheet>;
}
