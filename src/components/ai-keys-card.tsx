import { pickCopy } from "@/lib/i18n";
import { UX } from "@/lib/ux-copy";
/**
 * "My AI keys" — the one place that shows every key this creator saved, in the
 * order they are used.
 *
 * #1 is tried first. When it runs out of quota (or a paid key hits its monthly
 * cap) the next one takes over automatically. Arrows change that order.
 * Free and paid providers are added through separate buttons so a free list
 * never shows paid names and the other way round.
 */
import { useCallback, useEffect, useRef, useState } from "react";
import { useServerFn } from "@tanstack/react-start";
import {
  ArrowDown,
  ArrowUp,
  Check,
  CheckCircle2,
  ExternalLink,
  KeyRound,
  Loader2,
  Pencil,
  Plus,
  Sparkles,
  Trash2,
  Wrench,
  X,
} from "lucide-react";
import { toast } from "sonner";
import { useAuth } from "@/hooks/use-auth";
import { useLang } from "@/lib/i18n";
import { recommendationFor, suggestedTeam, type RecLevel } from "@/lib/key-advice";
import { isSafeCustomAiEndpoint } from "@/lib/safe-endpoint";
import {
  saveUserAiKey,
  deleteUserAiKey,
  getUserAiKeyStatus,
  updateUserAiKey,
} from "@/lib/user-ai-keys.functions";
import {
  addKey,
  DuplicateKeyError,
  listAllKeys,
  moveKey,
  providersByCost,
  findProviderInfo,
  removeKey,
  setProviderCap,
  setProviderEnabled,
  testModelsFor,
  providerUsable,
  type ProviderId,
  type ProviderInfo,
  type SavedKey,
} from "@/lib/key-manager";

