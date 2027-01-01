import { LanguageSelector } from "@/components/language-selector";
import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { lazy, Suspense, useEffect, useState, type ComponentType, type ReactNode } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle } from "@/components/ui/alert-dialog";
import { supabase } from "@/integrations/supabase/client";
import { ShieldCheck, ArrowLeft, Archive, Languages, ChevronRight, Info, KeyRound, LogOut, PenSquare, Pickaxe, Plug, Search, Target, UserCog, Users, Wallet } from "lucide-react";
import { useAuth } from "@/hooks/use-auth";
import { pickCopy, useLang } from "@/lib/i18n";
import { ThemeSwitcher } from "@/components/theme-switcher";
import { FriendsPanel } from "@/components/friends-panel";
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
    account: "Account details & security", language: "Language", mining: "Live mining progress", archive: "Story archive", interests: "Feed interests", posts: "Posts & stories",
    api: "API keys", connectors: "Connectors & Agents", people: "People", earnings: "Subscriptions & Payout Wallets", signout: "Sign out", saveInterests: "Feed interests saved",
    priceRows: [["Gemini (free)", "Light daily use, no card"], ["Gemini (paid)", "60–70 hours of video mining"], ["DeepSeek", "Chat + translation for months"], ["OpenAI", "Most reliable, slightly pricier"], ["Claude", "Best writing, runs out fastest"], ["ElevenLabs", "About 60–70 minutes of cloned voice"]] },
  mn: { security: "Бүртгэл ба аюулгүй байдал", about: "Evermind-ийн тухай", sInfo: "Мэдээлэл ба тусламж", sLogin: "Нэвтрэлт", email: "Имэйл", newPw: "Шинэ нууц үг", pwSave: "Нууц үг солих", pwShort: "Дор хаяж 8 тэмдэгт.", pwDone: "Нууц үг солигдлоо", pwFail: "Нууц үг солигдсонгүй. Дахин нэвтрээд оролдоно уу.", version: "Хувилбар", aboutText: "Evermind бичлэгүүдийг ярилцах боломжтой Mind болгоно. Бүх AI таны өөрийн түлхүүрээр ажиллана.", signoutQ: "Evermind-аас гарах уу?", signoutD: "Хүссэн үедээ буцаж нэвтэрч болно. Mind, түлхүүрүүд тань хадгалагдана.", cancel: "Болих", title: "Тохиргоо ба үйл ажиллагаа", back: "Буцах", search: "Тохиргоо хайх", none: "Тохирох тохиргоо алга.",
    sAccount: "Таны бүртгэл", sEvermind: "Таны Evermind", sAi: "AI ба хэрэгслүүд", sMore: "Захиалга ба төлбөр",
    account: "Бүртгэлийн мэдээлэл ба аюулгүй байдал", language: "Хэл", mining: "Шууд майнингийн явц", archive: "Стори архив", interests: "Фийдийн сонирхол", posts: "Пост & стори",
    api: "API түлхүүрүүд", connectors: "Холбогч ба Агент", people: "Хүмүүс", earnings: "Захиалгууд ба төлбөр авах хэтэвчүүд", signout: "Гарах", saveInterests: "Сонирхол хадгалагдлаа",
    priceRows: [["Gemini (үнэгүй)", "Өдөр тутмын хөнгөн хэрэглээ, карт хэрэггүй"], ["Gemini (төлбөртэй)", "60–70 цагийн видео олборлолт"], ["DeepSeek", "Чат + орчуулга хэдэн сар"], ["OpenAI", "Хамгийн найдвартай, бага зэрэг үнэтэй"], ["Claude", "Хамгийн сайн бичвэр, хурдан дуусна"], ["ElevenLabs", "Ойролцоогоор 60–70 минут дуу"]] },
  ko: { security: "계정 및 보안", about: "Evermind 정보", sInfo: "정보 및 지원", sLogin: "로그인", email: "이메일", newPw: "새 비밀번호", pwSave: "비밀번호 변경", pwShort: "8자 이상 입력하세요.", pwDone: "비밀번호가 변경되었습니다", pwFail: "비밀번호를 변경하지 못했습니다. 다시 로그인 후 시도하세요.", version: "버전", aboutText: "Evermind는 영상을 대화할 수 있는 마인드로 바꿉니다. 모든 AI는 내 키로 실행됩니다.", signoutQ: "Evermind에서 로그아웃할까요?", signoutD: "언제든 다시 로그인할 수 있습니다. 마인드와 키는 저장됩니다.", cancel: "취소", title: "설정 및 활동", back: "뒤로", search: "설정 검색", none: "일치하는 설정이 없습니다.",
    sAccount: "내 계정", sEvermind: "내 Evermind", sAi: "AI 및 도구", sMore: "구독 및 결제",
    account: "계정 정보 및 보안", language: "언어", mining: "실시간 마이닝 진행", archive: "스토리 보관함", interests: "피드 관심사", posts: "게시물 & 스토리",
    api: "API 키", connectors: "커넥터 및 에이전트", people: "사람들", earnings: "구독 및 정산 지갑", signout: "로그아웃", saveInterests: "관심사가 저장되었습니다",
    priceRows: [["Gemini (무료)", "가벼운 일상 사용, 카드 불필요"], ["Gemini (유료)", "60–70시간 영상 마이닝"], ["DeepSeek", "채팅 + 번역 몇 달"], ["OpenAI", "가장 안정적, 약간 비쌈"], ["Claude", "최고의 글, 가장 빨리 소진"], ["ElevenLabs", "약 60–70분 음성"]] },
} as const;

