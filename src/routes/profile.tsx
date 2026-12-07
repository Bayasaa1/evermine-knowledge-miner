import { createFileRoute, Link } from "@tanstack/react-router";
import { useCallback, useEffect, useState, type ReactNode } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { InterestOnboardingModal } from "@/components/interest-onboarding-modal";
import { loadFeedInterests, saveFeedInterests } from "@/lib/viewer-brain.functions";
import { readLocalInterests, writeLocalInterests } from "@/lib/feed-interests";
import { ArrowRight, Bookmark, Boxes, ExternalLink, KeyRound, MoreHorizontal, PenSquare, Settings, Share2, Users, Wallet } from "lucide-react";
import { toast } from "sonner";

import { AccountMenu } from "@/components/account-menu";
import { ThemeSwitcher } from "@/components/theme-switcher";
import { LanguageSelector } from "@/components/language-selector";
import { FriendsPanel } from "@/components/friends-panel";
import type { Graph } from "@/lib/friends";
import { UsernameEditor } from "@/components/username-editor";
import { SavedMinds } from "@/components/saved-minds";
import { VaultHub, type VaultPersonaSelection } from "@/components/vault-hub";
import { CreatorProfileEditor } from "@/components/creator-profile-editor";
import { AiKeysCard } from "@/components/ai-keys-card";
import { CreatorEarnings } from "@/components/payout-setup";
import { TokenUsagePanel } from "@/components/token-usage-panel";
import { TokenHistory } from "@/components/token-history";
import { AiRolesCard } from "@/components/ai-roles-card";
import { ChevronDown, ChevronUp, Info } from "lucide-react";
import { EntityImage } from "@/components/entity-image";
import { StoryArchive } from "@/components/story-archive";
import { StoryAvatar } from "@/components/story-avatar";
import { StoryHighlights } from "@/components/story-highlights";
import { pickCopy, useLang } from "@/lib/i18n";
import { useAuth } from "@/hooks/use-auth";
import { getMyUsername } from "@/lib/friends";
import { AccountConnectionsSheet } from "@/components/social/account-connections-sheet";
import { AccountProfileEditor, type AccountEditResult } from "@/components/social/account-profile-editor";
import { ShareModal } from "@/components/share-modal";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { Button } from "@/components/ui/button";
import { socialPageQuery, withAccountFollowingDelta, type SocialPage } from "@/lib/social-page";
import type { ConnectionDirection } from "@/lib/social-connections";

const copy = {
  en: { people: "People", subscribers: "Subscribers", followers: "Followers", following: "Following", projects: "Projects", edit: "Edit Profile", share: "Share", settings: "Settings", storyArchive: "Story Archive", storySoon: "Story Archive is coming in Step 3.", vault: "Vault", api: "API", more: "More", publicProfile: "View public profile",
    openApi: "Roles, history and full API Manager", apiHint: "Your own keys — never shared, never Evermind credits.",
    posts: "Posts & stories", earnings: "Earnings & unclaimed balance", language: "Language",
    roles: "Who runs what", usage: "Tokens & spend", history: "History", priceTitle: "What $10 gets you", priceRows: [["Gemini (free)", "Light daily use, no card"], ["Gemini (paid)", "60–70 hours of video mining"], ["DeepSeek", "Chat + translation for months"], ["OpenAI", "Most reliable, slightly pricier"], ["Claude", "Best writing, runs out fastest"], ["ElevenLabs", "About 60–70 minutes of cloned voice"]] },
  mn: { people: "Хүмүүс", subscribers: "Дагагчид", followers: "Дагагчид", following: "Дагасан", projects: "Төслүүд", edit: "Профайл засах", share: "Хуваалцах", settings: "Тохиргоо", storyArchive: "Стори архив", storySoon: "Стори архив Step 3-д нээгдэнэ.", vault: "Vault", api: "API", more: "Бусад", publicProfile: "Олон нийтийн профайл харах",
    openApi: "Үүрэг, түүх, бүтэн API удирдлага", apiHint: "Таны өөрийн түлхүүр — хэзээ ч хуваалцахгүй.",
    posts: "Пост & стори", earnings: "Орлого & үлдэгдэл", language: "Хэл",
    roles: "Хэн юу ажиллуулах", usage: "Токен ба зардал", history: "Түүх", priceTitle: "$10-аар юу амжуулах вэ", priceRows: [["Gemini (үнэгүй)", "Өдөр тутмын хөнгөн хэрэглээ, карт хэрэггүй"], ["Gemini (төлбөртэй)", "60–70 цагийн видео олборлолт"], ["DeepSeek", "Чат + орчуулга хэдэн сар"], ["OpenAI", "Хамгийн найдвартай, бага зэрэг үнэтэй"], ["Claude", "Хамгийн сайн бичвэр, хурдан дуусна"], ["ElevenLabs", "Ойролцоогоор 60–70 минут дуу"]] },
  ko: { people: "사람들", subscribers: "구독자", followers: "팔로워", following: "구독 중", projects: "프로젝트", edit: "프로필 편집", share: "공유", settings: "설정", storyArchive: "스토리 보관함", storySoon: "스토리 보관함은 3단계에서 제공됩니다.", vault: "볼트", api: "API", more: "더보기", publicProfile: "공개 프로필 보기",
    openApi: "역할, 기록, 전체 API 관리", apiHint: "내 키만 사용 — 공유되지 않습니다.",
    posts: "게시물 & 스토리", earnings: "수익 & 미청구 잔액", language: "언어",
    roles: "누가 무엇을 실행", usage: "토큰과 비용", history: "기록", priceTitle: "$10로 할 수 있는 것", priceRows: [["Gemini (무료)", "가벼운 일상 사용, 카드 불필요"], ["Gemini (유료)", "60–70시간 영상 마이닝"], ["DeepSeek", "채팅 + 번역 몇 달"], ["OpenAI", "가장 안정적, 약간 비쌈"], ["Claude", "최고의 글, 가장 빨리 소진"], ["ElevenLabs", "약 60–70분 음성"]] },
} as const;