const COPY = {
  en: {
    title: "My AI keys",
    sub: "#1 is used first. If its tokens run out, #2 takes over, then #3.",
    empty: "No keys yet. Add your free Gemini key to start.",
    addFree: "Get a free key",
    addPaid: "Get a paid key",
    addCustom: "Add my own AI",
    addOpenRouter: "OpenRouter",
    modelOverrideLabel: "Model ID override (optional)",
    modelOverridePh: "Auto or type any model ID (e.g. gpt-4o, anthropic/claude-3.5-sonnet)",
    editModel: "Edit model",
    saveModel: "Save model",
    modelSaved: "Model ID updated.",
    errUnsafeUrl:
      "Use a public https:// endpoint (localhost and private/metadata IPs are blocked).",
    presetLabel: "Suggestions:",
    get: "Where to get it",
    placeholder: "Paste the key",
    save: "Test & save",
    testing: "Testing…",
    saved: "Key tested and saved.",
    dupe: "You already added this key.",
    invalid: "That key was rejected. Check it and try again.",
    removed: "Key removed.",
    today: "today",
    calls: "calls",
    working: "saved",
    usedUp: "unavailable — skipped",
    rejected: "rejected",
    cap: "Monthly limit",
    on: "On",
    off: "Off",
    capHint: "Mining stops on this key when the limit is reached.",
    freeTier: "free tier",
    freeModel: "free model",
    paidModel: "paid",
    geminiNote:
      "Gemini is the one that actually watches the video. The others reason over what it found.",
    ownKeys:
      "Every call runs on your own keys. Evermind never bills you and never uses its own AI budget.",
    up: "Move up",
    down: "Move down",
    cancel: "Cancel",
    customName: "Name",
    customEndpoint: "Endpoint URL (OpenAI-compatible)",
    customModel: "Model name",
    adviceFirst: "Best first choice",
    adviceHelps: "Worth adding",
    adviceSkip: "Not worth it here",
    adviceTips: "Faster mining",
    errKey: "That service says the key is wrong or not active yet.",
    errCredit: "The key is valid but the account has no free allowance or credit left.",
    errModel: "The key is valid but the models tried are not available on this account.",
    errVoiceAccess:
      "This voice key has no voice access yet. Create a key with Voices and Text-to-Speech permission.",

    errLimit: "Too many requests right now. Wait a moment and try again.",
    errNet: "Could not reach that service from your browser.",
    moveHint: "Recommended for what you picked — move it up to #2.",
    teamTitle: "Suggested teammates",
    teamSub: "Best partners for what you picked that you have not added yet.",
    teamAdd: "Add",
    teamAllSet: "You already have every AI we would suggest for this.",
    tapHint: "Tap a label to see what it means.",
    teamLine: "Your team",
    standby: "standing by",
    teamNone: "Only Gemini so far — add a free teammate below.",
    freeTag: "free",
    paidTag: "paid",
  },
  mn: {
    title: "Миний AI түлхүүрүүд",
    sub: "#1 эхэлж ажиллана. Токен нь дуусвал #2, дараа нь #3 үргэлжилнэ.",
    empty: "Түлхүүр алга. Үнэгүй Gemini түлхүүрээ нэмнэ үү.",
    addFree: "Үнэгүй түлхүүр нэмэх",
    addPaid: "Төлбөртэй түлхүүр нэмэх",
    addCustom: "Өөрийн AI нэмэх",
    addOpenRouter: "OpenRouter",
    modelOverrideLabel: "Загварын ID (заавал биш)",
    modelOverridePh: "Автомат эсвэл дурын загвар (жнь: gpt-4o, anthropic/claude-3.5-sonnet)",
    editModel: "Загвар засах",
    saveModel: "Хадгалах",
    modelSaved: "Загвар шинэчлэгдлээ.",
    errUnsafeUrl: "Зөвхөн нийтийн https:// хаяг оруулна уу (localhost болон дотоод IP хориотой).",
    presetLabel: "Санал болгох:",
    get: "Хаанаас авах",
    placeholder: "Түлхүүрээ буулгана уу",
    save: "Шалгаад хадгалах",
    testing: "Шалгаж байна…",
    saved: "Түлхүүр шалгагдаж хадгалагдлаа.",
    dupe: "Энэ түлхүүр аль хэдийн нэмэгдсэн байна.",
    invalid: "Түлхүүр татгалзагдлаа. Шалгаад дахин оролдоно уу.",
    removed: "Түлхүүр устгагдлаа.",
    today: "өнөөдөр",
    calls: "дуудлага",
    working: "хадгалсан",
    usedUp: "ашиглах боломжгүй — алгасна",
    rejected: "татгалзсан",
    cap: "Сарын хязгаар",
    on: "Асаалттай",
    off: "Унтраалттай",
    capHint: "Хязгаарт хүрэхэд энэ түлхүүр ашиглагдахаа болино.",
    freeTier: "үнэгүй",
    freeModel: "үнэгүй загвар",
    paidModel: "төлбөртэй",
    geminiNote: "Видеог үнэндээ Gemini хардаг. Бусад нь түүний олсон материал дээр бодно.",
    ownKeys: "Бүх дуудлага таны өөрийн түлхүүрээр явна. Evermind танаас төлбөр авахгүй.",
    up: "Дээш",
    down: "Доош",
    cancel: "Болих",
    customName: "Нэр",
    customEndpoint: "Endpoint хаяг (OpenAI-тэй нийцтэй)",
    customModel: "Загварын нэр",
    adviceFirst: "Хамгийн зөв нэгдүгээр сонголт",
    adviceHelps: "Нэмвэл тустай",
    adviceSkip: "Энд хэрэггүй",
    adviceTips: "Хурдан олборлолт",
    errKey: "Тухайн үйлчилгээ түлхүүрийг буруу эсвэл идэвхгүй гэж байна.",
    errCredit: "Түлхүүр зөв ч бүртгэлд үнэгүй эрх эсвэл кредит үлдээгүй байна.",
    errModel: "Түлхүүр зөв ч туршсан загварууд энэ бүртгэлд байхгүй байна.",
    errVoiceAccess:
      "Энэ дуут түлхүүрт дуу хоолойн эрх алга. Voices болон Text-to-Speech эрхтэй түлхүүр үүсгэнэ үү.",

    errLimit: "Хэт олон хүсэлт. Түр хүлээгээд дахин оролдоно уу.",
    errNet: "Танай хөтчөөс энэ үйлчилгээ рүү холбогдож чадсангүй.",
    moveHint: "Таны сонгосонд тохирно — #2 болгож дээш зөөгөөрэй.",
    teamTitle: "Санал болгох хамтрагчид",
    teamSub: "Таны сонгосонд тохирох ч одоогоор нэмээгүй байгаа AI-нууд.",
    teamAdd: "Нэмэх",
    teamAllSet: "Энэ төрөлд санал болгох бүх AI танд аль хэдийн байна.",
    tapHint: "Шошгон дээр дарж утгыг нь хараарай.",
    teamLine: "Таны баг",
    standby: "бэлэн хүлээж байна",
    teamNone: "Одоохондоо зөвхөн Gemini — доороос үнэгүй хамтрагч нэмнэ үү.",
    freeTag: "үнэгүй",
    paidTag: "төлбөртэй",
  },
  ko: {
    title: "내 AI 키",
    sub: "#1이 먼저 사용됩니다. 토큰이 떨어지면 #2, 그다음 #3이 이어받습니다.",
    empty: "저장된 키가 없습니다. 무료 Gemini 키를 추가하세요.",
    addFree: "무료 키 추가",
    addPaid: "유료 키 추가",
    addCustom: "내 AI 추가",
    addOpenRouter: "OpenRouter",
    modelOverrideLabel: "모델 ID 지정 (선택 사항)",
    modelOverridePh: "자동 또는 원하는 모델 ID 입력 (예: gpt-4o, anthropic/claude-3.5-sonnet)",
    editModel: "모델 수정",
    saveModel: "모델 저장",
    modelSaved: "모델 ID가 업데이트되었습니다.",
    errUnsafeUrl: "공개 https:// 엔드포인트만 사용할 수 있습니다 (사설/로컬 IP 차단).",
    presetLabel: "추천 모델:",
    get: "발급 받는 곳",
    placeholder: "키를 붙여넣으세요",
    save: "테스트 후 저장",
    testing: "테스트 중…",
    saved: "키가 테스트되고 저장되었습니다.",
    dupe: "이미 추가된 키입니다.",
    invalid: "키가 거부되었습니다. 확인 후 다시 시도하세요.",
    removed: "키가 삭제되었습니다.",
    today: "오늘",
    calls: "호출",
    working: "저장됨",
    usedUp: "사용 불가 — 건너뜀",
    rejected: "거부됨",
    cap: "월 한도",
    on: "켜짐",
    off: "꺼짐",
    capHint: "한도에 도달하면 이 키 사용이 중지됩니다.",
    freeTier: "무료",
    freeModel: "무료 모델",
    paidModel: "유료",
    geminiNote: "영상을 실제로 보는 것은 Gemini입니다. 나머지는 그 결과를 두고 추론합니다.",
    ownKeys: "모든 호출은 본인 키로 실행됩니다. Evermind는 요금을 청구하지 않습니다.",
    up: "위로",
    down: "아래로",
    cancel: "취소",
    customName: "이름",
    customEndpoint: "엔드포인트 URL (OpenAI 호환)",
    customModel: "모델 이름",
    adviceFirst: "첫 번째로 좋은 선택",
    adviceHelps: "추가할 만한 것",
    adviceSkip: "여기서는 불필요",
    adviceTips: "빠른 마이닝",
    errKey: "해당 서비스가 키가 잘못되었거나 아직 활성화되지 않았다고 합니다.",
    errCredit: "키는 유효하지만 계정에 남은 무료 한도나 크레딧이 없습니다.",
    errModel: "키는 유효하지만 시도한 모델을 이 계정에서 사용할 수 없습니다.",
    errVoiceAccess:
      "이 음성 키에는 음성 권한이 없습니다. Voices 및 Text-to-Speech 권한이 있는 키를 만드세요.",

    errLimit: "요청이 너무 많습니다. 잠시 후 다시 시도하세요.",
    errNet: "브라우저에서 해당 서비스에 연결하지 못했습니다.",
    moveHint: "선택한 유형에 추천됩니다 — #2로 올리세요.",
    teamTitle: "추천 팀원",
    teamSub: "선택한 유형에 좋은데 아직 추가하지 않은 AI입니다.",
    teamAdd: "추가",
    teamAllSet: "이 유형에 추천할 AI를 이미 모두 갖고 있습니다.",
    tapHint: "라벨을 누르면 의미를 볼 수 있습니다.",
    teamLine: "내 팀",
    standby: "대기 중",
    teamNone: "아직 Gemini뿐입니다 — 아래에서 무료 팀원을 추가하세요.",
    freeTag: "무료",
    paidTag: "유료",
  },
} as const;

