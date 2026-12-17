import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { lazy, Suspense, useMemo, useState, type ComponentType, type ReactNode } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle } from "@/components/ui/alert-dialog";
import { supabase } from "@/integrations/supabase/client";
import { ShieldCheck, ArrowLeft, Archive, Bookmark, Boxes, ChevronDown, ChevronRight, ChevronUp, Info, KeyRound, Languages, LogOut, PenSquare, Pickaxe, Plug, Search, Sparkles, Target, UserCog, Users, Wallet } from "lucide-react";
import { useAuth } from "@/hooks/use-auth";
import { pickCopy, useLang } from "@/lib/i18n";
import type { LangCode } from "@/lib/languages";
import { LanguageSelector } from "@/components/language-selector";
import { ThemeSwitcher } from "@/components/theme-switcher";
import { FriendsPanel } from "@/components/friends-panel";
const SavedMinds = lazy(() => import("@/components/saved-minds").then((m) => ({ default: m.SavedMinds })));
import type { VaultPersonaSelection } from "@/components/vault-hub";
const VaultHub = lazy(() => import("@/components/vault-hub").then((m) => ({ default: m.VaultHub })));
import { CreatorProfileEditor } from "@/components/creator-profile-editor";
const AiKeysCard = lazy(() => import("@/components/ai-keys-card").then((m) => ({ default: m.AiKeysCard })));
const AiRolesCard = lazy(() => import("@/components/ai-roles-card").then((m) => ({ default: m.AiRolesCard })));
const TokenUsagePanel = lazy(() => import("@/components/token-usage-panel").then((m) => ({ default: m.TokenUsagePanel })));
const TokenHistory = lazy(() => import("@/components/token-history").then((m) => ({ default: m.TokenHistory })));
const ConnectorsHub = lazy(() => import("@/components/connectors-hub").then((m) => ({ default: m.ConnectorsHub })));
import { CryptoPaymentSettings } from "@/components/crypto-payment-settings";
const StoryArchive = lazy(() => import("@/components/story-archive").then((m) => ({ default: m.StoryArchive })));
import { InterestOnboardingModal } from "@/components/interest-onboarding-modal";
import { AccountProfileEditor } from "@/components/social/account-profile-editor";
import { loadFeedInterests, saveFeedInterests } from "@/lib/viewer-brain.functions";
import { readLocalInterests, writeLocalInterests } from "@/lib/feed-interests";
import { getMyUsername } from "@/lib/friends";

type Panel = "vault" | "api" | "connectors" | "people" | "earnings" | "security" | "about";
const PANELS: readonly Panel[] = ["vault", "api", "connectors", "people", "earnings", "security", "about"];
const APP_VERSION = "1.0";

