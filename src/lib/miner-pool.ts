/**
 * The AI pool that powers step 3 of the creator flow.
 *
 * Every AI declares what it can perceive (`senses`): text, image, audio, video.
 * Each of the four creation types offers its own pool of exactly 8 options —
 * 3 free, 4 paid, 1 manual (add your own) — containing only AIs whose senses
 * can do that job. Text-only AIs never appear for Robot Brain, so an
 * impossible job cannot be started.
 *
 * Mining always runs in two stages: a sight-and-sound pass on the creator's
 * Gemini key, then an understanding pass by the AI the
 * creator picked — or, in team mode, by 2–3 thinking AIs whose answers are
 * merged. Keys stay on the device, inside the per-account engine stack.
 */
import { idbGet, idbSet, STORES } from "./store";
import { getBrowserMiningKeys } from "./browser-mining-keys.functions";
import { getUserAiKeyStatus, saveUserAiKey } from "./user-ai-keys.functions";
import { findProviderInfo, type ProviderId } from "./key-manager";
import { scopedKey, whenScopeReady } from "./user-scope";
import { isServerBusyStatus } from "./retry";

export type Sense = "text" | "image" | "audio" | "video";
export type MinerPrice = "free" | "paid" | "manual";

export type MinerId =
  | "gemini"
  | "claude"
  | "chatgpt"
  | "kimi"
  | "groq"
  | "mistral"
  | "openrouter"
  | "whisper-groq"
  | "custom";

/** A model reachable through one provider key (OpenRouter routes many). */
export type RoutedModel = {
  id: string;
  label: string;
  free: boolean;
  /** One line: what this model is good for. */
  what: string;
};

export type MinerOption = {
  id: MinerId;
  label: string;
  note: string;
  /** What this AI can perceive. */
  senses: Sense[];
  /** Free, paid, or the manual "add your own AI" slot. */
  price: MinerPrice;
  /** Engine-stack key field. Empty means no key is required. */
  keyField: string;
  keyPlaceholder: string;
  /** Where the creator gets an API key. */
  keyUrl: string;
  /** Plain-language steps to obtain the key. */
  guidance: string;
  /** What this AI can mine — shown in the "What you can mine" panel. */
  capability: string;
  /** Honest trade-off of this AI. */
  downside: string;
  /** Per-AI source limits, shown in the "What you can mine" panel. */
  limits: { youtube: string; files: string; langs: string };
  /** OpenAI-compatible base URL used for the key test (empty = provider-specific). */
  baseUrl: string;
  /** Cheap model used for the key test. */
  testModel: string;
  /** Models this one key can route to. Present only for OpenRouter. */
  models?: RoutedModel[];
};