const MODEL_PRESETS: Partial<Record<ProviderId, string[]>> = {
  openrouter: [
    "meta-llama/llama-3.3-70b-instruct:free",
    "openai/gpt-4o",
    "anthropic/claude-3.5-sonnet",
    "google/gemini-2.5-pro",
    "deepseek/deepseek-chat-v3-0324",
  ],
  openai: ["gpt-4o", "gpt-4o-mini", "gpt-4.1", "o3-mini"],
  gemini: ["gemini-2.5-pro", "gemini-2.5-flash", "gemini-2.5-flash-lite"],
  anthropic: ["claude-3-5-sonnet-latest", "claude-3-5-haiku-latest"],
  deepseek: ["deepseek-chat", "deepseek-reasoner"],
  custom: ["gpt-4o-mini", "meta-llama/llama-3.3-70b-instruct", "qwen-2.5-72b-instruct"],
};

export type TestResult = { ok: boolean; model?: string; status?: number; detail?: string };

/**
 * Proves a key works before it is saved. Model names on free services change
 * often, so the check asks the service for its model list first and only falls
 * back to a tiny chat call — trying each candidate model in turn.
 */
async function testKey(
  provider: ProviderInfo,
  key: string,
  custom?: { endpoint: string; model: string },
  modelOverride?: string,
): Promise<TestResult> {
  const chosenModel = (custom?.model || modelOverride || "").trim();
  try {
    if (provider.id === "gemini") {
      // Which Gemini models a key can call differs per Google account, so ask
      // the account what it has instead of assuming one fixed model name.
      const list = await fetch("https://generativelanguage.googleapis.com/v1beta/models", {
        headers: { "x-goog-api-key": key },
      });
      let models: string[] = [];
      if (list.ok) {
        const body = (await list.json().catch(() => ({}))) as {
          models?: { name?: string; supportedGenerationMethods?: string[] }[];
        };
        models = (body.models ?? [])
          .filter((m) => (m.supportedGenerationMethods ?? []).includes("generateContent"))
          .map((m) => (m.name ?? "").replace(/^models\//, ""))
          .filter(Boolean);
      } else if (
        list.status === 400 ||
        list.status === 401 ||
        list.status === 403 ||
        list.status === 429
      ) {
        // 429 here means Google is already rate-limiting this key. Sending more
        // requests would only deepen the throttle, so stop immediately.
        return {
          ok: false,
          status: list.status,
          detail: (await list.text().catch(() => "")).slice(0, 200),
        };
      }
      const preferred = chosenModel ? [chosenModel] : ["gemini-2.5-flash-lite"];
      const ordered = [
        ...preferred,
        ...models.filter((m) => /flash|pro/.test(m) && !preferred.includes(m)),
      ];
      // Listing models already proved the key. One click therefore costs at most
      // one extra call: a single probe on the best available model.
      const model = ordered[0];
      if (!model) return { ok: false, status: list.status };
      const res = await fetch(
        `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json", "x-goog-api-key": key },
          body: JSON.stringify({
            contents: [{ role: "user", parts: [{ text: "Say OK" }] }],
            generationConfig: { maxOutputTokens: 4 },
          }),
        },
      );
      if (res.ok) return { ok: true, model };
      // The account could list its models, so the key itself is valid; only a
      // hard rejection means the key is unusable.
      if (!chosenModel && models.length > 0 && res.status !== 401 && res.status !== 403)
        return { ok: true, model };
      return {
        ok: false,
        status: res.status,
        detail: (await res.text().catch(() => "")).slice(0, 200),
      };
    }

    if (provider.id === "elevenlabs") {
      // Voice engine: no chat models at all. Ask the account about itself, and
      // fall back to the voice list when the key is scoped to voices only.
      const me = await fetch("https://api.elevenlabs.io/v1/user", {
        headers: { "xi-api-key": key },
      });
      if (me.ok) return { ok: true };
      if (me.status === 401 || me.status === 403) {
        const res = await fetch("https://api.elevenlabs.io/v1/voices", {
          headers: { "xi-api-key": key },
        });
        if (res.ok) return { ok: true };
        return {
          ok: false,
          status: res.status,
          detail: (await res.text().catch(() => "")).slice(0, 200),
        };
      }
      return {
        ok: false,
        status: me.status,
        detail: (await me.text().catch(() => "")).slice(0, 200),
      };
    }

    if (provider.id === "anthropic") {
      const targetModel = chosenModel || provider.testModel;
      const res = await fetch("https://api.anthropic.com/v1/messages", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "x-api-key": key,
          "anthropic-version": "2023-06-01",
          "anthropic-dangerous-direct-browser-access": "true",
        },
        body: JSON.stringify({
          model: targetModel,
          max_tokens: 8,
          messages: [{ role: "user", content: "ok" }],
        }),
      });
      if (res.ok) return { ok: true, model: targetModel };
      return {
        ok: false,
        status: res.status,
        detail: (await res.text().catch(() => "")).slice(0, 200),
      };
    }

    const baseUrl = (custom?.endpoint || provider.baseUrl).replace(/\/+$/, "");

    // Save a model this account can really use. When the user specified an
    // explicit model ID, test that model directly below instead of replacing it.
    if (!custom && !chosenModel && provider.modelsPath) {
      const list = await fetch(`${baseUrl}${provider.modelsPath}`, {
        headers: { Authorization: `Bearer ${key}` },
      });
      if (list.ok) {
        const body = (await list.json().catch(() => ({}))) as {
          data?: { id?: string }[];
          models?: { id?: string; name?: string }[];
        };
        const available = [
          ...(body.data ?? []).map((row) => row.id ?? ""),
          ...(body.models ?? []).map((row) => row.id ?? row.name ?? ""),
        ].filter((id) => id && !/embed|rerank|whisper|speech|audio|image|moderation/i.test(id));
        const preferred = testModelsFor(provider).find((model) => available.includes(model));
        const model =
          preferred ??
          available.find((id) => /instruct|chat|gpt|llama|qwen|mistral|command|sonar/i.test(id));
        if (model) return { ok: true, model };
      }
      if (list.status === 401 || list.status === 403) {
        return {
          ok: false,
          status: list.status,
          detail: (await list.text().catch(() => "")).slice(0, 200),
        };
      }
    }

    const candidates = chosenModel ? [chosenModel] : testModelsFor(provider);
    let last: TestResult = { ok: false };
    for (const model of candidates) {
      const res = await fetch(`${baseUrl}/chat/completions`, {
        method: "POST",
        headers: { "Content-Type": "application/json", Authorization: `Bearer ${key}` },
        body: JSON.stringify({ model, max_tokens: 8, messages: [{ role: "user", content: "ok" }] }),
      });
      if (res.ok) return { ok: true, model };
      last = {
        ok: false,
        status: res.status,
        detail: (await res.text().catch(() => "")).slice(0, 200),
      };
      // A bad key fails the same way on every model — no point trying the rest.
      if (res.status === 401 || res.status === 403) break;
    }
    return last;
  } catch (err) {
    return { ok: false, detail: err instanceof Error ? err.message : "" };
  }
}

type AddMode = "free" | "paid" | "custom" | null;

const REC_CLASS: Record<RecLevel, string> = {
  required: "border-primary/50 bg-primary/10 text-primary",
  recommended: "border-emerald-500/50 bg-emerald-500/10 text-emerald-500",
  team: "border-border text-muted-foreground",
  avoid: "border-border/60 text-muted-foreground/70",
};

/** "Best partner" / "Stand-in" … tap it to read what the label means. */
function RecBadge({
  category,
  providerId,
  lang,
  open,
  onToggle,
}: {
  category: string;
  providerId: string;
  lang: string;
  open?: boolean;
  onToggle?: () => void;
}) {
  const rec = recommendationFor(category, providerId, lang as never);
  return (
    <button
      type="button"
      onClick={(e) => {
        e.stopPropagation();
        onToggle?.();
      }}
      aria-expanded={!!open}
      className={`rounded-full border px-2 py-0.5 text-[10px] font-medium transition-colors ${REC_CLASS[rec.level]} ${
        open ? "ring-1 ring-primary/40" : ""
      }`}
    >
      {rec.label}
    </button>
  );
}

/** The tap-to-open guide under a badge. */
function RecPanel({
  category,
  providerId,
  lang,
}: {
  category: string;
  providerId: string;
  lang: string;
}) {
  const rec = recommendationFor(category, providerId, lang as never);
  return (
    <div className="mt-1.5 rounded-lg border border-border/70 bg-muted/30 p-2.5 text-[11px] leading-relaxed">
      <p className="font-semibold text-foreground">{rec.label}</p>
      <p className="mt-0.5 text-muted-foreground">{rec.explain}</p>
      <p className="mt-1 text-muted-foreground/80">{rec.fallbackNote}</p>
    </div>
  );
}

export function AiKeysCard({
  onChange,
  category = "knowledge",
}: {
  onChange?: (keys: SavedKey[]) => void;
  category?: string;
}) {
  const { lang } = useLang();
  const t = COPY[lang as keyof typeof COPY] ?? COPY.en;
  const { isAuthenticated, userId } = useAuth();
  const loadAccountKeys = useServerFn(getUserAiKeyStatus);
  const saveAccountKey = useServerFn(saveUserAiKey);
  const deleteAccountKey = useServerFn(deleteUserAiKey);
  const updateAccountKey = useServerFn(updateUserAiKey);
  const [rows, setRows] = useState<SavedKey[]>([]);
  const [mode, setMode] = useState<AddMode>(null);
  const [provider, setProvider] = useState<ProviderId>("gemini");
  const [value, setValue] = useState("");
  const [modelOverride, setModelOverride] = useState("");
  const [custom, setCustom] = useState({ label: "", endpoint: "", model: "" });
  const [editingModel, setEditingModel] = useState<{ id: string; value: string } | null>(null);
  const [busy, setBusy] = useState(false);
  const [openRec, setOpenRec] = useState<string | null>(null);
  const [pendingTop, setPendingTop] = useState(false);
  const importedLegacy = useRef(false);
  const currentAccount = useRef(userId);
  currentAccount.current = userId;
  const [pendingLegacy, setPendingLegacy] = useState<SavedKey[]>([]);

  const refresh = useCallback(async () => {
    const owner = userId;
    const sameAccount = () => currentAccount.current === owner;
    const migrate = isAuthenticated && !importedLegacy.current;
    if (migrate) importedLegacy.current = true;
    const local = !isAuthenticated || migrate ? await listAllKeys() : [];
    if (!sameAccount()) return [];
    if (migrate) setPendingLegacy(local);
    let all = isAuthenticated ? [] : local;
    if (isAuthenticated) {
      try {
        let account = await loadAccountKeys();
        if (!Array.isArray(account) || account.some(row => !row?.id || !row.provider)) return [];
        if (!sameAccount()) return [];
        if (migrate && local.length > 0) {
          for (const row of local) {
            if (!sameAccount()) return [];
            if (
              account.some(
                (saved) => saved.provider === row.provider.id && saved.tail === row.maskedTail,
              )
            ) {
              await removeKey(row).catch(() => undefined);
              continue;
            }
            const raw = await import("@/lib/key-manager").then(({ rawValueForSavedKey }) =>
              rawValueForSavedKey(row),
            );
            if (!sameAccount()) return [];
            if (!raw) continue;
            try {
              await saveAccountKey({
                data: {
                  provider: row.provider.id,
                  apiKey: raw,
                  label: row.label,
                  rank: row.rank,
                  enabled: row.enabled,
                  ...(row.model ? { model: row.model } : {}),
                  ...(row.endpoint ? { endpoint: row.endpoint } : {}),
                  costKind: row.cost,
                  monthlyLimitUsd: row.monthlyCapUsd,
                },
              });
              if (!sameAccount()) return [];
              await removeKey(row);
            } catch {
              // Keep the device copy visible until it can be imported safely.
            }
          }
          account = await loadAccountKeys();
        }
        if (!sameAccount()) return [];
        const accountRows = account.flatMap((row, index): SavedKey[] => {
          if (!row?.id || !row.provider) return [];
          const providerInfo = findProviderInfo(row.provider as ProviderId);
          if (!providerInfo) return [];
          return [
            {
              id: row.id,
              provider: providerInfo,
              label: row.label || providerInfo.label,
              maskedTail: row.tail,
              state:
                row.status === "invalid"
                  ? "invalid"
                  : row.status === "exhausted"
                    ? "exhausted"
                    : "ok",
              addedAt: new Date(row.createdAt).getTime(),
              rank: index + 1,
              callsToday: 0,
              cost: row.costKind as SavedKey["cost"],
              enabled: row.enabled,
              monthlyCapUsd: row.monthlyLimitUsd,
              spendUsd: Number.isFinite(row.spendUsd) ? row.spendUsd : 0,
              ...(row.model ? { model: row.model } : {}),
              ...(row.endpoint ? { endpoint: row.endpoint } : {}),
            },
          ];
        });
        // Legacy rows are only migration input, never active account credentials.
        all = accountRows;
        setPendingLegacy((pending) =>
          pending.filter(
            (row) =>
              !accountRows.some(
                (saved) =>
                  saved.provider.id === row.provider.id && saved.maskedTail === row.maskedTail,
              ),
          ),
        );
      } catch {
        // Fail closed: an account read failure must not activate device keys.
      }
    }
    if (!sameAccount()) return [];
    setRows(all);
    onChange?.(all);
    return all;
  }, [isAuthenticated, userId, loadAccountKeys, onChange, saveAccountKey]);

  useEffect(() => {
    importedLegacy.current = false;
    setRows([]);
    setPendingLegacy([]);
  }, [userId]);

  useEffect(() => {
    void refresh();
  }, [refresh, isAuthenticated, userId]);

  const openMode = (next: AddMode) => {
    setMode(next);
    setValue("");
    setModelOverride("");
    if (next === "free") setProvider("gemini");
    if (next === "paid") setProvider("openai");
    if (next === "custom") setProvider("custom");
  };

  const saveEditedModel = async () => {
    if (!editingModel || !isAuthenticated) return;
    setBusy(true);
    try {
      const nextModel = editingModel.value.trim().slice(0, 160);
      await updateAccountKey({
        data: { id: editingModel.id, model: nextModel || null },
      });
      setEditingModel(null);
      await refresh();
      window.dispatchEvent(new Event("evermind:ai-keys-changed"));
      toast.success(t.modelSaved);
    } catch {
      toast.error(t.invalid);
    } finally {
      setBusy(false);
    }
  };

  const submit = useCallback(async () => {
    const key = value.trim();
    const info = findProviderInfo(provider);
    if (!key || busy || !info) return;
    const cleanOverride = modelOverride.trim().slice(0, 160);
    if (provider === "custom") {
      if (!custom.endpoint.trim() || !custom.model.trim()) {
        toast.error(t.invalid);
        return;
      }
      if (!isSafeCustomAiEndpoint(custom.endpoint.trim())) {
        toast.error(t.errUnsafeUrl);
        return;
      }
    }
    setBusy(true);
    try {
      const result = await testKey(
        info,
        key,
        provider === "custom"
          ? { endpoint: custom.endpoint.trim(), model: custom.model.trim() }
          : undefined,
        cleanOverride || undefined,
      );
      if (!result.ok) {
        const s = result.status ?? 0;
        // A voice engine has no chat models, so the "models" wording would be
        // wrong and confusing there.
        const notFound = provider === "elevenlabs" ? t.errVoiceAccess : t.errModel;
        const reason =
          s === 401 || s === 403
            ? t.errKey
            : s === 402
              ? t.errCredit
              : s === 404 || s === 400
                ? notFound
                : s === 429
                  ? t.errLimit
                  : s === 0
                    ? t.errNet
                    : t.invalid;

        toast.error(`${info.label}: ${reason}`);
        return;
      }
      const chosenModel =
        provider === "custom" ? custom.model.trim() : cleanOverride || result.model;
      if (isAuthenticated) {
        await saveAccountKey({
          data: {
            provider,
            apiKey: key,
            label: provider === "custom" ? custom.label.trim() || "My AI" : info.label,
            ...(chosenModel ? { model: chosenModel } : {}),
            endpoint: provider === "custom" ? custom.endpoint.trim() : undefined,
            costKind: info.paid ? "paid" : "free-tier",
            rank: pendingTop ? 1 : 9000,
          },
        });
      } else {
        await addKey(
          provider,
          key,
          provider === "custom"
            ? {
                label: custom.label.trim() || "My AI",
                endpoint: custom.endpoint.trim(),
                model: custom.model.trim(),
              }
            : chosenModel
              ? { model: chosenModel }
              : undefined,
        );
      }
      setValue("");
      setModelOverride("");
      setCustom({ label: "", endpoint: "", model: "" });
      setMode(null);
      let all = await refresh();
      // A teammate added from the suggestion strip belongs right under Gemini,
      // otherwise it sits at the bottom and never actually runs.
      if (pendingTop && !isAuthenticated) {
        setPendingTop(false);
        let target = all.find((r) => r.provider.id === provider);
        for (let guard = 0; target && target.rank > 2 && guard < 20; guard += 1) {
          await moveKey(target.id, "up");
          all = await refresh();
          target = all.find((r) => r.provider.id === provider);
        }
      }
      window.dispatchEvent(new Event("evermind:ai-keys-changed"));
      toast.success(t.saved);
    } catch (err) {
      toast.error(err instanceof DuplicateKeyError ? t.dupe : t.invalid);
    } finally {
      setBusy(false);
    }
  }, [
    busy,
    custom,
    isAuthenticated,
    modelOverride,
    pendingTop,
    provider,
    refresh,
    saveAccountKey,
    t,
    value,
  ]);

  const drop = useCallback(
    async (row: SavedKey) => {
      if (isAuthenticated) {
        try {
          await deleteAccountKey({ data: { provider: row.provider.id, tail: row.maskedTail } });
        } catch {
          /* fine */
        }
      }
      if (!isAuthenticated) await removeKey(row).catch(() => undefined);
      await refresh();
      window.dispatchEvent(new Event("evermind:ai-keys-changed"));
      toast.success(t.removed);
    },
    [deleteAccountKey, isAuthenticated, refresh, t],
  );

  const shift = useCallback(
    async (row: SavedKey, dir: "up" | "down") => {
      if (isAuthenticated) {
        const nextRank = dir === "up" ? Math.max(0, row.rank - 2) : row.rank + 2;
        await updateAccountKey({ data: { id: row.id, rank: nextRank } });
      } else {
        await moveKey(row.id, dir).catch(() => undefined);
      }
      await refresh();
      window.dispatchEvent(new Event("evermind:ai-keys-changed"));
    },
    [isAuthenticated, refresh, updateAccountKey],
  );

  // Recommended providers for the chosen creation type come first in the list.
  const REC_ORDER: Record<RecLevel, number> = { required: 0, recommended: 1, team: 2, avoid: 3 };
  const choices: ProviderInfo[] = (
    mode === "free" ? providersByCost(false) : mode === "paid" ? providersByCost(true) : []
  )
    .slice()
    .sort(
      (a, b) =>
        REC_ORDER[recommendationFor(category, a.id, lang).level] -
        REC_ORDER[recommendationFor(category, b.id, lang).level],
    );
  const info = findProviderInfo(provider);

  // Best partners for this creation type that are not in the list yet.
  const suggestions: ProviderInfo[] = suggestedTeam(
    category,
    rows.map((r) => r.provider.id),
  )
    .map((id) => findProviderInfo(id as ProviderId))
    .filter((p): p is ProviderInfo => !!p);

  return (
    <div className="space-y-3 rounded-xl border border-primary/25 bg-primary/5 p-4">
      <div>
        <p className="flex items-center gap-2 text-sm font-semibold text-foreground">
          <KeyRound className="h-4 w-4 text-primary" /> {t.title}
        </p>
        <p className="mt-0.5 text-xs text-muted-foreground">{t.sub}</p>
        <p className="mt-0.5 text-[11px] text-muted-foreground/80">{t.tapHint}</p>
      </div>

      {/* The whole team on one line: who runs, and how many wait behind them. */}
      {rows.length > 0 &&
        (() => {
          const active = rows.filter(providerUsable);
          const standby = rows.length - active.length;
          return (
            <p className="rounded-lg border border-border/60 bg-background/60 px-3 py-2 text-xs">
              <span className="font-semibold text-foreground">{t.teamLine}: </span>
              {active.length > 0 ? (
                <span className="font-medium text-primary">
                  {active.map((r) => r.label).join(" + ")}
                </span>
              ) : (
                <span className="text-muted-foreground">{t.teamNone}</span>
              )}
              {standby > 0 && (
                <span className="text-muted-foreground">
                  {" · "}
                  {standby} {t.standby}
                </span>
              )}
              {active.length === 1 && active[0]?.provider.id === "gemini" && (
                <span className="ml-1 text-muted-foreground">{t.teamNone}</span>
              )}
            </p>
          );
        })()}

      {isAuthenticated && pendingLegacy.length > 0 && (
        <ul className="space-y-1 text-xs text-muted-foreground">
          {pendingLegacy.map((row) => (
            <li key={row.id}>
              {row.label} · ••••{row.maskedTail} —{" "}
              {lang === "mn"
                ? "Шилжүүлэлт хүлээгдэж байна (зөвхөн харах)"
                : lang === "ko"
                  ? "이전 대기 중 (읽기 전용)"
                  : "Migration pending (read-only)"}
            </li>
          ))}
        </ul>
      )}

      {rows.length === 0 ? (
        <p className="text-xs text-muted-foreground">{t.empty}</p>
      ) : (
        <ul className="space-y-1.5">
          {rows.map((row, i) => (
            <li
              key={row.id}
              className="rounded-lg border border-border bg-background px-3 py-2 text-xs"
            >
              <div className="flex flex-wrap items-center gap-2">
                <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-md bg-primary/10 text-[11px] font-semibold text-primary">
                  {row.rank}
                </span>
                <span className="flex min-w-32 flex-1 flex-wrap items-center gap-x-2 gap-y-0.5">
                  <span className="break-all font-medium text-foreground">{row.label}</span>
                  <RecBadge
                    category={category}
                    providerId={row.provider.id}
                    lang={lang}
                    open={openRec === `row:${row.id}`}
                    onToggle={() =>
                      setOpenRec(openRec === `row:${row.id}` ? null : `row:${row.id}`)
                    }
                  />
                  <span className="text-muted-foreground">••••{row.maskedTail}</span>
                  {row.model && (
                    <span className="rounded bg-muted px-1.5 py-0.5 font-mono text-[10px] text-foreground">
                      {row.model}
                    </span>
                  )}
                  <span className={row.state === "ok" ? "text-emerald-500" : "text-amber-500"}>
                    {row.state === "ok"
                      ? t.working
                      : row.state === "exhausted"
                        ? t.usedUp
                        : t.rejected}
                  </span>
                  <span
                    className={row.cost === "paid" ? "text-amber-500" : "text-muted-foreground"}
                  >
                    {row.cost === "free-tier"
                      ? t.freeTier
                      : row.cost === "free-model"
                        ? t.freeModel
                        : t.paidModel}
                  </span>
                  {row.callsToday > 0 && (
                    <span className="text-muted-foreground">
                      {t.today}: {row.callsToday} {t.calls}
                    </span>
                  )}
                </span>
                <div className="flex flex-wrap items-center gap-1">
                  {isAuthenticated && row.provider.id !== "elevenlabs" && (
                    <details className="space-y-3 text-sm"><summary className="cursor-pointer py-2 font-medium">{pickCopy(UX, lang).advanced}</summary>
                    <button
                      type="button"
                      aria-label={t.editModel}
                      title={t.editModel}
                      onClick={() =>
                        setEditingModel(
                          editingModel?.id === row.id
                            ? null
                            : { id: row.id, value: row.model ?? "" },
                        )
                      }
                      className="rounded-md border border-border p-1 text-muted-foreground transition-colors hover:text-foreground"
                    >
                      <Pencil className="h-3 w-3" />
                    </button>
                    </details>
                  )}
                  <button
                    type="button"
                    aria-label={t.up}
                    title={t.up}
                    disabled={i === 0}
                    onClick={() => void shift(row, "up")}
                    className="rounded-md border border-border p-1 text-muted-foreground transition-colors hover:text-foreground disabled:opacity-30"
                  >
                    <ArrowUp className="h-3 w-3" />
                  </button>
                  <button
                    type="button"
                    aria-label={t.down}
                    title={t.down}
                    disabled={i === rows.length - 1}
                    onClick={() => void shift(row, "down")}
                    className="rounded-md border border-border p-1 text-muted-foreground transition-colors hover:text-foreground disabled:opacity-30"
                  >
                    <ArrowDown className="h-3 w-3" />
                  </button>
                  <button
                    type="button"
                    onClick={() => void drop(row)}
                    className="p-1 text-muted-foreground/70 transition-colors hover:text-destructive"
                    aria-label="Remove"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                </div>
              </div>
              {editingModel?.id === row.id && (
                <div className="mt-2 space-y-1.5 pl-8">
                  <div className="flex flex-wrap items-center gap-1.5">
                    <input
                      value={editingModel.value}
                      onChange={(e) =>
                        setEditingModel({ id: row.id, value: e.target.value.slice(0, 160) })
                      }
                      placeholder={t.modelOverridePh}
                      className="h-8 min-w-[200px] flex-1 rounded-md border border-border bg-card px-2.5 font-mono text-xs text-foreground outline-none focus:border-primary"
                    />
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => void saveEditedModel()}
                      className="inline-flex h-8 items-center gap-1 rounded-md bg-primary px-2.5 text-[11px] font-medium text-primary-foreground"
                    >
                      <Check className="h-3 w-3" /> {t.saveModel}
                    </button>
                  </div>
                  {(MODEL_PRESETS[row.provider.id]?.length ?? 0) > 0 && (
                    <div className="flex flex-wrap items-center gap-1">
                      <span className="text-[10px] text-muted-foreground">{t.presetLabel}</span>
                      {MODEL_PRESETS[row.provider.id]!.map((m) => (
                        <button
                          key={m}
                          type="button"
                          onClick={() => setEditingModel({ id: row.id, value: m })}
                          className="rounded border border-border bg-muted/50 px-1.5 py-0.5 font-mono text-[10px] text-foreground hover:border-primary"
                        >
                          {m}
                        </button>
                      ))}
                    </div>
                  )}
                </div>
              )}
              {openRec === `row:${row.id}` && (
                <div className="pl-8">
                  <RecPanel category={category} providerId={row.provider.id} lang={lang} />
                </div>
              )}
              {row.rank > 2 &&
                recommendationFor(category, row.provider.id, lang).level === "recommended" && (
                  <p className="mt-1 pl-8 text-[11px] text-emerald-500">{t.moveHint}</p>
                )}
              {row.cost === "paid" && (
                <div className="mt-2 flex flex-wrap items-center gap-2 pl-8">
                  <button
                    type="button"
                    onClick={() =>
                      void (
                        isAuthenticated
                          ? updateAccountKey({ data: { id: row.id, enabled: !row.enabled } })
                          : setProviderEnabled(row.provider.keyField, !row.enabled)
                      ).then(refresh)
                    }
                    className={`rounded-full border px-2.5 py-0.5 text-[11px] font-medium transition-colors ${
                      row.enabled
                        ? "border-emerald-500/50 bg-emerald-500/10 text-emerald-500"
                        : "border-border text-muted-foreground"
                    }`}
                  >
                    {row.enabled ? t.on : t.off}
                  </button>
                  <label className="flex items-center gap-1.5 text-[11px] text-muted-foreground">
                    {t.cap} $
                    <input
                      type="number"
                      min={0}
                      value={row.monthlyCapUsd}
                      onChange={(e) =>
                        void (
                          isAuthenticated
                            ? updateAccountKey({
                                data: { id: row.id, monthlyLimitUsd: Number(e.target.value) || 0 },
                              })
                            : setProviderCap(row.provider.keyField, Number(e.target.value) || 0)
                        ).then(refresh)
                      }
                      className="h-7 w-16 rounded-md border border-border bg-background px-2 text-xs text-foreground outline-none focus:border-primary"
                    />
                  </label>
                  <span className="text-[11px] text-muted-foreground">
                    ${row.spendUsd.toFixed(2)} · {t.capHint}
                  </span>
                </div>
              )}
            </li>
          ))}
        </ul>
      )}

      {mode ? (
        <div className="space-y-2 rounded-lg border border-border bg-background/60 p-3">
          <div className="flex items-center justify-between">
            <p className="text-xs font-semibold text-foreground">
              {mode === "free" ? t.addFree : mode === "paid" ? t.addPaid : t.addCustom}
            </p>
            <button
              type="button"
              onClick={() => setMode(null)}
              aria-label={t.cancel}
              className="text-muted-foreground transition-colors hover:text-foreground"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          </div>
          <p className="text-sm font-semibold">{info?.label} {provider === "gemini" && pickCopy(UX, lang).recommended}</p>

          <details open={provider !== "gemini" || undefined} className="space-y-3 text-sm"><summary className="cursor-pointer py-2 font-medium">{pickCopy(UX, lang).advanced}</summary>
          {mode !== "custom" && (
            <div className="grid gap-1.5 sm:grid-cols-2">
              {choices.map((p) => (
                <div
                  key={p.id}
                  role="button"
                  tabIndex={0}
                  onKeyDown={(e) => e.key === "Enter" && setProvider(p.id)}
                  onClick={() => setProvider(p.id)}
                  className={`cursor-pointer rounded-lg border p-2 text-left transition-colors ${
                    provider === p.id
                      ? "border-primary bg-primary/10"
                      : "border-border hover:border-primary/50"
                  }`}
                >
                  <span className="flex flex-wrap items-center gap-1.5">
                    <span className="text-xs font-medium text-foreground">{p.label}</span>
                    <RecBadge
                      category={category}
                      providerId={p.id}
                      lang={lang}
                      open={openRec === `choice:${p.id}`}
                      onToggle={() =>
                        setOpenRec(openRec === `choice:${p.id}` ? null : `choice:${p.id}`)
                      }
                    />
                  </span>
                  <span className="mt-0.5 block text-[11px] text-muted-foreground">{p.good}</span>
                  <span className="mt-0.5 block text-[11px] text-muted-foreground/80">
                    {recommendationFor(category, p.id, lang).reason}
                  </span>
                  {openRec === `choice:${p.id}` && (
                    <RecPanel category={category} providerId={p.id} lang={lang} />
                  )}
                </div>
              ))}
            </div>
          )}

          {mode !== "custom" && provider !== "elevenlabs" && (
            <div className="space-y-1.5">
              <input
                value={modelOverride}
                onChange={(e) => setModelOverride(e.target.value.slice(0, 160))}
                placeholder={t.modelOverridePh}
                className="h-9 w-full rounded-lg border border-border bg-background px-3 font-mono text-xs text-foreground outline-none focus:border-primary"
              />
              {(MODEL_PRESETS[provider]?.length ?? 0) > 0 && (
                <div className="flex flex-wrap items-center gap-1">
                  <span className="text-[10px] text-muted-foreground">{t.presetLabel}</span>
                  {MODEL_PRESETS[provider]!.map((m) => (
                    <button
                      key={m}
                      type="button"
                      onClick={() => setModelOverride(m)}
                      className="rounded border border-border bg-muted/40 px-1.5 py-0.5 font-mono text-[10px] text-foreground hover:border-primary"
                    >
                      {m}
                    </button>
                  ))}
                </div>
              )}
            </div>
          )}

          {mode === "custom" && (
            <div className="space-y-2">
              <div className="grid gap-2 sm:grid-cols-3">
                <input
                  value={custom.label}
                  onChange={(e) => setCustom({ ...custom, label: e.target.value.slice(0, 60) })}
                  placeholder={t.customName}
                  className="h-10 rounded-lg border border-border bg-background px-3 text-sm outline-none focus:border-primary"
                />
                <input
                  value={custom.endpoint}
                  onChange={(e) => setCustom({ ...custom, endpoint: e.target.value.slice(0, 300) })}
                  placeholder="https://api.example.com/v1"
                  className="h-10 rounded-lg border border-border bg-background px-3 text-sm outline-none focus:border-primary"
                />
                <input
                  value={custom.model}
                  onChange={(e) => setCustom({ ...custom, model: e.target.value.slice(0, 120) })}
                  placeholder={t.customModel}
                  className="h-10 rounded-lg border border-border bg-background px-3 font-mono text-sm outline-none focus:border-primary"
                />
              </div>
              <div className="flex flex-wrap items-center gap-1">
                <span className="text-[10px] text-muted-foreground">{t.presetLabel}</span>
                {MODEL_PRESETS.custom!.map((m) => (
                  <button
                    key={m}
                    type="button"
                    onClick={() => setCustom({ ...custom, model: m })}
                    className="rounded border border-border bg-muted/40 px-1.5 py-0.5 font-mono text-[10px] text-foreground hover:border-primary"
                  >
                    {m}
                  </button>
                ))}
              </div>
            </div>
          )}
          </details>

          <div className="flex gap-2">
            <input
              value={value}
              onChange={(e) => setValue(e.target.value)}
              placeholder={info?.placeholder || t.placeholder}
              autoComplete="off"
              className="h-10 flex-1 rounded-lg border border-border bg-background px-3 text-sm outline-none focus:border-primary"
            />
            <button
              type="button"
              onClick={() => void submit()}
              disabled={busy || !value.trim()}
              className="flex h-10 items-center gap-1.5 rounded-lg bg-foreground px-3.5 text-sm font-semibold text-background transition-opacity hover:opacity-90 disabled:opacity-40"
            >
              {busy ? <Loader2 className="h-4 w-4 animate-spin" /> : null}
              {busy ? t.testing : t.save}
            </button>
          </div>

          {info?.keyUrl && (
            <a
              href={info.keyUrl}
              target="_blank"
              rel="noreferrer"
              className="inline-flex items-center gap-1 text-xs font-medium text-primary hover:underline"
            >
              <ExternalLink className="h-3 w-3" /> {t.get}
            </a>
          )}
        </div>
      ) : (
        <div className="space-y-2">
            <button
              type="button"
              onClick={() => openMode("free")}
              className="inline-flex items-center gap-1.5 rounded-lg border border-emerald-500/40 bg-emerald-500/10 px-3 py-2 text-xs font-medium text-emerald-500 transition-colors hover:bg-emerald-500/20"
            >
              <Plus className="h-3.5 w-3.5" /> Gemini · {t.addFree} ({pickCopy(UX, lang).recommended})
            </button>
          <details className="space-y-3 text-sm"><summary className="cursor-pointer py-2 font-medium">{pickCopy(UX, lang).advanced}</summary>
          {/* Best partners for this creation type that are not saved yet. */}
          <div className="rounded-lg border border-emerald-500/30 bg-emerald-500/5 p-3">
            <p className="text-xs font-semibold text-foreground">{t.teamTitle}</p>
            {suggestions.length === 0 ? (
              <p className="mt-0.5 text-[11px] text-muted-foreground">{t.teamAllSet}</p>
            ) : (
              <>
                <p className="mt-0.5 text-[11px] text-muted-foreground">{t.teamSub}</p>
                <ul className="mt-2 space-y-1.5">
                  {suggestions.map((p) => (
                    <li key={p.id} className="flex items-center gap-2">
                      <span className="min-w-0 flex-1 break-words">
                        <span className="text-xs font-medium text-foreground">{p.label}</span>
                        <span
                          className={`ml-1.5 inline-block whitespace-nowrap rounded px-1 py-px text-[10px] font-semibold uppercase ${p.paid ? "bg-amber-500/15 text-amber-500" : "bg-emerald-500/15 text-emerald-500"}`}
                        >
                          {p.paid ? t.paidTag : t.freeTag}
                        </span>
                        <span className="mt-1 block text-[11px] text-muted-foreground">{p.good}</span>
                      </span>
                      <button
                        type="button"
                        onClick={() => {
                          setPendingTop(true);
                          openMode(p.paid ? "paid" : "free");
                          setProvider(p.id);
                        }}
                        className="inline-flex shrink-0 items-center gap-1 whitespace-nowrap rounded-lg border border-emerald-500/40 bg-emerald-500/10 px-2.5 py-1 text-[11px] font-medium text-emerald-500 transition-colors hover:bg-emerald-500/20"
                      >
                        <Plus className="h-3 w-3" /> {t.teamAdd}
                      </button>
                    </li>
                  ))}
                </ul>
              </>
            )}
          </div>
          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              onClick={() => openMode("paid")}
              className="inline-flex items-center gap-1.5 rounded-lg border border-amber-500/40 bg-amber-500/10 px-3 py-2 text-xs font-medium text-amber-500 transition-colors hover:bg-amber-500/20"
            >
              <Plus className="h-3.5 w-3.5" /> {t.addPaid}
            </button>
            <button
              type="button"
              onClick={() => {
                openMode("free");
                setProvider("openrouter");
              }}
              className="inline-flex items-center gap-1.5 rounded-lg border border-primary/40 bg-primary/10 px-3 py-2 text-xs font-medium text-primary transition-colors hover:bg-primary/20"
            >
              <Sparkles className="h-3.5 w-3.5" /> {t.addOpenRouter}
            </button>
            <button
              type="button"
              onClick={() => openMode("custom")}
              className="inline-flex items-center gap-1.5 rounded-lg border border-border px-3 py-2 text-xs font-medium text-foreground transition-colors hover:bg-accent"
            >
              <Wrench className="h-3.5 w-3.5" /> {t.addCustom}
            </button>
          </div>
          </details>
        </div>
      )}

      <p className="text-[11px] text-muted-foreground">{t.geminiNote}</p>
      <p className="text-[11px] text-muted-foreground">{t.ownKeys}</p>

      {rows.some((r) => r.provider.id === "gemini") && (
        <p className="flex items-center gap-1.5 text-[11px] text-emerald-500">
          <CheckCircle2 className="h-3.5 w-3.5" /> Gemini {t.working}
        </p>
      )}
    </div>
  );
}