export const Route = createFileRoute("/profile")({
  validateSearch: (search: Record<string, unknown>): { create?: "persona" } => ({ ...(search["create"] === "persona" ? { create: "persona" as const } : {}) }),
  head: () => ({
    meta: [
      { title: "Profile — Evermind" },
      { name: "description", content: "Your Evermind profile: friends, subscribers, Mind vaults and your own AI keys." },
      { property: "og:title", content: "Profile — Evermind" },
      { property: "og:description", content: "Manage friends, vaults and API keys in Evermind." },
      { property: "og:type", content: "profile" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: ProfilePage,
});

function ProfilePage() {
  const { profile, isAuthenticated, userId } = useAuth();
  const { lang } = useLang();
  const t = pickCopy(copy, lang);
  const search = Route.useSearch();
  const queryClient = useQueryClient();
  const [tab, setTab] = useState<"people" | "vault" | "api" | "more">("vault");
  const [persona, setPersona] = useState<VaultPersonaSelection>(null);
  const [peopleTab, setPeopleTab] = useState<"subscribers" | "following">("subscribers");
  const [counts, setCounts] = useState({ subscribers: 0, following: 0 });
  const onCounts = useCallback((g: Graph) => setCounts({ subscribers: g.subscribers.length + g.friends.length, following: g.following.length + g.friends.length }), []);
  const [editInterests, setEditInterests] = useState(false);
  const [walletOpen, setWalletOpen] = useState(false);
  const [priceInfo, setPriceInfo] = useState(false);
  const [myInterests, setMyInterests] = useState<string[]>([]);
  const [publicHandle, setPublicHandle] = useState<string | null>(null);
  const [editing, setEditing] = useState(false);
  const [archiveOpen, setArchiveOpen] = useState(false);
  const [sharing, setSharing] = useState(false);
  const [connectionTab, setConnectionTab] = useState<ConnectionDirection | null>(null);
  const [ownerDetails, setOwnerDetails] = useState<AccountEditResult | null>(null);
  const { data: publicPage } = useQuery({ ...socialPageQuery("account", publicHandle ?? "pending"), enabled: Boolean(publicHandle) });
  const publicAccount = publicPage?.account;
  useEffect(() => {
    setPublicHandle(null);
    setOwnerDetails(null);
    if (!userId) return;
    void getMyUsername().then(setPublicHandle).catch(() => {});
  }, [userId]);
  useEffect(() => {
    setMyInterests(readLocalInterests()?.tags ?? []);
    if (!isAuthenticated) return;
    loadFeedInterests().then((r) => { if (r?.tags.length) setMyInterests(r.tags); }).catch(() => undefined);
  }, [isAuthenticated]);
  const ownerName = ownerDetails?.name ?? publicAccount?.name ?? profile?.displayName ?? "Guest";
  const ownerAvatar = ownerDetails?.avatarUrl ?? publicAccount?.avatarUrl ?? profile?.avatarUrl ?? null;
  const ownerBio = ownerDetails?.bio ?? publicAccount?.bio ?? "";
  const accountEdited = (value: AccountEditResult) => {
    setOwnerDetails(value);
    setPublicHandle(value.username);
    void queryClient.invalidateQueries({ queryKey: ["social-page"] });
  };

  return (
    <div className="min-h-screen bg-background pb-36 text-foreground">
      <div className="mx-auto max-w-2xl px-4 py-8">
        <div className="flex items-center gap-4 rounded-2xl border border-border bg-card p-5">
          {isAuthenticated && profile ? <StoryAvatar userId={profile.id} name={ownerName} src={ownerAvatar} owner className="h-14 w-14 text-lg font-semibold" onChanged={() => { void queryClient.invalidateQueries({ queryKey: ["stories"] }); }} />
            : <EntityImage name="Evermind" className="h-14 w-14 rounded-full text-lg font-semibold" />}
          <div className="min-w-0 flex-1">
            <h1 className="break-words text-lg font-semibold">
              {pickCopy({ en: "Profile", mn: "Профайл", ko: "프로필" }, lang)} — {" "}
              {ownerName}
            </h1>
            {isAuthenticated ? <UsernameEditor onSaved={setPublicHandle} /> : <p className="text-xs text-muted-foreground">A life becomes a mind.</p>}
            {ownerBio && <p className="mt-2 line-clamp-2 text-xs leading-5 text-muted-foreground">{ownerBio}</p>}
            {publicHandle && <Link to="/u/$handle" params={{ handle: publicHandle }} className="mt-2 inline-flex items-center gap-1 text-xs font-medium text-primary hover:underline"><ExternalLink className="size-3.5" />{t.publicProfile}</Link>}
          </div>
          <DropdownMenu><DropdownMenuTrigger asChild><Button variant="ghost" size="icon" aria-label={t.more}><MoreHorizontal /></Button></DropdownMenuTrigger><DropdownMenuContent align="end">
            <DropdownMenuItem onSelect={() => setTab("more")}><Settings />{t.settings}</DropdownMenuItem>
            <DropdownMenuItem onSelect={() => setArchiveOpen(true)}><Bookmark />{t.storyArchive}</DropdownMenuItem>
          </DropdownMenuContent></DropdownMenu>
          <AccountMenu compact />
        </div>

        {isAuthenticated && <>
          <div className="mt-3 grid grid-cols-3 gap-2 text-center">
            <button onClick={() => setTab("vault")} className="rounded-xl border border-border bg-card py-2.5"><p className="text-base font-semibold">{publicAccount?.projects ?? 0}</p><p className="text-[11px] text-muted-foreground">{t.projects}</p></button>
            {(["followers", "following"] as const).map((k) => (
              <button key={k} onClick={() => setConnectionTab(k)} className="rounded-xl border border-border bg-card py-2.5">
                <p className="text-base font-semibold">{k === "followers" ? publicAccount?.followers ?? counts.subscribers : publicAccount?.following ?? counts.following}</p>
                <p className="text-[11px] text-muted-foreground">{t[k]}</p>
              </button>
            ))}
          </div>
          <div className="mt-2 flex gap-2"><Button variant="secondary" className="flex-1" onClick={() => setEditing(true)}>{t.edit}</Button>{publicHandle && <Button className="flex-1" onClick={() => setSharing(true)}><Share2 />{t.share}</Button>}</div>
          <StoryHighlights userId={userId!} />
        </>}

        <div className="sticky top-0 z-10 -mx-4 mt-4 flex gap-1 bg-background/95 px-4 py-2 backdrop-blur">
          {([["people", Users], ["vault", Boxes], ["api", KeyRound], ["more", Settings]] as const).map(([k, Icon]) => (
            <button key={k} onClick={() => setTab(k)}
              className={`flex flex-1 items-center justify-center gap-1.5 rounded-full py-2 text-xs font-semibold ${tab === k ? "bg-foreground text-background" : "text-muted-foreground"}`}>
              <Icon className="h-4 w-4" />{t[k]}
            </button>
          ))}
        </div>

        <div className="mt-3">
          <div className={tab === "people" ? "" : "hidden"}>
            <FriendsPanel onCounts={onCounts} initialTab={peopleTab} />
          </div>
          {tab === "vault" && (
            <div className="space-y-6">
              <Link to="/mining" className="inline-flex items-center gap-1.5 rounded-lg border border-border px-3 py-1.5 text-xs font-medium text-muted-foreground hover:bg-muted hover:text-foreground">
                <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-primary" />Live mining progress
              </Link>
              <VaultHub lang={lang} selected={persona} onSelect={setPersona} startCreating={search.create === "persona"} />
              <div className="space-y-6 border-t border-border pt-6">
                <CreatorProfileEditor personaId={persona?.id ?? null} lang={lang} />
                <SavedMinds lang={lang} forcedPersona={persona ?? undefined} />
              </div>
            </div>
          )}
          {tab === "api" && (
            <div className="space-y-3">
              <div className="flex items-start gap-2">
                <p className="flex-1 text-xs text-muted-foreground">{t.apiHint}</p>
                <button type="button" onClick={() => setPriceInfo((v) => !v)} aria-label={t.priceTitle} title={t.priceTitle}
                  className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full border border-border text-muted-foreground hover:text-foreground">
                  <Info className="h-4 w-4" />
                </button>
              </div>
              {priceInfo && (
                <div className="rounded-xl border border-border bg-card p-3 text-xs">
                  <p className="mb-2 font-semibold">{t.priceTitle}</p>
                  <ul className="space-y-1.5">
                    {t.priceRows.map(([name, what]) => (
                      <li key={name}><span className="font-medium">{name}</span><span className="text-muted-foreground"> — {what}</span></li>
                    ))}
                  </ul>
                </div>
              )}
              <AiKeysCard />
              <ApiSection title={t.roles} defaultOpen={false}><AiRolesCard /></ApiSection>
              <ApiSection title={t.usage} defaultOpen={false}><TokenUsagePanel lang={lang} /></ApiSection>
              <ApiSection title={t.history} defaultOpen={false}><TokenHistory lang={lang} /></ApiSection>
            </div>
          )}
          {tab === "more" && (
            <div className="grid gap-3">
              <button type="button" onClick={() => setEditInterests(true)} className="flex items-center gap-3 rounded-xl border border-border bg-card p-4 text-left">
                <span className="text-lg">🎯</span>
                <span className="text-sm font-medium">{lang === "mn" ? "Фийдийн сонирхлоо засах" : lang === "ko" ? "피드 관심사 편집" : "Edit My Feed Interests"}</span>
              </button>
              {editInterests && (
                <InterestOnboardingModal
                  initial={myInterests}
                  onSave={(tags) => {
                    writeLocalInterests(tags);
                    setMyInterests(tags);
                    setEditInterests(false);
                    if (isAuthenticated) void saveFeedInterests({ data: { tags } }).catch(() => undefined);
                    toast.success(lang === "mn" ? "Сонирхол хадгалагдлаа" : lang === "ko" ? "관심사가 저장되었습니다" : "Feed interests saved");
                  }}
                  onClose={() => setEditInterests(false)}
                />
              )}
              <Link to="/community" className="flex items-center gap-3 rounded-xl border border-border bg-card p-4">
                <PenSquare className="h-5 w-5" /><span className="text-sm font-medium">{t.posts}</span>
              </Link>
              <button type="button" onClick={() => setWalletOpen((v) => !v)} className="flex items-center justify-between gap-3 rounded-xl border border-border bg-card p-4 text-left">
                <span className="flex items-center gap-3"><Wallet className="h-5 w-5 text-primary" /><span className="text-sm font-medium">{t.earnings}</span></span>
                <ArrowRight className={`h-4 w-4 transition-transform ${walletOpen ? "rotate-90" : ""}`} />
              </button>
              {walletOpen && (
                <div className="space-y-3 rounded-xl border border-border bg-card p-4">
                  <CreatorEarnings lang={lang} />
                </div>
              )}
              <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-border bg-card p-4">
                <h2 className="text-sm font-medium">{t.language}</h2>
                <LanguageSelector variant="inline" />
              </div>
              <ThemeSwitcher />
            </div>
          )}
        </div>
      </div>
      {userId && <StoryArchive open={archiveOpen} onOpenChange={setArchiveOpen} />}
      {userId && <AccountProfileEditor userId={userId} open={editing} onClose={() => setEditing(false)} fallbackName={ownerName} fallbackHandle={publicHandle ?? ""} fallbackAvatar={ownerAvatar} fallbackBio={ownerBio} onSaved={accountEdited} />}
      {userId && publicHandle && <AccountConnectionsSheet accountId={userId} accountName={ownerName} open={connectionTab !== null} initialTab={connectionTab ?? "followers"} onOpenChange={(open) => { if (!open) setConnectionTab(null); }} onFollowChange={(_id, following) => { if (publicHandle) queryClient.setQueryData<SocialPage>(["social-page", "account", publicHandle], (current) => current ? withAccountFollowingDelta(current, following ? 1 : -1) : current); }} />}
      {publicHandle && sharing && <ShareModal open onClose={() => setSharing(false)} content={{ kind: "mind", id: userId ?? "", title: ownerName, handle: publicHandle, image: ownerAvatar, url: `/u/${publicHandle}` }} />}
    </div>
  );
}

function ApiSection({ title, defaultOpen, children }: { title: string; defaultOpen: boolean; children: ReactNode }) {
  const [open, setOpen] = useState(defaultOpen);
  return (
    <div className="rounded-xl border border-border bg-card">
      <button type="button" onClick={() => setOpen((v) => !v)} aria-expanded={open}
        className="flex w-full items-center justify-between p-4 text-left text-sm font-medium">
        {title}
        {open ? <ChevronUp className="h-4 w-4" /> : <ChevronDown className="h-4 w-4" />}
      </button>
      {open && <div className="border-t border-border p-3">{children}</div>}
    </div>
  );
}