export const MINERS: MinerOption[] = [
  {
    id: "gemini",
    label: "Gemini",
    note: "Required · reads video natively · free tier available",
    senses: ["text", "image", "audio", "video"],
    price: "free",
    keyField: "GEMINI_API_KEY",
    keyPlaceholder: "AIza...",
    keyUrl: "https://aistudio.google.com/apikey",
    guidance:
      "Required. Create a free key in Google AI Studio. Google sign-in alone does not grant Gemini API access. A paid Google project raises limits but is never required by Evermind.",
    capability:
      "Mines video natively: subtitles with timestamps, faces, emotions, voice prints, topics, story beats — the only engine that sees the footage itself.",
    downside: "Free tier has a daily quota; long queues of videos may pause until the quota resets.",
    limits: {
      youtube: "YouTube: public links only. Free tier: up to 8 hours total per day.",
      files: "Google Drive / file upload: MP4 or MOV, max 2GB — the video itself is read.",
      langs: "Languages: native recognition for English, Mongolian and all global languages.",
    },
    baseUrl: "",
    testModel: "gemini-3.1-flash-lite",
  },
  {
    id: "groq",
    label: "Groq",
    note: "Fastest · generous free tier",
    senses: ["text"],
    price: "free",
    keyField: "GROQ_API_KEY",
    keyPlaceholder: "gsk_...",
    keyUrl: "https://console.groq.com/keys",
    guidance: "console.groq.com → API Keys → Create API Key. Completely free tier with high daily limits.",
    capability: "Thinks over the extracted material at extreme speed — topics, story and beliefs come back in seconds. Free tier rivals Gemini.",
    downside: "Cannot see or hear — it reasons over the transcript and emotion notes the built-in engine extracts. Shorter context than Kimi or Claude.",
    limits: {
      youtube: "YouTube: short and medium videos — very fast, from the transcript.",
      files: "File upload: not supported — text only, no video or 2GB uploads.",
      langs: "Languages: good on English; weaker on Mongolian than Gemini.",
    },
    baseUrl: "https://api.groq.com/openai/v1",
    testModel: "llama-3.3-70b-versatile",
  },
  {
    id: "mistral",
    label: "Mistral AI",
    note: "Free experiment tier · European",
    senses: ["text", "audio"],
    price: "free",
    keyField: "MISTRAL_API_KEY",
    keyPlaceholder: "...",
    keyUrl: "https://console.mistral.ai/api-keys",
    guidance: "console.mistral.ai → API keys → Create new key. The free Experiment tier works for mining.",
    capability: "Thinks over transcripts for free: topics, story and style. Strong multilingual understanding (great for mixed-language videos) and Voxtral audio models.",
    downside: "Cannot see video or faces. Free tier rate limits are modest.",
    limits: {
      youtube: "YouTube: medium-length videos, from the transcript, on the free tier.",
      files: "File upload: not supported — text and audio only, no 2GB video reading.",
      langs: "Languages: strong multilingual, including mixed-language videos.",
    },
    baseUrl: "https://api.mistral.ai/v1",
    testModel: "mistral-small-latest",
  },
  {
    id: "chatgpt",
    label: "ChatGPT",
    note: "OpenAI · reliable extraction",
    senses: ["text", "image", "audio"],
    price: "paid",
    keyField: "OPENAI_API_KEY",
    keyPlaceholder: "sk-...",
    keyUrl: "https://platform.openai.com/api-keys",
    guidance: "platform.openai.com → API keys → Create new secret key. Requires a paid OpenAI balance.",
    capability: "Thinks over transcripts, audio and images: subtitles, topics, story summaries and speaking style with very reliable structure.",
    downside: "Reads video frames only as images — continuous movement and long footage still come from the built-in engine. No free tier.",
    limits: {
      youtube: "YouTube: any length — mined from the transcript, not the picture.",
      files: "File upload: audio and image understanding; full video reading via the built-in engine.",
      langs: "Languages: excellent across English, Mongolian and all global languages.",
    },
    baseUrl: "https://api.openai.com/v1",
    testModel: "gpt-4o-mini",
  },
  {
    id: "claude",
    label: "Claude",
    note: "Anthropic · deepest reasoning",
    senses: ["text", "image"],
    price: "paid",
    keyField: "ANTHROPIC_API_KEY",
    keyPlaceholder: "sk-ant-...",
    keyUrl: "https://console.anthropic.com/settings/keys",
    guidance: "console.anthropic.com → Settings → API Keys → Create Key. Requires prepaid Anthropic credits.",
    capability: "Best reasoning over transcripts and frames: nuanced beliefs, tone and story analysis, very long videos.",
    downside: "No audio or continuous video reading — works from transcripts and key frames. No free tier.",
    limits: {
      youtube: "YouTube: very long videos and full podcasts, from the transcript.",
      files: "File upload: transcript and frame analysis, no 2GB video reading.",
      langs: "Languages: strong across English, Mongolian and all global languages.",
    },
    baseUrl: "https://api.anthropic.com",
    testModel: "claude-3-5-haiku-latest",
  },
  {
    id: "kimi",
    label: "Kimi",
    note: "Moonshot · very long context",
    senses: ["text"],
    price: "paid",
    keyField: "MOONSHOT_API_KEY",
    keyPlaceholder: "sk-...",
    keyUrl: "https://platform.moonshot.ai/console/api-keys",
    guidance: "platform.moonshot.ai → API Keys → Create. New accounts get free starter credit.",
    capability: "Thinks over extremely long transcripts in one pass — whole podcasts and 2-hour videos without losing context.",
    downside: "Cannot see or hear — transcript text only.",
    limits: {
      youtube: "YouTube: up to full 2-hour podcasts in a single pass, from the transcript.",
      files: "File upload: not supported — transcript only, no video file reading.",
      langs: "Languages: strong Chinese and English; good on Mongolian and other languages.",
    },
    baseUrl: "https://api.moonshot.ai/v1",
    testModel: "kimi-k2-0711-preview",
  },
  {
    // One key, many models. Qwen-VL and Llama Vision are models inside this
    // card — never separate tiles, because they use this exact same key.
    id: "openrouter",
    label: "OpenRouter",
    note: "One key · pick the model inside",
    senses: ["text", "image", "audio"],
    price: "free",
    keyField: "OPENROUTER_API_KEY",
    keyPlaceholder: "sk-or-...",
    keyUrl: "https://openrouter.ai/keys",
    guidance:
      "openrouter.ai → Keys → Create Key. One key covers every model below. Models marked free cost nothing; a paid model only charges your own OpenRouter balance, and only if you pick it here.",
    capability:
      "One key, several brains: free text models, free still-frame vision (Qwen-VL, Llama Vision) and paid audio understanding — switchable later without adding another key.",
    downside:
      "Free models can be busy at peak times. Vision here reads still frames extracted by Gemini, not continuous video.",
    limits: {
      youtube: "YouTube: length depends on the model you route to, from the transcript and key frames.",
      files: "File upload: depends on the routed model — text, image or audio.",
      langs: "Languages: depends on the model; most handle global languages.",
    },
    baseUrl: "https://openrouter.ai/api/v1",
    testModel: "meta-llama/llama-3.3-70b-instruct:free",
    models: [
      {
        id: "meta-llama/llama-3.3-70b-instruct:free",
        label: "Llama 3.3 (text)",
        free: true,
        what: "Free thinking over transcripts — the safe default.",
      },
      {
        id: "qwen/qwen2.5-vl-72b-instruct:free",
        label: "Qwen-VL (still frames)",
        free: true,
        what: "Free, experimental: objects and scene layout in frames Gemini extracts.",
      },
      {
        id: "meta-llama/llama-3.2-11b-vision-instruct:free",
        label: "Llama Vision (still frames)",
        free: true,
        what: "Free, experimental: objects and visible actions in extracted frames.",
      },
      {
        id: "qwen/qwen2-audio-7b-instruct",
        label: "Qwen Audio",
        free: false,
        what: "Paid: tone, pacing and speaker emotion in the voice itself.",
      },
    ],
  },
  {
    id: "whisper-groq",
    label: "Groq Whisper",
    note: "Free speech recognition",
    senses: ["text", "audio"],
    price: "free",
    keyField: "GROQ_API_KEY",
    keyPlaceholder: "gsk_...",
    keyUrl: "https://console.groq.com/keys",
    guidance: "console.groq.com → API Keys → Create API Key. Whisper transcription on Groq is free and extremely fast.",
    capability: "Hears audio for free: fast Whisper speech recognition and voice-segment analysis for Voice Calling Agents.",
    downside: "Transcription only — it does not create a live two-way voice call or analyze video.",
    limits: {
      youtube: "YouTube: audio track transcription at high speed.",
      files: "File upload: audio understanding; no video file reading.",
      langs: "Languages: Whisper supports 90+ languages including Mongolian.",
    },
    baseUrl: "https://api.groq.com/openai/v1",
    testModel: "llama-3.1-8b-instant",
  },
  {
    id: "custom",
    label: "Add my own AI",
    note: "Any OpenAI-compatible endpoint",
    senses: ["text"],
    price: "manual",
    keyField: "CUSTOM_AI_API_KEY",
    keyPlaceholder: "your key",
    keyUrl: "",
    guidance: "Point at any OpenAI-compatible endpoint — your own server, Ollama (http://localhost:11434/v1), a company gateway. Enter its key and model name below, and tick what it can perceive.",
    capability: "Whatever your endpoint can do — Evermind sends the material your AI can perceive and your model mines it.",
    downside: "Video, face, audio or emotion reading only if your endpoint supports it. You manage its costs and uptime.",
    limits: {
      youtube: "YouTube: whatever your endpoint accepts — Evermind sends the transcript.",
      files: "File upload: only if your own endpoint supports it.",
      langs: "Languages: whatever your model supports.",
    },
    baseUrl: "",
    testModel: "",
  },
];