const COPY = {
  en: { security: "Account & security", about: "About Evermind", sInfo: "More info & support", sLogin: "Login", email: "Email", newPw: "New password", pwSave: "Change password", pwShort: "Use at least 8 characters.", pwDone: "Password changed", pwFail: "Could not change the password. Sign in again and retry.", version: "Version", aboutText: "Evermind turns videos into Minds you can talk to. All AI runs on your own keys.", signoutQ: "Log out of Evermind?", signoutD: "You can sign back in anytime. Your Minds and keys stay saved.", cancel: "Cancel", title: "Settings & activity", back: "Back", search: "Search settings", none: "No settings match.",
    sAccount: "Your account", sEvermind: "Your Evermind", sAi: "AI & tools", sMore: "Subscriptions & Payments",
    account: "Account details & security", language: "Language", vault: "Vault", mining: "Live mining progress", archive: "Story archive", saved: "Saved", interests: "Feed interests", posts: "Posts & stories",
    api: "API keys", connectors: "Connectors & Agents", personas: "Manage personas", people: "People", subscriptions: "My Subscriptions", earnings: "Payout Wallets", signout: "Sign out", saveInterests: "Feed interests saved",
    apiHint: "Your own keys — never shared, never Evermind credits.", roles: "Who runs what", usage: "Tokens & spend", history: "History", priceTitle: "What $10 gets you",
    priceRows: [["Gemini (free)", "Light daily use, no card"], ["Gemini (paid)", "60–70 hours of video mining"], ["DeepSeek", "Chat + translation for months"], ["OpenAI", "Most reliable, slightly pricier"], ["Claude", "Best writing, runs out fastest"], ["ElevenLabs", "About 60–70 minutes of cloned voice"]] },
  mn: { security: "Бүртгэл ба аюулгүй байдал", about: "Evermind-ийн тухай", sInfo: "Мэдээлэл ба тусламж", sLogin: "Нэвтрэлт", email: "Имэйл", newPw: "Шинэ нууц үг", pwSave: "Нууц үг солих", pwShort: "Дор хаяж 8 тэмдэгт.", pwDone: "Нууц үг солигдлоо", pwFail: "Нууц үг солигдсонгүй. Дахин нэвтрээд оролдоно уу.", version: "Хувилбар", aboutText: "Evermind бичлэгүүдийг ярилцах боломжтой Mind болгоно. Бүх AI таны өөрийн түлхүүрээр ажиллана.", signoutQ: "Evermind-аас гарах уу?", signoutD: "Хүссэн үедээ буцаж нэвтэрч болно. Mind, түлхүүрүүд тань хадгалагдана.", cancel: "Болих", title: "Тохиргоо ба үйл ажиллагаа", back: "Буцах", search: "Тохиргоо хайх", none: "Тохирох тохиргоо алга.",
    sAccount: "Таны бүртгэл", sEvermind: "Таны Evermind", sAi: "AI ба хэрэгслүүд", sMore: "Захиалга ба төлбөр",
    account: "Бүртгэлийн мэдээлэл ба аюулгүй байдал", language: "Хэл", vault: "Vault", mining: "Шууд майнингийн явц", archive: "Стори архив", saved: "Хадгалсан", interests: "Фийдийн сонирхол", posts: "Пост & стори",
    api: "API түлхүүрүүд", connectors: "Холбогч ба Агент", personas: "Персонууд удирдах", people: "Хүмүүс", subscriptions: "Миний захиалгууд", earnings: "Төлбөр авах хэтэвчүүд", signout: "Гарах", saveInterests: "Сонирхол хадгалагдлаа",
    apiHint: "Таны өөрийн түлхүүр — хэзээ ч хуваалцахгүй.", roles: "Хэн юу ажиллуулах", usage: "Токен ба зардал", history: "Түүх", priceTitle: "$10-аар юу амжуулах вэ",
    priceRows: [["Gemini (үнэгүй)", "Өдөр тутмын хөнгөн хэрэглээ, карт хэрэггүй"], ["Gemini (төлбөртэй)", "60–70 цагийн видео олборлолт"], ["DeepSeek", "Чат + орчуулга хэдэн сар"], ["OpenAI", "Хамгийн найдвартай, бага зэрэг үнэтэй"], ["Claude", "Хамгийн сайн бичвэр, хурдан дуусна"], ["ElevenLabs", "Ойролцоогоор 60–70 минут дуу"]] },
  ko: { security: "계정 및 보안", about: "Evermind 정보", sInfo: "정보 및 지원", sLogin: "로그인", email: "이메일", newPw: "새 비밀번호", pwSave: "비밀번호 변경", pwShort: "8자 이상 입력하세요.", pwDone: "비밀번호가 변경되었습니다", pwFail: "비밀번호를 변경하지 못했습니다. 다시 로그인 후 시도하세요.", version: "버전", aboutText: "Evermind는 영상을 대화할 수 있는 마인드로 바꿉니다. 모든 AI는 내 키로 실행됩니다.", signoutQ: "Evermind에서 로그아웃할까요?", signoutD: "언제든 다시 로그인할 수 있습니다. 마인드와 키는 저장됩니다.", cancel: "취소", title: "설정 및 활동", back: "뒤로", search: "설정 검색", none: "일치하는 설정이 없습니다.",
    sAccount: "내 계정", sEvermind: "내 Evermind", sAi: "AI 및 도구", sMore: "구독 및 결제",
    account: "계정 정보 및 보안", language: "언어", vault: "볼트", mining: "실시간 마이닝 진행", archive: "스토리 보관함", saved: "저장됨", interests: "피드 관심사", posts: "게시물 & 스토리",
    api: "API 키", connectors: "커넥터 및 에이전트", personas: "페르소나 관리", people: "사람들", subscriptions: "내 구독", earnings: "수령 지갑", signout: "로그아웃", saveInterests: "관심사가 저장되었습니다",
    apiHint: "내 키만 사용 — 공유되지 않습니다.", roles: "누가 무엇을 실행", usage: "토큰과 비용", history: "기록", priceTitle: "$10로 할 수 있는 것",
    priceRows: [["Gemini (무료)", "가벼운 일상 사용, 카드 불필요"], ["Gemini (유료)", "60–70시간 영상 마이닝"], ["DeepSeek", "채팅 + 번역 몇 달"], ["OpenAI", "가장 안정적, 약간 비쌈"], ["Claude", "최고의 글, 가장 빨리 소진"], ["ElevenLabs", "약 60–70분 음성"]] },
} as const;

