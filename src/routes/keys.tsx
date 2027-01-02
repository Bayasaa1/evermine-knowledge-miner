import { createFileRoute, Link } from "@tanstack/react-router";
import {
  Activity,
  BarChart3,
  Clock3,
  KeyRound,
  Layers3,
  ShieldCheck,
  Workflow,
  RefreshCw,
} from "lucide-react";
import { useEffect, useState, useCallback, useRef } from "react";
import { useServerFn } from "@tanstack/react-start";
import { ApiConnectionsPanel } from "@/components/api-connections-panel";
import { AiRolesCard } from "@/components/ai-roles-card";
import { TokenHistory } from "@/components/token-history";
import { getUserAiKeyStatus } from "@/lib/user-ai-keys.functions";
import { getUsageMeters } from "@/lib/ai-usage.functions";
import { freeExecutionAllowed, API_PROVIDERS, providerFor } from "@/lib/api-provider-catalog";
import { useLang } from "@/lib/i18n";
import { useAuth } from "@/hooks/use-auth";
const copy = {
  en: {
    title: "API Manager",
    sub: "Connect your own models. Control agent routing, keys and spend in one workspace.",
    overview: "Overview",
    providers: "Providers & keys",
    teams: "Agent teams",
    usage: "Usage & history",
    connected: "Connected keys",
    ready: "Available",
    free: "Free-eligible",
    resting: "Cooling down / unavailable",
    calls: "Recorded calls today",
    tokens: "Recorded tokens today",
    cost: "Estimated cost today",
    policy: "Free-only mining",
    policyText:
      "Video capture, mining write-up and Core Brain cannot fall back to paid keys or paid model routes. Provider billing is determined by your own account; unknown pricing is not a free guarantee.",
    capabilities: "Capability routing",
    video: "Direct YouTube video",
    videoText:
      "Gemini only in the current capture pipeline. Other providers can work on extracted evidence through text roles; independent video/audio adapters need validation first.",
    text: "Text / reasoning",
    textText:
      "Assign NVIDIA, Groq, Mistral, Cerebras, OpenRouter and other eligible connections to write-up, brain, translation, chat or assistant.",
    voice: "Voice",
    voiceText: "ElevenLabs is a separate voice role; not a video mining fallback.",
    recent: "Recorded provider usage",
    sample:
      "Latest up to 5,000 usage events. Estimates are not provider bills; live quota is not known unless the provider reports it.",
    noUsage: "No recorded usage in the available sample.",
    provider: "Provider",
    today: "Calls today",
    total: "Tokens (sample)",
    estimated: "Est. cost (sample)",
    signin: "Sign in to see your account's actual connections and usage.",
    error: "Account data unavailable. No zero or quota value is assumed.",
    refresh: "Refresh",
    last: "Last observed call",
    none: "—",
    manage: "Manage connections",
  },
  mn: {
    title: "API удирдлага",
    sub: "Өөрийн AI model-уудаа холбож, түлхүүр, агент, зардлаа нэг дор удирд.",
    overview: "Ерөнхий төлөв",
    providers: "Provider ба түлхүүр",
    teams: "Агентын баг",
    usage: "Хэрэглээ ба түүх",
    connected: "Холбогдсон түлхүүр",
    ready: "Бэлэн",
    free: "Үнэгүй боломжтой",
    resting: "Хүлээж буй / идэвхгүй",
    calls: "Өнөөдрийн бүртгэсэн дуудлага",
    tokens: "Өнөөдрийн бүртгэсэн токен",
    cost: "Өнөөдрийн тооцоолсон зардал",
    policy: "Зөвхөн үнэгүй mining",
    policyText:
      "Видео, mining-ийн бичвэр болон Core Brain төлбөртэй түлхүүр/model руу шилжихгүй. Provider-ийн бодит төлбөр таны account-аас хамаарна; тодорхойгүй үнэ нь үнэгүй гэсэн үг биш.",
    capabilities: "Чадварт суурилсан агентын чиглүүлэлт",
    video: "Шууд YouTube видео",
    videoText:
      "Одоогийн видео pipeline Gemini ашигладаг. Бусад API олборлосон нотолгоо дээр текстээр ажиллаж болно; тусдаа видео/аудио adapter-ийг эхлээд баталгаажуулна.",
    text: "Текст / дүгнэлт",
    textText:
      "NVIDIA, Groq, Mistral, Cerebras, OpenRouter болон тохирох API-г бичвэр, Core Brain, орчуулга, чатад онооно.",
    voice: "Дуу хоолой",
    voiceText: "ElevenLabs нь тусдаа дууны агент; видео mining-ийн fallback биш.",
    recent: "Provider-ийн бүртгэсэн хэрэглээ",
    sample:
      "Сүүлийн 5,000 хүртэлх дуудлагын бүртгэл. Тооцоо нь нэхэмжлэх биш; бодит quota-г provider мэдээлээгүй бол мэдэгдэхгүй.",
    noUsage: "Энэ бүртгэлд дуудлага алга.",
    provider: "Provider",
    today: "Өнөөдрийн дуудлага",
    total: "Токен (бүртгэл)",
    estimated: "Зардал (тооцоо)",
    signin: "Account-ын бодит түлхүүр, хэрэглээг харахын тулд нэвтэрнэ үү.",
    error: "Account мэдээлэл уншигдсангүй. Тэг утга эсвэл quota таамаглаагүй.",
    refresh: "Шинэчлэх",
    last: "Сүүлийн дуудлага",
    none: "—",
    manage: "Холболт удирдах",
  },
  ko: {
    title: "API 관리",
    sub: "모델, 에이전트 라우팅, 키 및 지출을 한 곳에서 관리하세요.",
    overview: "개요",
    providers: "제공자 및 키",
    teams: "에이전트 팀",
    usage: "사용량 및 기록",
    connected: "연결된 키",
    ready: "사용 가능",
    free: "무료 가능",
    resting: "대기 중 / 비활성",
    calls: "오늘 기록된 호출",
    tokens: "오늘 기록된 토큰",
    cost: "오늘 추정 지출",
    policy: "무료 마이닝 전용",
    policyText:
      "영상, 마이닝 정리 및 코어 브레인은 유료 모델 또는 키로 전환하지 않습니다. 제공자 비용은 계정에 따라 다릅니다.",
    capabilities: "기능 기반 라우팅",
    video: "YouTube 직접 영상",
    videoText:
      "현재 직접 영상 파이프라인은 Gemini 전용입니다. 다른 제공자는 추출된 근거의 텍스트 작업에 사용됩니다.",
    text: "텍스트 / 추론",
    textText: "NVIDIA, Groq, Mistral, Cerebras 및 OpenRouter를 정리, 번역, 챗에 배정하세요.",
    voice: "음성",
    voiceText: "ElevenLabs는 별도 음성 역할입니다.",
    recent: "기록된 제공자 사용량",
    sample:
      "최근 최대 5,000건의 기록. 추정치는 청구서가 아니며 실제 한도는 제공자가 보고해야 알 수 있습니다.",
    noUsage: "사용 기록이 없습니다.",
    provider: "제공자",
    today: "오늘 호출",
    total: "토큰 (표본)",
    estimated: "추정 지출",
    signin: "계정 정보를 보려면 로그인하세요.",
    error: "계정 정보를 확인할 수 없습니다.",
    refresh: "새로고침",
    last: "최근 호출",
    none: "—",
    manage: "연결 관리",
  },
} as const;
export const Route = createFileRoute("/keys")({
  head: () => ({
    meta: [
      { title: "API Manager — Evermind" },
      {
        name: "description",
        content: "Provider catalog, agent routing, key security and observed AI usage.",
      },
    ],
  }),
  component: KeysPage,
});
const n = (v: number | undefined) => (v == null ? "—" : new Intl.NumberFormat().format(v));
const usd = (v: number | undefined) =>
  v == null ? "—" : v > 0 && v < 0.01 ? "<$0.01" : `$${v.toFixed(2)}`;