/**
 * The pool of exactly 8 options per creation type: 3 free, 4 paid, 1 manual.
 * Only AIs whose senses can do the job are listed — text-only AIs never
 * appear for Robot Brain, so an impossible job cannot be started.
 */
const CATEGORY_POOLS: Record<string, MinerId[]> = {
  knowledge: ["groq", "mistral", "chatgpt", "claude", "kimi", "openrouter", "custom"],
  sales: ["groq", "mistral", "chatgpt", "claude", "kimi", "openrouter", "custom"],
  robot: ["openrouter", "chatgpt", "claude", "custom"],
  voice: ["whisper-groq", "mistral", "openrouter", "chatgpt", "custom"],
  // Gameplay must be SEEN: skills, tactics and movement come from the picture,
  // so only AIs with eyes appear — same shape as the Robot Brain pool.
  gaming: ["openrouter", "chatgpt", "claude", "custom"],
};

/** Which senses a creation type needs from its AIs. */
const CATEGORY_SENSES: Record<string, Sense[]> = {
  knowledge: ["text"],
  sales: ["text", "image"],
  robot: ["video"],
  voice: ["audio"],
  gaming: ["video"],
};

/** The 8-option pool for a creation type, ordered free → paid → manual. */
export function minersForCategory(category: string): MinerOption[] {
  const ids = CATEGORY_POOLS[category] ?? CATEGORY_POOLS["knowledge"]!;
  return ids.map((id) => MINERS.find((m) => m.id === id)!).filter(Boolean);
}