export const Route = createFileRoute("/settings")({
  validateSearch: (search: Record<string, unknown>): { panel?: Panel; create?: "persona" } => ({
    ...(PANELS.includes(search["panel"] as Panel) ? { panel: search["panel"] as Panel } : {}),
    ...(search["create"] === "persona" ? { create: "persona" as const } : {}),
  }),
  head: () => ({ meta: [
    { title: "Settings & activity — Evermind" },
    { name: "description", content: "Manage your Evermind account, vault, AI keys, personas and activity." },
    { property: "og:title", content: "Settings & activity — Evermind" },
    { property: "og:description", content: "Account, vault, API keys and personas in one place." },
    { property: "og:type", content: "website" },
    { name: "twitter:card", content: "summary" },
  ] }),
  component: SettingsPage,
});

type Row = { key: string; label: string; icon: ComponentType<{ className?: string }>; run?: () => void; to?: "/mining" | "/vaults" | "/community"; trailing?: ReactNode; kw?: string };

function SettingsPage() {
  const { lang } = useLang();
  const t = pickCopy(COPY, lang);
  const search = Route.useSearch();
  const navigate = useNavigate({ from: "/settings" });
  const { userId, profile, isAuthenticated, signOut } = useAuth();
  const queryClient = useQueryClient();
  const [q, setQ] = useState("");
  const [archiveOpen, setArchiveOpen] = useState(false);
  const [editing, setEditing] = useState(false);
  const [interestsOpen, setInterestsOpen] = useState(false);
  const [interests, setInterests] = useState<string[]>([]);
  const [handle, setHandle] = useState("");
  const [confirmOut, setConfirmOut] = useState(false);
  const open = (panel: Panel) => void navigate({ search: { panel } });

  const openInterests = () => {
    setInterests(readLocalInterests()?.tags ?? []);
    setInterestsOpen(true);
    if (isAuthenticated) loadFeedInterests().then((r) => { if (r?.tags.length) setInterests(r.tags); }).catch(() => undefined);
  };
  const openAccount = () => { setEditing(true); void getMyUsername().then((h) => setHandle(h ?? "")).catch(() => undefined); };

  const sections: { title: string; rows: Row[] }[] = [
    { title: t.sAccount, rows: [
      { key: "account", label: t.account, icon: UserCog, run: openAccount, kw: "profile name bio photo профайл нэр 프로필" },
      ...(isAuthenticated ? [{ key: "security", label: t.security, icon: ShieldCheck, run: () => open("security"), kw: "password email нууц үг имэйл 비밀번호 이메일" }] : []),
      { key: "language", label: t.language, icon: Languages, kw: "english mongolian korean хэл орчуулга 언어 번역", trailing: <LanguageSelector variant="inline" /> },
    ] },
    { title: t.sEvermind, rows: [
      { key: "vault", label: t.vault, icon: Boxes, run: () => open("vault") },
      { key: "mining", label: t.mining, icon: Pickaxe, to: "/mining" },
      { key: "archive", label: t.archive, icon: Archive, run: () => setArchiveOpen(true) },
      { key: "saved", label: t.saved, icon: Bookmark, to: "/vaults" },
      { key: "interests", label: t.interests, icon: Target, run: openInterests },
      { key: "posts", label: t.posts, icon: PenSquare, to: "/community" },
    ] },
    { title: t.sAi, rows: [
      { key: "api", label: t.api, icon: KeyRound, run: () => open("api") },
      { key: "connectors", label: t.connectors, icon: Plug, run: () => open("connectors"), kw: "mcp webhook agent connector холбогч агент 커넥터 에이전트" },
      { key: "personas", label: t.personas, icon: Sparkles, run: () => open("vault") },
      { key: "people", label: t.people, icon: Users, run: () => open("people") },
    ] },
    { title: t.sMore, rows: [
      { key: "subscriptions", label: t.subscriptions, icon: Users, run: () => open("earnings") },
      { key: "earnings", label: t.earnings, icon: Wallet, run: () => open("earnings") },
    ] },
    { title: t.sInfo, rows: [
      { key: "about", label: t.about, icon: Info, run: () => open("about"), kw: "version help support тусламж 도움말" },
    ] },
    ...(isAuthenticated ? [{ title: t.sLogin, rows: [{ key: "signout", label: t.signout, icon: LogOut, run: () => setConfirmOut(true), kw: "logout log out гарах 로그아웃" }] }] : []),
  ];
  const needle = q.trim().toLowerCase();
  const filtered = useMemo(() => sections.map((s) => ({ ...s, rows: s.rows.filter((r) => !needle || r.label.toLowerCase().includes(needle) || r.key.includes(needle) || (r.kw ?? "").toLowerCase().includes(needle) || s.title.toLowerCase().includes(needle)) })).filter((s) => s.rows.length), [sections, needle]);

  const panelTitle = search.panel === "vault" ? t.vault : search.panel === "api" ? t.api : search.panel === "connectors" ? t.connectors : search.panel === "people" ? t.people : search.panel === "earnings" ? t.earnings : search.panel === "security" ? t.security : search.panel === "about" ? t.about : t.title;
  const back = () => { if (search.panel) void navigate({ search: {} }); else void navigate({ to: "/profile" }); };

  return (
    <div className="min-h-screen bg-background pb-28 text-foreground">
      <header className="sticky top-0 z-20 flex items-center gap-2 bg-background/95 px-2 py-2 backdrop-blur">
        <button type="button" onClick={back} aria-label={t.back} className="flex size-11 shrink-0 items-center justify-center rounded-full hover:bg-muted"><ArrowLeft className="size-5" /></button>
        <h1 className="min-w-0 truncate text-base font-semibold">{panelTitle}</h1>
      </header>
      <div className="mx-auto max-w-2xl px-4">
        {!search.panel && <>
          <label className="relative mt-1 block">
            <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
            <input value={q} onChange={(e) => setQ(e.target.value)} placeholder={t.search} aria-label={t.search} className="h-10 w-full rounded-xl bg-muted pl-9 pr-3 text-base outline-hidden placeholder:text-muted-foreground" />
          </label>
          {filtered.length === 0 && <p className="py-12 text-center text-sm text-muted-foreground">{t.none}</p>}
          {filtered.map((s) => <section key={s.title} className="mt-5">
            <h2 className="px-1 pb-1 text-xs font-semibold uppercase tracking-wide text-muted-foreground">{s.title}</h2>
                <div className="divide-y divide-border overflow-visible rounded-xl border border-border/60 bg-card">
              {s.rows.map((r) => {
                const inner = <><r.icon className="size-5 shrink-0 text-muted-foreground" /><span className="min-w-0 flex-1 truncate text-sm">{r.label}</span>{r.trailing ?? <ChevronRight className="size-4 shrink-0 text-muted-foreground" />}</>;
                const cls = (r.key === "signout" ? "text-destructive " : "") + "flex min-h-12 w-full items-center gap-3 px-3 py-2 text-left hover:bg-muted/60";
                if (r.to) return <Link key={r.key} to={r.to} className={cls}>{inner}</Link>;
                if (!r.run) return <div key={r.key} className={cls}>{inner}</div>;
                return <button key={r.key} type="button" onClick={r.run} className={cls}>{inner}</button>;
              })}
            </div>
          </section>)}
          <div className="mt-5"><ThemeSwitcher /></div>
        </>}
        {search.panel === "vault" && <Suspense fallback={null}><VaultPanel lang={lang} create={search.create === "persona"} /></Suspense>}
        {search.panel === "api" && <Suspense fallback={null}><ApiPanel t={t} lang={lang} /></Suspense>}
        {search.panel === "connectors" && <Suspense fallback={null}><div className="mt-2"><ConnectorsHub /></div></Suspense>}
        {search.panel === "people" && <div className="mt-2"><FriendsPanel /></div>}
        {search.panel === "security" && <SecurityPanel t={t} email={profile?.email ?? ""} />}
        {search.panel === "about" && <div className="mt-2 space-y-2 rounded-xl bg-card p-4 text-sm"><p>{t.aboutText}</p><p className="text-muted-foreground">{t.version} {APP_VERSION}</p></div>}
        {search.panel === "earnings" && <CryptoPaymentSettings lang={lang} />}
      </div>
      <AlertDialog open={confirmOut} onOpenChange={setConfirmOut}>
        <AlertDialogContent>
          <AlertDialogHeader><AlertDialogTitle>{t.signoutQ}</AlertDialogTitle><AlertDialogDescription>{t.signoutD}</AlertDialogDescription></AlertDialogHeader>
          <AlertDialogFooter><AlertDialogCancel>{t.cancel}</AlertDialogCancel><AlertDialogAction className="bg-destructive text-destructive-foreground hover:bg-destructive/90" onClick={() => { void signOut().then(() => navigate({ to: "/" })); }}>{t.signout}</AlertDialogAction></AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
      {userId && archiveOpen && <Suspense fallback={null}><StoryArchive open={archiveOpen} onOpenChange={setArchiveOpen} /></Suspense>}
      {userId && editing && <AccountProfileEditor userId={userId} open onClose={() => setEditing(false)} fallbackName={profile?.displayName ?? ""} fallbackHandle={handle} fallbackAvatar={profile?.avatarUrl ?? null} fallbackBio="" onSaved={() => { void queryClient.invalidateQueries({ queryKey: ["social-page"] }); }} />}
      {interestsOpen && <InterestOnboardingModal initial={interests} onClose={() => setInterestsOpen(false)} onSave={(tags) => {
        writeLocalInterests(tags); setInterestsOpen(false);
        if (isAuthenticated) void saveFeedInterests({ data: { tags } }).catch(() => undefined);
        toast.success(t.saveInterests);
      }} />}
    </div>
  );
}

