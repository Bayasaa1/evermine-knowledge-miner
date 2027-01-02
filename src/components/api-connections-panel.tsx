import { useCallback, useEffect, useRef, useState } from "react";
import { Link } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import {
  ArrowDown,
  ArrowUp,
  CheckCircle2,
  ExternalLink,
  KeyRound,
  Loader2,
  Pencil,
  Plus,
  RefreshCw,
  Search,
  ShieldCheck,
  Trash2,
  X,
} from "lucide-react";
import { useAuth } from "@/hooks/use-auth";
import { useLang } from "@/lib/i18n";
import {
  API_PROVIDERS,
  defaultCostKind,
  providerFor,
  validCostSelection,
  freeExecutionAllowed,
  type ApiProvider,
  type ApiProviderId,
  type CostKind,
  type ProviderDiscovery,
} from "@/lib/api-provider-catalog";
import {
  deleteUserAiKey,
  getUserAiKeyStatus,
  inspectSavedAiConnection,
  inspectUserAiConnection,
  saveUserAiKey,
  updateUserAiKey,
} from "@/lib/user-ai-keys.functions";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogTitle, DialogDescription } from "@/components/ui/dialog";

type Row = Awaited<ReturnType<typeof getUserAiKeyStatus>>[number];
const COPY = {
  en: {
    connections: "Connections",
    catalog: "Provider catalog",
    connected: "connected",
    ready: "available",
    resting: "resting",
    disabled: "disabled",
    rejected: "rejected",
    add: "Connect",
    search: "Search providers or capabilities",
    all: "All",
    free: "Free-capable",
    paid: "Paid / usage-based",
    retired: "Retired",
    details: "Connection details",
    secret: "API key",
    label: "Connection name",
    inspect: "Check & discover models",
    inspectSaved: "Refresh model catalog",
    model: "Model",
    filterModels: "Search models",
    billing: "Billing policy",
    tier: "Free account tier",
    freeModel: "Explicit free model",
    pay: "Paid account / model",
    cap: "Monthly cap (USD, app estimate)",
    save: "Save connection",
    saved: "Connection saved",
    paused: "Save disabled",
    cancel: "Cancel",
    edit: "Edit",
    remove: "Delete",
    removeAsk: "Delete only this connection? Other keys and saved Minds are preserved.",
    empty: "No connected keys yet. Browse the catalog and connect any supported provider.",
    signin: "Sign in to securely save connections and configure agents.",
    custom: "Custom public HTTPS endpoint",
    legacy:
      "Legacy connections remain saved. The manager does not remove or rewrite them automatically.",
    retiredNote: "Provider retired — existing history is retained; not routed.",
    direct: "Direct YouTube mining",
    providerCaps: "Provider capabilities (model-dependent)",
    none: "No models matched",
    loading: "Loading connections…",
    error: "Could not load connections",
    unverified:
      "No inference calls are made. A provider catalog is not a billing or inference entitlement guarantee.",
    source: "Provider console",
    manager: "Full API Manager",
    rotate: "Use unique connection IDs. Keys are masked after saving.",
    unknown: "Unknown pricing",
    est: "Estimated",
    noModel: "Automatic / provider default",
    noResults: "No providers match the filter.",
    moveUp: "Move up",
    moveDown: "Move down",
    show: "Show",
    hide: "Hide",
    failed: "Check failed",
    noQuota: "Live quota: see provider console",
    checkFirst: "Check the key and select a model before saving.",
    freeGuard: "Background mining uses only eligible free keys/models. Paid fallback is blocked.",
    modelPrice: "per 1M tokens (input / output)",
  },
  mn: {
    connections: "Холболтууд",
    catalog: "API provider каталог",
    connected: "холбогдсон",
    ready: "бэлэн",
    resting: "хүлээж буй",
    disabled: "унтраалттай",
    rejected: "татгалзсан",
    add: "Холбох",
    search: "Provider эсвэл чадвараар хайх",
    all: "Бүгд",
    free: "Үнэгүй боломжтой",
    paid: "Төлбөр / хэрэглээгээр",
    retired: "Хаагдсан",
    details: "Холболтын тохиргоо",
    secret: "API түлхүүр",
    label: "Холболтын нэр",
    inspect: "Шалгаж model илрүүлэх",
    inspectSaved: "Model каталог шинэчлэх",
    model: "Model",
    filterModels: "Model хайх",
    billing: "Төлбөрийн бодлого",
    tier: "Үнэгүй эрхтэй account",
    freeModel: "Зөвхөн үнэгүй model",
    pay: "Төлбөртэй account / model",
    cap: "Сарын хязгаар (USD, тооцоолол)",
    save: "Холболт хадгалах",
    saved: "Холболт хадгалагдлаа",
    paused: "Унтраалттай хадгалах",
    cancel: "Болих",
    edit: "Засах",
    remove: "Устгах",
    removeAsk: "Зөвхөн энэ холболтыг устгах уу? Бусад түлхүүр болон Minds хадгалагдана.",
    empty: "Холболт алга. Каталогоос хүссэн provider-оо холбоно уу.",
    signin: "Түлхүүрээ найдвартай хадгалж, агентуудаа тохируулахын тулд нэвтэрнэ үү.",
    custom: "Өөрийн нийтийн HTTPS endpoint",
    legacy: "Өмнөх холболтууд хэвээр. Автоматаар устгах, дахин бичихгүй.",
    retiredNote: "Үйлчилгээ хаагдсан. Өмнөх түүх хадгалагдана; автоматаар ашиглахгүй.",
    direct: "Шууд YouTube mining",
    providerCaps: "Provider-ийн чадвар (model-оос хамаарна)",
    none: "Тохирох model алга",
    loading: "Холболт уншиж байна…",
    error: "Холболт уншиж чадсангүй",
    unverified:
      "AI inference хийхгүй. Каталог нээгдэх нь төлбөргүй эсвэл ажиллах эрхтэйг батлахгүй.",
    source: "Provider-ийн сайт",
    manager: "Бүрэн API Manager",
    rotate: "Хадгалсан түлхүүр нууцлагдсан, тус бүр ID-тай.",
    unknown: "Үнэ тодорхойгүй",
    est: "Тооцоо",
    noModel: "Автомат / provider default",
    noResults: "Тохирох provider алга.",
    moveUp: "Дээш",
    moveDown: "Доош",
    show: "Харуулах",
    hide: "Нуух",
    failed: "Шалгалт амжилтгүй",
    noQuota: "Бодит quota: provider сайт",
    checkFirst: "Эхлээд түлхүүр шалгаж model сонгоно уу.",
    freeGuard:
      "Mining зөвхөн зөвшөөрөгдсөн үнэгүй түлхүүр/model ашиглана. Paid fallback хориглосон.",
    modelPrice: "1 сая токен (оролт / гаралт)",
  },
  ko: {
    connections: "연결",
    catalog: "제공자 카탈로그",
    connected: "연결됨",
    ready: "사용 가능",
    resting: "대기 중",
    disabled: "비활성화",
    rejected: "거부됨",
    add: "연결",
    search: "제공자 또는 기능 검색",
    all: "전체",
    free: "무료 가능",
    paid: "유료 / 사용량",
    retired: "종료됨",
    details: "연결 설정",
    secret: "API 키",
    label: "연결 이름",
    inspect: "확인 및 모델 찾기",
    inspectSaved: "모델 카탈로그 새로고침",
    model: "모델",
    filterModels: "모델 검색",
    billing: "결제 정책",
    tier: "무료 계정 제한",
    freeModel: "명시적 무료 모델",
    pay: "유료 계정 / 모델",
    cap: "월 한도 (USD, 추정)",
    save: "연결 저장",
    saved: "연결 저장됨",
    paused: "비활성 상태로 저장",
    cancel: "취소",
    edit: "편집",
    remove: "삭제",
    removeAsk: "이 연결만 삭제하시겠습니까? 다른 키와 Mind는 유지됩니다.",
    empty: "연결된 키가 없습니다. 카탈로그에서 연결하세요.",
    signin: "키를 안전하게 저장하고 에이전트를 설정하려면 로그인하세요.",
    custom: "사용자 공개 HTTPS 엔드포인트",
    legacy: "기존 연결을 자동으로 삭제하거나 덮어쓰지 않습니다.",
    retiredNote: "서비스 종료. 기록은 유지됩니다.",
    direct: "YouTube 직접 마이닝",
    providerCaps: "제공자 기능 (모델에 따라 다름)",
    none: "일치하는 모델 없음",
    loading: "연결 로딩 중…",
    error: "연결을 불러오지 못했습니다",
    unverified: "추론 호출 없음. 카탈로그가 결제 또는 추론 권한을 보장하지 않습니다.",
    source: "제공자 콘솔",
    manager: "API 관리",
    rotate: "저장된 키는 마스킹됩니다.",
    unknown: "가격 알 수 없음",
    est: "추정",
    noModel: "자동 / 기본 모델",
    noResults: "일치하는 제공자 없음",
    moveUp: "위로",
    moveDown: "아래로",
    show: "보기",
    hide: "숨기기",
    failed: "확인 실패",
    noQuota: "실제 한도: 제공자 콘솔",
    checkFirst: "키를 확인하고 모델을 선택하세요.",
    freeGuard: "마이닝은 무료 키/모델만 사용합니다. 유료 전환 차단.",
    modelPrice: "백만 토큰당 (입력 / 출력)",
  },
} as const;
const money = (n: number) => `$${Number.isFinite(n) ? n.toFixed(2) : "—"}`;
const fields =
  "w-full min-w-0 rounded-xl border border-border bg-background px-3 py-2.5 text-sm outline-none focus:border-primary";