/**
 * Which optional AI actually helps for each creation type, and why — in one
 * line. Gemini is always the required video engine and is not listed here.
 */
export const RECOMMENDED: Record<string, { id: MinerId; why: string }[]> = {
  knowledge: [{ id: "groq", why: "Free and fastest for reading transcripts" }],
  sales: [{ id: "chatgpt", why: "Most reliable structure for offers and product shots" }],
  gaming: [{ id: "claude", why: "Best at tactics and decisions from what Gemini sees" }],
  voice: [{ id: "whisper-groq", why: "Free, accurate speech and timing" }],
  robot: [{ id: "claude", why: "Strongest spatial reasoning over Gemini's frames" }],
};

export function recommendedFor(category: string): { id: MinerId; why: string }[] {
  return RECOMMENDED[category] ?? RECOMMENDED["knowledge"]!;
}

/** Senses the active creation type needs (used for the panel and manual AIs). */
export function sensesForCategory(category: string): Sense[] {
  return CATEGORY_SENSES[category] ?? ["text"];
}

/** Team mode (2–3 thinking AIs) is offered for reasoning-heavy types. */
export function isTeamEligible(category: string): boolean {
  return category === "knowledge" || category === "sales" || category === "gaming";
}

/** OpenAI-compatible bases for direct browser key tests. */
const TEST_BASES: Partial<Record<MinerId, string>> = Object.fromEntries(
  MINERS.filter((m) => m.baseUrl).map((m) => [m.id, m.baseUrl]),
);