function VaultPanel({ lang, create }: { lang: LangCode; create: boolean }) {
  const [persona, setPersona] = useState<VaultPersonaSelection>(null);
  return <div className="mt-2 space-y-6">
    <VaultHub lang={lang} selected={persona} onSelect={setPersona} startCreating={create} />
    <div className="space-y-6 border-t border-border pt-6">
      <CreatorProfileEditor personaId={persona?.id ?? null} lang={lang} />
      <SavedMinds lang={lang} forcedPersona={persona ?? undefined} />
    </div>
  </div>;
}

function ApiPanel({ t, lang }: { t: (typeof COPY)["en"]; lang: LangCode }) {
  const [info, setInfo] = useState(false);
  return <div className="mt-2 space-y-3">
    <div className="flex items-start gap-2">
      <p className="flex-1 text-xs text-muted-foreground">{t.apiHint}</p>
      <button type="button" onClick={() => setInfo((v) => !v)} aria-label={t.priceTitle} className="flex size-7 shrink-0 items-center justify-center rounded-full border border-border text-muted-foreground"><Info className="size-4" /></button>
    </div>
    {info && <div className="rounded-xl border border-border bg-card p-3 text-xs"><p className="mb-2 font-semibold">{t.priceTitle}</p><ul className="space-y-1.5">{t.priceRows.map(([name, what]) => <li key={name}><span className="font-medium">{name}</span><span className="text-muted-foreground"> — {what}</span></li>)}</ul></div>}
    <AiKeysCard />
    <Collapsible title={t.roles}><AiRolesCard /></Collapsible>
    <Collapsible title={t.usage}><TokenUsagePanel lang={lang} /></Collapsible>
    <Collapsible title={t.history}><TokenHistory lang={lang} /></Collapsible>
  </div>;
}