function KeysPage() {
  const { lang } = useLang(),
    t = copy[lang as keyof typeof copy] ?? copy.en;
  const { isAuthenticated, userId } = useAuth(),
    owner = useRef(userId);
  owner.current = userId;
  const loadKeys = useServerFn(getUserAiKeyStatus),
    loadUsage = useServerFn(getUsageMeters);
  const [tab, setTab] = useState<"overview" | "providers" | "teams" | "usage">("overview");
  const [keys, setKeys] = useState<Awaited<ReturnType<typeof getUserAiKeyStatus>>>();
  const [usage, setUsage] = useState<Awaited<ReturnType<typeof getUsageMeters>>>();
  const [busy, setBusy] = useState(false),
    [error, setError] = useState(false);
  const refresh = useCallback(async () => {
    const account = owner.current;
    if (!isAuthenticated || !account) {
      setKeys(undefined);
      setUsage(undefined);
      return;
    }
    setBusy(true);
    setError(false);
    const results = await Promise.allSettled([loadKeys(), loadUsage({})]);
    if (owner.current !== account) return;
    if (results[0].status === "fulfilled") setKeys(results[0].value);
    else {
      setKeys(undefined);
      setError(true);
    }
    if (results[1].status === "fulfilled") setUsage(results[1].value);
    else {
      setUsage(undefined);
      setError(true);
    }
    setBusy(false);
  }, [isAuthenticated, loadKeys, loadUsage]);
  useEffect(() => {
    setKeys(undefined);
    setUsage(undefined);
    setError(false);
    void refresh();
  }, [userId, refresh]);
  useEffect(() => {
    const changed = () => void refresh();
    window.addEventListener("evermind:ai-keys-changed", changed);
    return () => window.removeEventListener("evermind:ai-keys-changed", changed);
  }, [refresh]);
  const ready = keys?.filter(
    (k) =>
      k.enabled &&
      k.status !== "invalid" &&
      k.status !== "exhausted" &&
      (!k.cooldownUntil || Date.parse(k.cooldownUntil) <= Date.now()) &&
      !providerFor(k.provider)?.retired,
  );
  const free = ready?.filter((k) => freeExecutionAllowed(k.provider, k.costKind, k.model));
  const metrics = [
    { label: t.connected, value: n(keys?.length), icon: KeyRound },
    { label: t.ready, value: n(ready?.length), icon: Activity },
    { label: t.free, value: n(free?.length), icon: ShieldCheck },
    {
      label: t.resting,
      value: n(keys && ready ? keys.length - ready.length : undefined),
      icon: Clock3,
    },
  ];
  const totals = [
    { label: t.calls, value: n(usage?.todayCalls), icon: Activity },
    { label: t.tokens, value: n(usage?.todayTokens), icon: BarChart3 },
    { label: t.cost, value: usd(usage?.todayCost), icon: KeyRound },
  ];
  const menu = [
    { id: "overview", label: t.overview, icon: Layers3 },
    { id: "providers", label: t.providers, icon: KeyRound },
    { id: "teams", label: t.teams, icon: Workflow },
    { id: "usage", label: t.usage, icon: BarChart3 },
  ] as const;
  return (
    <main className="min-h-screen pb-24 text-foreground">
      <div className="workspace-page mx-auto max-w-[100rem] px-4 sm:px-6 py-6 lg:py-9 space-y-6">
        <header className="flex flex-wrap gap-3 items-center justify-between">
          <div className="flex gap-3 items-center">
            <div className="size-12 rounded-2xl flex items-center justify-center bg-primary/10 text-primary">
              <KeyRound className="size-6" />
            </div>
            <div>
              <p className="text-[11px] uppercase tracking-wider text-primary font-bold">
                Evermind · API Workspace V3
              </p>
              <h1 className="text-2xl sm:text-3xl font-bold tracking-tight">{t.title}</h1>
              <p className="text-sm text-muted-foreground mt-1">{t.sub}</p>
            </div>
          </div>
          <button
            className="rounded-xl border border-border flex items-center gap-2 px-4 py-2.5 text-sm"
            onClick={() => void refresh()}
            disabled={!isAuthenticated || busy}
          >
            <RefreshCw className={`size-4 ${busy ? "animate-spin" : ""}`} />
            {t.refresh}
          </button>
        </header>
        <nav
          aria-label={t.title}
          className="flex flex-wrap gap-1.5 rounded-2xl border border-border bg-card p-1.5"
        >
          {menu.map(({ id, label, icon: Icon }) => (
            <button
              key={id}
              aria-current={tab === id ? "page" : undefined}
              onClick={() => setTab(id)}
              className={`flex-1 min-w-[8rem] rounded-xl px-3 py-3 text-sm font-semibold flex justify-center gap-2 items-center ${tab === id ? "bg-primary text-primary-foreground" : "text-muted-foreground hover:bg-muted"}`}
            >
              <Icon className="size-4 shrink-0" />
              {label}
            </button>
          ))}
        </nav>
        {!isAuthenticated && (
          <div className="flex items-center flex-wrap gap-2 justify-between p-4 border border-border rounded-xl text-sm">
            <span>{t.signin}</span>
            <Link to="/auth" search={{ next: "/keys" }} className="text-primary font-semibold">
              Sign in →
            </Link>
          </div>
        )}
        {error && (
          <div
            role="alert"
            className="rounded-xl border border-amber-500/30 p-3 text-sm text-muted-foreground"
          >
            {t.error}
          </div>
        )}
        {tab === "overview" && (
          <>
            <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
              {metrics.map(({ label, value, icon: Icon }) => (
                <div key={label} className="rounded-2xl border border-border bg-card p-4 sm:p-5">
                  <div className="flex items-center justify-between gap-1 text-xs text-muted-foreground">
                    <span>{label}</span>
                    <Icon className="size-4 text-primary shrink-0" />
                  </div>
                  <div className="mt-3 text-2xl font-bold tabular-nums">{value}</div>
                </div>
              ))}
            </div>
            <div className="grid lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)] gap-4">
              <section className="border border-border rounded-2xl bg-card p-5 space-y-4">
                <h2 className="text-lg font-semibold">{t.providers}</h2>
                <p className="text-3xl font-bold tabular-nums">{API_PROVIDERS.length}</p>
                <div className="flex flex-wrap gap-2">
                  {API_PROVIDERS.slice(0, 8).map((p) => (
                    <span key={p.id} className="rounded-lg bg-muted px-2.5 py-1.5 text-xs">
                      {p.name}
                    </span>
                  ))}
                </div>
                <button
                  onClick={() => setTab("providers")}
                  className="rounded-xl bg-primary text-primary-foreground px-4 py-2.5 text-sm font-semibold"
                >
                  {t.manage} →
                </button>
              </section>
              <section className="rounded-2xl border border-emerald-500/30 bg-emerald-500/5 p-5 space-y-2">
                <h2 className="flex items-center gap-2 font-semibold">
                  <ShieldCheck className="size-5 text-emerald-500" />
                  {t.policy}
                </h2>
                <p className="text-sm text-muted-foreground leading-relaxed">{t.policyText}</p>
                <button
                  onClick={() => setTab("teams")}
                  className="text-primary text-sm font-semibold mt-2"
                >
                  {t.teams} →
                </button>
              </section>
            </div>
            <section className="space-y-3">
              <h2 className="text-lg font-semibold">{t.capabilities}</h2>
              <div className="grid gap-3 md:grid-cols-3">
                {[
                  [t.video, t.videoText],
                  [t.text, t.textText],
                  [t.voice, t.voiceText],
                ].map(([title, desc]) => (
                  <article key={title} className="rounded-2xl border border-border p-4 bg-card">
                    <h3 className="text-sm font-semibold">{title}</h3>
                    <p className="text-sm text-muted-foreground mt-2 leading-relaxed">{desc}</p>
                  </article>
                ))}
              </div>
            </section>
          </>
        )}
        {tab === "providers" && <ApiConnectionsPanel />}
        {tab === "teams" && (
          <div className="space-y-4">
            <div className="rounded-xl border border-emerald-500/30 bg-emerald-500/5 p-4 text-sm">
              {t.policyText}
            </div>
            <AiRolesCard />
          </div>
        )}
        {(tab === "overview" || tab === "usage") && (
          <section className="space-y-4">
            <div className="grid gap-3 sm:grid-cols-3">
              {totals.map(({ label, value, icon: Icon }) => (
                <div key={label} className="rounded-2xl border border-border bg-card p-4">
                  <div className="flex justify-between text-xs text-muted-foreground gap-2">
                    {label}
                    <Icon className="size-4 shrink-0 text-primary" />
                  </div>
                  <p className="text-2xl font-bold tabular-nums mt-2">{value}</p>
                </div>
              ))}
            </div>
            <div className="rounded-2xl border border-border bg-card p-4 sm:p-5">
              <div className="flex justify-between flex-wrap gap-2 items-center">
                <h2 className="text-lg font-semibold">{t.recent}</h2>
                <span className="text-xs text-muted-foreground">
                  {t.last}: {usage?.lastCallAt ? new Date(usage.lastCallAt).toLocaleString() : "—"}
                </span>
              </div>
              <div className="mt-3 divide-y divide-border">
                {usage?.providers.map((p) => (
                  <div
                    key={p.provider}
                    className="grid grid-cols-2 sm:grid-cols-4 items-center gap-2 py-3 text-sm"
                  >
                    <span className="font-semibold">
                      {providerFor(p.provider)?.name ?? p.provider}
                    </span>
                    <span className="text-muted-foreground text-xs">
                      {t.today}: <strong className="text-foreground">{n(p.callsToday)}</strong>
                    </span>
                    <span className="text-muted-foreground text-xs">
                      {t.total}: <strong className="text-foreground">{n(p.totalTokens)}</strong>
                    </span>
                    <span className="text-muted-foreground text-xs">
                      {t.estimated}: <strong className="text-foreground">{usd(p.cost)}</strong>
                    </span>
                  </div>
                )) ?? null}
                {usage && !usage.providers.length && (
                  <p className="text-sm text-muted-foreground py-4">{t.noUsage}</p>
                )}
              </div>
              <p className="mt-3 text-xs text-muted-foreground">{t.sample}</p>
            </div>
            {tab === "usage" && <TokenHistory lang={lang} />}
          </section>
        )}
      </div>
    </main>
  );
}