/**
 * Minimal connectivity test: one tiny chat completion. Throws a readable error
 * when the key is rejected or the endpoint is unreachable.
 */
export async function testMinerKey(choice: MinerChoice, apiKey: string): Promise<void> {
  const key = apiKey.trim();
  if (!key) throw new Error("Add the API key first.");
  const opt = findMiner(choice.id);

  if (choice.id === "claude") {
    const res = await fetch("https://api.anthropic.com/v1/messages", {
      method: "POST",
      signal: AbortSignal.timeout(20_000),
      headers: {
        "Content-Type": "application/json",
        "x-api-key": key,
        "anthropic-version": "2026-10-21",
        "anthropic-dangerous-direct-browser-access": "true",
      },
      body: JSON.stringify({
        model: "claude-sonnet-4-6",
        max_tokens: 8,
        messages: [{ role: "user", content: "Reply with exactly: ok" }],
      }),
    });
    if (!res.ok) {
      let errType = "";
      let errMsg = "";
      try {
        const parsed = (await res.json()) as { error?: { type?: string; message?: string } };
        errType = parsed.error?.type ?? "";
        errMsg = (parsed.error?.message ?? "").replaceAll(key, "[redacted]").slice(0, 160);
      } catch {
        /* ignore non-JSON body */
      }
      const suffix = errType ? ` (${errType})` : "";
      throw new Error(
        res.status === 401 || res.status === 403
          ? `Claude rejected this key (HTTP ${res.status}${suffix}). ${errMsg || "Check the key type and try again."}`
          : `Claude test failed (HTTP ${res.status}${suffix}). ${errMsg}`,
      );
    }
    return;
  }

  if (choice.id === "gemini") {
    const call = () => fetch(
      `https://generativelanguage.googleapis.com/v1/models/gemini-3.1-flash-lite:generateContent`,
      {
        method: "POST",
        headers: { "Content-Type": "application/json", "x-goog-api-key": key },
        body: JSON.stringify({ contents: [{ role: "user", parts: [{ text: "Reply with exactly: ok" }] }] }),
      },
    );
    // 5xx: Google is busy, not the key — retry the same key (1s, 2s) first.
    let res = await call();
    for (let i = 0; i < 2 && isServerBusyStatus(res.status); i++) {
      await new Promise((r) => setTimeout(r, 1000 * 2 ** i));
      res = await call();
    }
    if (!res.ok) {
      const raw = (await res.text().catch(() => "")).slice(0, 300);
      let upstream = raw;
      try { upstream = (JSON.parse(raw) as { error?: { message?: string } }).error?.message ?? raw; } catch { /* raw */ }
      throw new Error(
        res.status === 403 || (res.status === 400 && /api key|key not valid/i.test(upstream))
          ? "Gemini rejected this key. Check it and try again."
          : res.status === 429
            ? "Gemini limit reached for now (HTTP 429). The key is fine — try again shortly."
            : `Gemini test failed (HTTP ${res.status}) — ${upstream || "no details"}`,
      );
    }
    return;
  }

  if (choice.id === "custom") {
    const base = choice.custom.endpoint.trim().replace(/\/+$/, "");
    if (!base) throw new Error("Enter the endpoint URL first.");
    const res = await fetch(`${base}/chat/completions`, {
      method: "POST",
      headers: { "Content-Type": "application/json", Authorization: `Bearer ${key}` },
      body: JSON.stringify({
        model: choice.custom.model.trim() || "gpt-4o-mini",
        max_tokens: 8,
        messages: [{ role: "user", content: "Reply with exactly: ok" }],
      }),
    });
    if (!res.ok) {
      throw new Error(
        res.status === 401 || res.status === 403
          ? "The endpoint rejected this key. Check it and try again."
          : `Endpoint test failed (HTTP ${res.status}). Check the URL and model name.`,
      );
    }
    return;
  }

  // Every other provider exposes an OpenAI-compatible chat endpoint.
  const base = TEST_BASES[choice.id];
  if (!base || !opt) throw new Error("This AI does not need a key.");
  const res = await fetch(`${base}/chat/completions`, {
    method: "POST",
    headers: { "Content-Type": "application/json", Authorization: `Bearer ${key}` },
    body: JSON.stringify({
      model: opt.testModel,
      max_tokens: 8,
      messages: [{ role: "user", content: "Reply with exactly: ok" }],
    }),
  });
  if (!res.ok) {
    const detail = (await res.text().catch(() => "")).slice(0, 200);
    throw new Error(
      res.status === 401 || res.status === 403
        ? `${opt.label} rejected this key (HTTP ${res.status}). Check it and try again.`
        : `${opt.label} test failed (HTTP ${res.status}). ${detail}`,
    );
  }
}