function Collapsible({ title, children }: { title: string; children: ReactNode }) {
  const [open, setOpen] = useState(false);
  return <div className="rounded-xl border border-border bg-card">
    <button type="button" onClick={() => setOpen((v) => !v)} aria-expanded={open} className="flex w-full items-center justify-between p-4 text-left text-sm font-medium">{title}{open ? <ChevronUp className="size-4" /> : <ChevronDown className="size-4" />}</button>
    {open && <div className="border-t border-border p-3">{children}</div>}
  </div>;
}

function SecurityPanel({ t, email }: { t: (typeof COPY)["en"]; email: string }) {
  const [pw, setPw] = useState("");
  const [busy, setBusy] = useState(false);
  const save = async () => {
    if (pw.length < 8) { toast.error(t.pwShort); return; }
    setBusy(true);
    const { error } = await supabase.auth.updateUser({ password: pw });
    setBusy(false);
    if (error) toast.error(t.pwFail); else { setPw(""); toast.success(t.pwDone); }
  };
  return <div className="mt-2 space-y-4 rounded-xl bg-card p-4">
    <div><p className="text-xs text-muted-foreground">{t.email}</p><p className="truncate text-sm">{email || "—"}</p></div>
    <label className="block space-y-1"><span className="text-xs text-muted-foreground">{t.newPw}</span>
      <input type="password" autoComplete="new-password" value={pw} onChange={(e) => setPw(e.target.value)} className="h-10 w-full rounded-lg bg-muted px-3 text-base outline-hidden" />
    </label>
    <button type="button" disabled={busy} onClick={() => void save()} className="h-10 w-full rounded-lg bg-primary text-sm font-semibold text-primary-foreground disabled:opacity-50">{t.pwSave}</button>
  </div>;
}