const state = (r: Row) =>
  !r.enabled
    ? "disabled"
    : r.status === "invalid"
      ? "rejected"
      : r.status === "exhausted" || (!!r.cooldownUntil && Date.parse(r.cooldownUntil) > Date.now())
        ? "resting"
        : "ready";
function Logo({ provider }: { provider: ApiProvider | undefined }) {
  return (
    <div
      className="flex size-10 shrink-0 items-center justify-center rounded-xl border font-bold text-xs"
      style={{
        color: provider?.color,
        borderColor: (provider?.color ?? "#64748b") + "66",
        background: (provider?.color ?? "#64748b") + "16",
      }}
    >
      {provider?.initials ?? "AI"}
    </div>
  );
}
export function ApiConnectionsPanel({ compact = false }: { compact?: boolean }) {
  const { lang } = useLang();
  const t = COPY[lang as keyof typeof COPY] ?? COPY.en;
  const { isAuthenticated, userId } = useAuth();
  const owner = useRef(userId);
  owner.current = userId;
  const load = useServerFn(getUserAiKeyStatus),
    discover = useServerFn(inspectUserAiConnection),
    discoverSaved = useServerFn(inspectSavedAiConnection),
    save = useServerFn(saveUserAiKey),
    update = useServerFn(updateUserAiKey),
    remove = useServerFn(deleteUserAiKey);
  const [rows, setRows] = useState<Row[]>([]),
    [loading, setLoading] = useState(false),
    [loadError, setLoadError] = useState("");
  const [tab, setTab] = useState<"connections" | "catalog">("catalog"),
    [search, setSearch] = useState(""),
    [filter, setFilter] = useState("all");
  const [selected, setSelected] = useState<ApiProvider | undefined>(),
    [editing, setEditing] = useState<Row | undefined>(),
    [key, setKey] = useState(""),
    [show, setShow] = useState(false),
    [label, setLabel] = useState(""),
    [endpoint, setEndpoint] = useState(""),
    [model, setModel] = useState(""),
    [modelSearch, setModelSearch] = useState(""),
    [kind, setKind] = useState<CostKind>("free-tier"),
    [cap, setCap] = useState("0"),
    [result, setResult] = useState<ProviderDiscovery>(),
    [busy, setBusy] = useState(false),
    [message, setMessage] = useState(""),
    [problem, setProblem] = useState(false);
  const refresh = useCallback(async () => {
    const account = owner.current;
    if (!isAuthenticated || !account) {
      setRows([]);
      setLoading(false);
      return;
    }
    setLoading(true);
    setLoadError("");
    try {
      const values = await load();
      if (owner.current === account) setRows(values);
    } catch {
      if (owner.current === account) setLoadError(t.error);
    } finally {
      if (owner.current === account) setLoading(false);
    }
  }, [isAuthenticated, load, t.error]);
  useEffect(() => {
    setRows([]);
    setSelected(undefined);
    setEditing(undefined);
    setKey("");
    setResult(undefined);
    setMessage("");
    setTab("catalog");
    void refresh();
  }, [userId, isAuthenticated, refresh]);
  useEffect(() => {
    const fn = () => void refresh();
    window.addEventListener("evermind:ai-keys-changed", fn);
    return () => window.removeEventListener("evermind:ai-keys-changed", fn);
  }, [refresh]);
  const open = (p: ApiProvider, row?: Row) => {
    setSelected(p);
    setEditing(row);
    setKey("");
    setShow(false);
    setLabel(row?.label || p.name);
    setEndpoint(row?.endpoint || "");
    setModel(row?.model || "");
    setModelSearch("");
    setCap(String(row?.monthlyLimitUsd ?? 0));
    setKind(
      row?.costKind === "paid"
        ? "paid"
        : p.billing === "model"
          ? "free-model"
          : (row?.costKind as CostKind) || defaultCostKind(p.id),
    );
    setResult(undefined);
    setMessage("");
    setProblem(false);
  };
  const close = () => {
    setSelected(undefined);
    setEditing(undefined);
    setKey("");
    setResult(undefined);
    setMessage("");
  };
  const notify = async () => {
    await refresh();
    window.dispatchEvent(new Event("evermind:ai-keys-changed"));
  };
  const run = async (fn: () => Promise<void>) => {
    if (busy) return;
    const account = owner.current;
    setBusy(true);
    setProblem(false);
    setMessage("");
    try {
      await fn();
    } catch (e) {
      if (owner.current === account) {
        setProblem(true);
        setMessage(e instanceof Error ? e.message : t.failed);
      }
    } finally {
      if (owner.current === account) setBusy(false);
    }
  };
  const inspect = () =>
    void run(async () => {
      if (!selected || !owner.current) return;
      const account = owner.current;
      const found = editing
        ? await discoverSaved({ data: { id: editing.id } })
        : await discover({
            data: {
              provider: selected.id as ApiProviderId,
              apiKey: key.trim(),
              ...(selected.id === "custom" ? { endpoint: endpoint.trim() } : {}),
            },
          });
      if (owner.current !== account) return;
      setResult(found);
      if (!model && selected.id === "openrouter" && kind === "free-model")
        setModel("openrouter/free");
      setMessage(found.message);
    });
  const canSave =
    !!selected &&
    !!isAuthenticated &&
    !!label.trim() &&
    validCostSelection(selected.id, kind, model || null) &&
    (!editing ? !!result && key.trim().length >= 8 : true);
  const submit = () =>
    void run(async () => {
      if (!selected || !canSave) return;
      const account = owner.current;
      const limit = Number(cap);
      if (!Number.isFinite(limit) || limit < 0 || limit > 10000)
        throw new Error("Invalid cap (0–10000 USD).");
      if (editing) {
        await update({
          data: {
            id: editing.id,
            label: label.trim(),
            model: model.trim() || null,
            costKind: kind,
            monthlyLimitUsd: limit,
          },
        });
      } else {
        await save({
          data: {
            provider: selected.id as ApiProviderId,
            apiKey: key.trim(),
            label: label.trim(),
            ...(model.trim() ? { model: model.trim() } : {}),
            ...(selected.id === "custom" ? { endpoint: endpoint.trim() } : {}),
            costKind: kind,
            monthlyLimitUsd: limit,
            allowUnverified:
              result?.status === "unsupported" ||
              (result?.status === "catalog-only" && !result.models.length),
          },
        });
      }
      if (owner.current !== account) return;
      close();
      setTab("connections");
      await notify();
    });
  const change = async (row: Row, patch: { enabled?: boolean; rank?: number }) => {
    await update({ data: { id: row.id, ...patch } });
    await notify();
  };
  const move = (i: number, delta: number) =>
    void run(async () => {
      const other = rows[i + delta],
        row = rows[i];
      if (!other || !row) return;
      const sorted = [...rows];
      [sorted[i], sorted[i + delta]] = [other, row];
      for (let n = 0; n < sorted.length; n++)
        await update({ data: { id: sorted[n]!.id, rank: n + 1 } });
      await notify();
    });
  const listed = API_PROVIDERS.filter((p) => {
    const yes = `${p.name} ${p.id} ${p.capabilities.join(" ")}`
      .toLowerCase()
      .includes(search.toLowerCase());
    return (
      yes &&
      (filter === "all" ||
        (filter === "retired" && "retired" in p) ||
        (filter === "free" && !("retired" in p) && ["account", "model"].includes(p.billing)) ||
        (filter === "paid" &&
          !("retired" in p) &&
          ["paid", "model", "account", "custom"].includes(p.billing)))
    );
  });
  const matching =
    result?.models.filter(
      (m) =>
        `${m.id} ${m.name}`.toLowerCase().includes(modelSearch.toLowerCase()) &&
        (kind !== "free-model" || m.price === "free"),
    ) ?? [];
  return (
    <div className="space-y-5 min-w-0">
      <div className="flex flex-wrap gap-2 items-center border-b border-border pb-3">
        <button
          onClick={() => setTab("catalog")}
          className={`px-4 py-2.5 rounded-xl text-sm font-semibold ${tab === "catalog" ? "bg-primary text-primary-foreground" : "bg-muted text-muted-foreground"}`}
        >
          {t.catalog} <span className="opacity-70">{API_PROVIDERS.length}</span>
        </button>
        <button
          onClick={() => setTab("connections")}
          className={`px-4 py-2.5 rounded-xl text-sm font-semibold ${tab === "connections" ? "bg-primary text-primary-foreground" : "bg-muted text-muted-foreground"}`}
        >
          {t.connections} <span className="opacity-70">{isAuthenticated ? rows.length : "—"}</span>
        </button>
        <button
          type="button"
          aria-label={t.inspectSaved}
          onClick={() => void refresh()}
          className="ml-auto rounded-xl border border-border p-2.5"
        >
          <RefreshCw className={loading ? "size-4 animate-spin" : "size-4"} />
        </button>
        {compact && (
          <Link to="/keys" className="text-sm text-primary underline">
            {t.manager}
          </Link>
        )}
      </div>
      {!isAuthenticated && (
        <div className="rounded-xl border border-border p-4 flex flex-wrap items-center justify-between gap-3 text-sm">
          <span>{t.signin}</span>
          <Link
            to="/auth"
            search={{ next: "/keys" }}
            className="rounded-lg bg-primary px-4 py-2 text-primary-foreground font-semibold"
          >
            Sign in
          </Link>
        </div>
      )}
      {tab === "catalog" && (
        <>
          <div className="flex flex-col sm:flex-row gap-3">
            <label className="relative flex-1">
              <Search className="absolute left-3 top-3 size-4 text-muted-foreground" />
              <input
                className={fields + " pl-9"}
                placeholder={t.search}
                aria-label={t.search}
                value={search}
                onChange={(e) => setSearch(e.target.value)}
              />
            </label>
            <div className="flex flex-wrap gap-2">
              {[
                ["all", t.all],
                ["free", t.free],
                ["paid", t.paid],
                ["retired", t.retired],
              ].map(([id, caption]) => (
                <button
                  key={id}
                  onClick={() => setFilter(id!)}
                  className={`whitespace-nowrap rounded-lg px-3 py-2 text-xs font-medium border ${filter === id ? "border-primary bg-primary/10 text-primary" : "border-border text-muted-foreground"}`}
                >
                  {caption}
                </button>
              ))}
            </div>
          </div>
          <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3 2xl:grid-cols-4">
            {listed.map((p) => (
              <article
                key={p.id}
                className="min-w-0 rounded-2xl border border-border bg-card p-4 flex flex-col gap-3"
              >
                <div className="flex gap-3 items-center">
                  <Logo provider={p} />
                  <div className="min-w-0">
                    <h3 className="text-sm font-semibold leading-tight break-words">{p.name}</h3>
                    <span className="text-xs text-muted-foreground">
                      {"retired" in p
                        ? t.retired
                        : p.billing === "account"
                          ? t.tier
                          : p.billing === "model"
                            ? t.free + " / " + t.paid
                            : p.billing === "custom"
                              ? t.custom
                              : t.pay}
                    </span>
                  </div>
                </div>
                <div className="flex gap-1.5 flex-wrap">
                  {p.capabilities.map((c) => (
                    <span
                      key={c}
                      className="rounded-md bg-muted px-2 py-1 text-xs capitalize text-muted-foreground"
                    >
                      {c}
                    </span>
                  ))}
                  {"directVideo" in p && (
                    <span className="rounded-md bg-primary/10 text-primary px-2 py-1 text-xs">
                      {t.direct}
                    </span>
                  )}
                </div>
                <div className="mt-auto flex gap-2 items-center">
                  <Button
                    className="flex-1 min-h-10"
                    variant="outline"
                    disabled={!isAuthenticated || "retired" in p || busy}
                    onClick={() => open(p)}
                  >
                    <Plus className="size-4" />
                    {t.add}
                  </Button>
                  {p.keyUrl && (
                    <a
                      href={p.keyUrl}
                      target="_blank"
                      rel="noreferrer"
                      title={t.source}
                      aria-label={`${p.name} ${t.source}`}
                      className="rounded-lg border border-border p-2.5"
                    >
                      <ExternalLink className="size-4" />
                    </a>
                  )}
                </div>
                {"retired" in p && <p className="text-xs text-muted-foreground">{t.retiredNote}</p>}
              </article>
            ))}
          </div>
          {!listed.length && <p className="text-muted-foreground text-sm">{t.noResults}</p>}
          <p className="text-xs text-muted-foreground">
            {t.providerCaps}. {t.unverified}
          </p>
        </>
      )}
      {tab === "connections" && (
        <div className="space-y-3">
          {loading && <p className="text-sm text-muted-foreground">{t.loading}</p>}
          {loadError && (
            <p role="alert" className="text-destructive text-sm">
              {loadError}
            </p>
          )}
          {!loading && !rows.length && (
            <p className="rounded-xl border border-border p-5 text-sm text-muted-foreground">
              {t.empty}
            </p>
          )}
          {rows.map((row, i) => {
            const p = providerFor(row.provider);
            const status = state(row);
            return (
              <article key={row.id} className="rounded-2xl border border-border bg-card p-4">
                <div className="flex flex-wrap gap-3 items-center">
                  <Logo provider={p} />
                  <div className="min-w-0 flex-1">
                    <h3 className="font-semibold text-sm truncate">
                      {row.label || p?.name || row.provider}{" "}
                      <span className="text-muted-foreground font-normal">••••{row.tail}</span>
                    </h3>
                    <p className="text-xs break-words text-muted-foreground">
                      {row.model || t.noModel}
                    </p>
                  </div>
                  <span
                    className={`rounded-full px-3 py-1 text-xs font-semibold ${status === "ready" ? "bg-emerald-500/10 text-emerald-600 dark:text-emerald-400" : "bg-muted text-muted-foreground"}`}
                  >
                    {t[status]}
                  </span>
                  <span className="rounded-full border border-border px-3 py-1 text-xs">
                    {row.costKind === "paid"
                      ? t.pay
                      : row.costKind === "free-model"
                        ? t.freeModel
                        : t.tier}
                  </span>
                </div>
                <div className="flex flex-wrap items-center gap-2 mt-3 text-xs">
                  <span className="text-muted-foreground">
                    {t.est}: {row.budgetKnown ? money(row.spendUsd) : "—"}
                    {row.costKind === "paid" ? ` / ${money(row.monthlyLimitUsd)}` : ""}
                  </span>
                  {freeExecutionAllowed(row.provider, row.costKind, row.model) && (
                    <span className="text-emerald-500 flex items-center gap-1">
                      <ShieldCheck className="size-3" />
                      {t.free}
                    </span>
                  )}
                  <div className="flex gap-2 ml-auto flex-wrap">
                    <Button
                      variant="outline"
                      size="sm"
                      disabled={busy || !p}
                      onClick={() => p && open(p, row)}
                    >
                      <Pencil className="size-4" />
                      {t.edit}
                    </Button>
                    <button
                      aria-label={t.moveUp}
                      title={t.moveUp}
                      className="rounded-lg border border-border p-2 disabled:opacity-30"
                      disabled={busy || i === 0}
                      onClick={() => move(i, -1)}
                    >
                      <ArrowUp className="size-4" />
                    </button>
                    <button
                      aria-label={t.moveDown}
                      title={t.moveDown}
                      className="rounded-lg border border-border p-2 disabled:opacity-30"
                      disabled={busy || i === rows.length - 1}
                      onClick={() => move(i, 1)}
                    >
                      <ArrowDown className="size-4" />
                    </button>
                    <Button
                      variant="outline"
                      size="sm"
                      disabled={busy || (!!p?.retired && !row.enabled)}
                      onClick={() => void run(() => change(row, { enabled: !row.enabled }))}
                    >
                      {row.enabled ? t.disabled : t.ready}
                    </Button>
                    <button
                      aria-label={t.remove}
                      title={t.remove}
                      className="rounded-lg border border-border p-2 text-destructive"
                      disabled={busy}
                      onClick={() => {
                        if (window.confirm(t.removeAsk))
                          void run(async () => {
                            await remove({ data: { id: row.id } });
                            await notify();
                          });
                      }}
                    >
                      <Trash2 className="size-4" />
                    </button>
                  </div>
                </div>
                {row.cooldownUntil && Date.parse(row.cooldownUntil) > Date.now() && (
                  <p className="text-xs text-muted-foreground mt-2">
                    {t.resting}: {new Date(row.cooldownUntil).toLocaleString()}
                  </p>
                )}
              </article>
            );
          })}
          <p className="text-xs text-muted-foreground">
            {t.rotate} {t.legacy}
          </p>
        </div>
      )}
      {selected && (
        <Dialog
          open
          onOpenChange={(open) => {
            if (!open && !busy) close();
          }}
        >
          <DialogContent
            closeLabel={t.cancel}
            className="max-w-[min(94vw,52rem)] max-h-[90dvh] overflow-auto rounded-2xl space-y-2"
            onEscapeKeyDown={(e) => {
              if (busy) e.preventDefault();
            }}
            onInteractOutside={(e) => {
              if (busy) e.preventDefault();
            }}
          >
            <div className="flex items-center gap-3">
              <Logo provider={selected} />
              <div className="flex-1 min-w-0">
                <DialogTitle>{selected.name}</DialogTitle>
                <DialogDescription>{t.details}</DialogDescription>
              </div>
            </div>
            <div className="grid gap-3 sm:grid-cols-2">
              <label className="text-sm space-y-1">
                <span>{t.label}</span>
                <input
                  className={fields}
                  value={label}
                  maxLength={80}
                  disabled={busy}
                  onChange={(e) => setLabel(e.target.value)}
                />
              </label>
              {selected.id === "custom" && !editing && (
                <label className="text-sm space-y-1">
                  <span>{t.custom}</span>
                  <input
                    className={fields}
                    value={endpoint}
                    disabled={busy}
                    onChange={(e) => {
                      setEndpoint(e.target.value);
                      setResult(undefined);
                    }}
                    placeholder="https://api.example.com/v1"
                  />
                </label>
              )}
              {!editing && (
                <label className="text-sm space-y-1 sm:col-span-2">
                  <span>{t.secret}</span>
                  <div className="flex gap-2">
                    <input
                      type={show ? "text" : "password"}
                      className={fields}
                      value={key}
                      disabled={busy}
                      autoComplete="new-password"
                      spellCheck={false}
                      onChange={(e) => {
                        setKey(e.target.value);
                        setResult(undefined);
                      }}
                    />
                    <Button variant="outline" onClick={() => setShow((v) => !v)} type="button">
                      {show ? t.hide : t.show}
                    </Button>
                  </div>
                </label>
              )}
            </div>
            <Button
              variant="secondary"
              className="min-h-11"
              disabled={busy || !isAuthenticated || (!editing && key.trim().length < 8)}
              onClick={inspect}
            >
              {busy ? (
                <Loader2 className="size-4 animate-spin" />
              ) : (
                <RefreshCw className="size-4" />
              )}
              {editing ? t.inspectSaved : t.inspect}
            </Button>
            {message && (
              <p
                role={problem ? "alert" : "status"}
                className={`rounded-lg p-3 text-sm ${problem ? "bg-destructive/10 text-destructive" : "bg-muted text-foreground"}`}
              >
                {message}
              </p>
            )}
            <div className="grid gap-3 sm:grid-cols-2">
              <label className="text-sm space-y-1">
                <span>{t.billing}</span>
                <select
                  className={fields}
                  value={kind}
                  disabled={busy}
                  onChange={(e) => {
                    const next = e.target.value as CostKind;
                    setKind(next);
                    if (next === "free-model" && selected.id === "openrouter")
                      setModel("openrouter/free");
                  }}
                >
                  {selected.billing === "account" && <option value="free-tier">{t.tier}</option>}
                  {selected.billing === "model" && (
                    <option value="free-model">{t.freeModel}</option>
                  )}
                  <option value="paid">{t.pay}</option>
                </select>
              </label>
              {kind === "paid" && (
                <label className="text-sm space-y-1">
                  <span>{t.cap}</span>
                  <input
                    type="number"
                    min="0"
                    max="10000"
                    step="0.01"
                    className={fields}
                    value={cap}
                    onChange={(e) => setCap(e.target.value)}
                    disabled={busy}
                  />
                </label>
              )}
            </div>
            <label className="text-sm space-y-1 block">
              <span>{t.model}</span>
              <input
                className={fields}
                placeholder={t.noModel}
                value={model}
                disabled={busy}
                onChange={(e) => setModel(e.target.value)}
                maxLength={160}
              />
            </label>
            {!!result?.models.length && (
              <div className="space-y-2">
                <input
                  className={fields}
                  aria-label={t.filterModels}
                  placeholder={t.filterModels}
                  value={modelSearch}
                  onChange={(e) => setModelSearch(e.target.value)}
                />
                <div
                  className="grid gap-2 max-h-64 overflow-auto sm:grid-cols-2"
                  role="listbox"
                  aria-label={t.model}
                >
                  {matching.map((m) => (
                    <button
                      type="button"
                      role="option"
                      aria-selected={model === m.id}
                      key={m.id}
                      disabled={busy}
                      onClick={() => setModel(m.id)}
                      className={`text-left p-3 rounded-xl border min-w-0 ${model === m.id ? "border-primary bg-primary/10" : "border-border"}`}
                    >
                      <span className="block break-all font-medium text-sm">{m.id}</span>
                      <span className="text-xs text-muted-foreground">
                        {m.price === "free" ? t.free : m.price === "paid" ? t.paid : t.unknown} ·{" "}
                        {m.capabilities.join(" / ")}
                        {m.inputPrice != null && m.outputPrice != null
                          ? ` · $${m.inputPrice} / $${m.outputPrice} ${t.modelPrice}`
                          : ""}
                      </span>
                    </button>
                  ))}
                </div>
                {!matching.length && <p className="text-xs text-muted-foreground">{t.none}</p>}
              </div>
            )}
            <p className="text-xs text-muted-foreground">
              {t.unverified} {t.noQuota}.
            </p>
            {!validCostSelection(selected.id, kind, model || null) && (
              <p role="alert" className="text-sm text-amber-500">
                {t.freeGuard}
              </p>
            )}
            <div className="flex gap-2 justify-end">
              <Button variant="outline" disabled={busy} onClick={close}>
                {t.cancel}
              </Button>
              <Button disabled={busy || !canSave} onClick={submit}>
                {result?.status === "unsupported" ||
                (result?.status === "catalog-only" && !result.models.length)
                  ? t.paused
                  : t.save}
              </Button>
            </div>
          </DialogContent>
        </Dialog>
      )}
      {!selected && message && (
        <p role={problem ? "alert" : "status"} className="text-sm text-muted-foreground">
          {message}
        </p>
      )}
      <div className="flex gap-2 items-start text-xs text-muted-foreground">
        <ShieldCheck className="size-4 shrink-0 text-primary" />
        <span>{t.freeGuard}</span>
      </div>
    </div>
  );
}