export type CustomMiner = { label: string; endpoint: string; model: string; senses: Sense[] };

export type MinerChoice = {
  id: MinerId;
  custom: CustomMiner;
  /** Team mode: 2–3 thinking AIs whose answers are merged (knowledge/sales). */
  team: MinerId[];
};

export const DEFAULT_MINER: MinerChoice = {
  id: "gemini",
  custom: { label: "", endpoint: "", model: "", senses: ["text"] },
  team: [],
};

const MINER_KEY = () => scopedKey("miner-choice");

export function findMiner(id: string | undefined): MinerOption | undefined {
  return MINERS.find((m) => m.id === id);
}

const VALID_SENSES = new Set<Sense>(["text", "image", "audio", "video"]);

export async function loadMinerChoice(): Promise<MinerChoice> {
  await whenScopeReady();
  // Read this account's choice only — never the signed-out one, which would
  // leak a previous person's setup to the next account on the same browser.
  const raw = await idbGet<unknown>(STORES.SETTINGS, MINER_KEY());

  if (typeof raw !== "object" || raw === null) return DEFAULT_MINER;
  const v = raw as Record<string, unknown>;
  const c = (v['custom'] ?? {}) as Record<string, unknown>;
  const senses = Array.isArray(c['senses'])
    ? (c['senses'].filter((s): s is Sense => VALID_SENSES.has(s as Sense)) as Sense[])
    : ["text" as Sense];
  const team = Array.isArray(v['team'])
    ? (v['team'].filter((id): id is MinerId => typeof id === "string" && !!findMiner(id)) as MinerId[]).slice(0, 3)
    : [];
  return {
    id: findMiner(typeof v['id'] === "string" ? v['id'] : "")?.id ?? "gemini",
    custom: {
      label: typeof c['label'] === "string" ? c['label'] : "",
      endpoint: typeof c['endpoint'] === "string" ? c['endpoint'] : "",
      model: typeof c['model'] === "string" ? c['model'] : "",
      senses: senses.length ? senses : ["text"],
    },
    team,
  };
}

export async function saveMinerChoice(choice: MinerChoice): Promise<void> {
  await whenScopeReady();
  await idbSet(STORES.SETTINGS, MINER_KEY(), choice);
}

/** Key already stored for this miner, or "" when the creator still has to add one. */
export async function existingKeyFor(id: MinerId): Promise<string> {
  const field = findMiner(id)?.keyField;
  if (!field) return "";
  // Only the canonical mining lanes may supply a browser video key.
  if (field === "GEMINI_API_KEY") return (await getBrowserMiningKeys())[0]?.value ?? "";
  return "";
}

/** Saves to the same account key manager used by server jobs. */
export async function storeKeyFor(id: MinerId, value: string): Promise<void> {
  const provider = id === "claude" ? "anthropic" : id === "chatgpt" ? "openai"
    : id === "kimi" ? "moonshot" : id === "whisper-groq" ? "groq" : id;
  await saveUserAiKey({ data: { provider, apiKey: value.trim() } });
}