export const Route = createFileRoute("/settings")({
  validateSearch: (search: Record<string, unknown>): { panel?: Panel; create?: "persona" } => ({
    ...(PANELS.includes(search["panel"] as Panel) ? { panel: search["panel"] as Panel } : {}),
    ...(search["create"] === "persona" ? { create: "persona" as const } : {}),
  }),
  head: () => ({ meta: [
    { title: "Settings & activity — Evermind" },
    { name: "description", content: "Manage your Evermind account, language, AI keys and activity." },
    { property: "og:title", content: "Settings & activity — Evermind" },
    { property: "og:description", content: "Account, language and API keys in one place." },
    { property: "og:type", content: "website" },
    { name: "twitter:card", content: "summary" },
  ] }),
  component: SettingsPage,
});

type Row = { key: string; label: string; icon: ComponentType<{ className?: string }>; run?: () => void; to?: "/keys" | "/mining" | "/community"; custom?: ReactNode; kw?: string };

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

  useEffect(() => {
    if (search.panel === "vault") {
      void navigate({ to: "/vaults", search: search.create ? { create: search.create } : {}, replace: true });
    } else if (search.panel === "api") {
      void navigate({ to: "/keys", replace: true });
    }
  }, [navigate, search.panel, search.create]);

  if (search.panel === "vault" || search.panel === "api") return null;

  const openInterests = () => {
    setInterests(readLocalInterests()?.tags ?? []);
    setInterestsOpen(true);
    if (isAuthenticated) loadFeedInterests().then((r) => { if (r?.tags.length) setInterests(r.tags); }).catch(() => undefined);
  };
  const openAccount = () => { setEditing(true); void getMyUsername().then((h) => setHandle(h ?? "")).catch(() => undefined); };

  const sections: { title: string; rows: Row[] }[] = [
    { title: t.sAccount, rows: [
      { key: "language", label: t.language, icon: Languages, kw: "language хэл 언어", custom: <LanguageSelector label={t.language} /> },
      { key: "account", label: t.account, icon: UserCog, run: openAccount, kw: "profile name bio photo профайл нэр 프로필" },
      ...(isAuthenticated ? [{ key: "security", label: t.security, icon: ShieldCheck, run: () => open("security"), kw: "password email нууц үг имэйл 비밀번호 이메일" }] : []),
    ] },
    { title: t.sEvermind, rows: [
      { key: "mining", label: t.mining, icon: Pickaxe, to: "/mining" },
      { key: "archive", label: t.archive, icon: Archive, run: () => setArchiveOpen(true) },
      { key: "interests", label: t.interests, icon: Target, run: openInterests },
      { key: "posts", label: t.posts, icon: PenSquare, to: "/community" },
    ] },
    { title: t.sAi, rows: [
      { key: "api", kw: "NVIDIA NIM nvapi", label: t.api, icon: KeyRound, to: "/keys" },
      { key: "connectors", label: t.connectors, icon: Plug, run: () => open("connectors"), kw: "mcp webhook agent connector холбогч агент 커넥터 에이전트" },
      { key: "people", label: t.people, icon: Users, run: () => open("people") },
    ] },
    { title: t.sMore, rows: [
      { key: "earnings", label: t.earnings, icon: Wallet, run: () => open("earnings") },
    ] },
    { title: t.sInfo, rows: [
      { key: "about", label: t.about, icon: Info, run: () => open("about"), kw: "version help support тусламж 도움말" },
    ] },
    ...(isAuthenticated ? [{ title: t.sLogin, rows: [{ key: "signout", label: t.signout, icon: LogOut, run: () => setConfirmOut(true), kw: "logout log out гарах 로그아웃" }] }] : []),
  ];
  const needle = q.trim().toLowerCase();
  const filtered = sections.map((s) => ({ ...s, rows: s.rows.filter((r) => !needle || r.label.toLowerCase().includes(needle) || r.key.includes(needle) || (r.kw ?? "").toLowerCase().includes(needle) || s.title.toLowerCase().includes(needle)) })).filter((s) => s.rows.length);

  const panelTitle = search.panel === "connectors" ? t.connectors : search.panel === "people" ? t.people : search.panel === "earnings" ? t.earnings : search.panel === "security" ? t.security : search.panel === "about" ? t.about : t.title;
  const back = () => { if (search.panel) void navigate({ search: {} }); else void navigate({ to: "/profile" }); };

  return (
    <div className="min-h-screen bg-background pb-28 text-foreground">
      <header className="workspace-bar mb-4 workspace-page sticky top-0 z-20 flex items-center lg:gap-4 lg:py-6 gap-2 bg-background/95 px-2 py-2 backdrop-blur">
        <button type="button" onClick={back} aria-label={t.back} className="flex size-11 shrink-0 items-center justify-center rounded-full hover:bg-muted"><ArrowLeft className="size-5" /></button>
        <h1 className="min-w-0 workspace-heading truncate text-base font-semibold">{panelTitle}</h1>
      </header>
      <div className={`mx-auto max-w-2xl px-4 ${!search.panel ? "workspace-page settings-groups" : search.panel === "connectors" ? "workspace-page" : "lg:max-w-4xl"}`}>
        {!search.panel && <>
          <label className="relative mt-1 block">
            <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
            <input value={q} onChange={(e) => setQ(e.target.value)} placeholder={t.search} aria-label={t.search} className="h-10 w-full rounded-xl bg-muted lg:h-12 lg:focus-visible:ring-2 lg:focus-visible:ring-ring pl-9 pr-3 text-base outline-hidden placeholder:text-muted-foreground" />
          </label>
          {filtered.length === 0 && <p className="py-12 text-center text-sm text-muted-foreground">{t.none}</p>}
          {filtered.map((s) => <section key={s.title} className="mt-5">
            <h2 className="px-1 pb-1 text-xs font-semibold uppercase tracking-wide text-muted-foreground">{s.title}</h2>
                <div className="divide-y divide-border overflow-visible rounded-xl border border-border/60 bg-card">
              {s.rows.map((r) => {
                if (r.custom) return <div key={r.key}>{r.custom}</div>;
                const inner = <><r.icon className="size-5 shrink-0 text-muted-foreground" /><span className="min-w-0 flex-1 truncate text-sm lg:whitespace-normal lg:text-[0.9375rem]">{r.label}</span><ChevronRight className="size-4 shrink-0 text-muted-foreground" /></>;
                const cls = (r.key === "signout" ? "text-destructive " : "") + "flex min-h-12 w-full items-center gap-3 px-3 py-2 text-left hover:bg-muted/60";
                if (r.to) return <Link key={r.key} to={r.to} className={cls}>{inner}</Link>;
                if (!r.run) return <div key={r.key} className={cls}>{inner}</div>;
                return <button key={r.key} type="button" onClick={r.run} className={cls}>{inner}</button>;
              })}
            </div>
          </section>)}
          <div className="mt-5"><ThemeSwitcher /></div>
        </>}
        {search.panel === "connectors" && <Suspense fallback={<div role="status" aria-label={t.connectors} className="mx-auto max-w-[880px] space-y-4 motion-safe:animate-pulse"><div className="h-11 w-52 rounded-full bg-muted"/><div className="h-11 rounded-xl bg-muted"/><div className="h-40 rounded-3xl bg-muted"/></div>}><div className="mt-2"><ConnectorsHub /></div></Suspense>}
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