/** Readiness is metadata only: no device-stack credential fallback. */
export async function minerReadiness(choice?: MinerChoice): Promise<Record<MinerId, boolean>> {
  const rows = await getUserAiKeyStatus();
  const lanes = await getBrowserMiningKeys();
  const now = new Date().toISOString();
  const ready = {} as Record<MinerId, boolean>;
  for (const miner of MINERS) {
    ready[miner.id] = miner.id === "gemini" ? lanes.length > 0 : rows.some((row) =>
      findProviderInfo(row.provider as ProviderId)?.keyField === miner.keyField && row.enabled &&
      row.status !== "invalid" && (!row.cooldownUntil || row.cooldownUntil <= now));
    if (miner.id === "custom") ready[miner.id] = ready[miner.id] && !!choice?.custom.endpoint.trim() && !!choice?.custom.model.trim();
  }
  return ready;
}

/**
 * What the picked AI (plus team) can perceive on its own, and what the
 * built-in engine still has to supply.
 *
 * Used to stop paying twice for the same work: a sense the picked AI already
 * covers is never re-requested from another AI, and when the pick covers
 * everything the second thinking pass is skipped entirely.
 */
export type SensePlan = {
  /** Senses the picked AI handles itself. */
  covers: Sense[];
  /** Senses the built-in Evermind engine has to fill in. */
  gaps: Sense[];
  /** True when nothing else has to run after the picked AI. */
  selfSufficient: boolean;
};

export function sensePlan(choice: MinerChoice, category = "knowledge"): SensePlan {
  const opt = findMiner(choice.id);
  const senses = choice.id === "custom" ? choice.custom.senses : (opt?.senses ?? ["text"]);
  const needed = CATEGORY_SENSES[category] ?? ["text"];
  const covers = needed.filter((s) => senses.includes(s));
  const gaps = needed.filter((s) => !senses.includes(s));
  // The built-in engine is Gemini: picking Gemini means one engine does it all.
  const selfSufficient = gaps.length === 0 && choice.id === "gemini";
  return { covers, gaps, selfSufficient };
}

/**
 * Plain-language coaching for the picked AI: what it cannot do on its own,
 * what Evermind already covers for free, and what else is worth turning on.
 */
export function companionHint(
  choice: MinerChoice,
  category = "knowledge",
): { title: string; body: string; tone: "ok" | "info" | "warn" } {
  const opt = findMiner(choice.id);
  const label = choice.id === "custom" ? choice.custom.label || "your AI" : (opt?.label ?? "This AI");
  const plan = sensePlan(choice, category);

  if (plan.selfSufficient) {
    return {
      title: "Nothing else to turn on",
      body: `${label} watches and listens to the video by itself. No second AI is called, so no extra key or quota is spent.`,
      tone: "ok",
    };
  }
  if (plan.gaps.length === 0) {
    return {
      title: "Ready as it is",
      body: `${label} covers everything this creation type needs. Your Gemini key supplies any video material ${label} cannot reach.`,
      tone: "ok",
    };
  }
  const eyes = plan.gaps.includes("video") || plan.gaps.includes("image");
  const ears = plan.gaps.includes("audio");
  const missing = [eyes ? "see the picture" : "", ears ? "hear the voice" : ""].filter(Boolean).join(" or ");
  return {
    title: `${label} cannot ${missing || "perceive the footage"} — and that is already handled`,
    body:
      `Gemini watches and listens once using your key, then hands ${label} the transcript, faces and emotion notes to think over. ` +
      `You do not need to turn on another AI or add a second key. ` +
      (category === "robot"
        ? "For a Robot Brain, pick a vision AI (Gemini, Qwen-VL, ChatGPT or Claude) so trajectories and grasps come from an AI that truly sees."
        : "Want deeper coverage? Turn on AI team and add one more thinker — it costs that AI's own quota, nothing more."),
    tone: eyes && category === "robot" ? "warn" : "info",
  };
}
