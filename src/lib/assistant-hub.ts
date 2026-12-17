export const ASSISTANT_HUB_THREAD_ID = "assistant:hub";
export const MAX_ASSISTANT_MINDS = 4;

export type AssistantMindItem = {
  mindId: string;
  name: string;
  kind: "project" | "persona" | "builtin";
};

export type AssistantProviderChoice = {
  id: string;
  provider: string;
  label: string;
  tail: string;
  model: string | null;
  endpointHost: string | null;
  costKind: string;
  status: string;
};

export const ASSISTANT_HUB_COPY = {
  en: {
    title: "Evermind Assistant",
    badge: "Hub · AI",
    pinnedSubtitle: "Chat with or without Minds, run tasks & manage chats",
    chatMode: "Chat",
    taskMode: "Autonomous Task",
    mindPickerLabel: "Minds in context",
    generalMode: "General Assistant (0 Minds)",
    pickMinds: "Attach Minds",
    clearMinds: "Use no Minds",
    mindLimitReached: "You can attach up to 4 Minds at once.",
    searchMindsPh: "Search your Minds…",
    noMindsFound: "No matching Minds",
    welcomeTitle: "Your central Evermind Assistant",
    welcomeBody:
      "Talk directly without a Mind, attach 1–4 Minds for multi-perspective answers, or switch to Autonomous Task mode to search your Vault and manage chats safely.",
    composerPh: "Ask anything, or attach Minds above…",
    send: "Send",
    sending: "Thinking…",
    clearChat: "Clear chat",
    clearConfirm: "Clear your Evermind Assistant chat messages?",
    clearedToast: "Chat cleared",
    signIn: "Sign in to open Evermind Assistant",
    addKeyHint: "Add an Assistant AI key in Settings to chat.",
    openKeys: "Open API keys",
    tryTasksBtn: "Switch to Autonomous Task mode",
    loading: "Loading assistant…",
    requestFailed: "Assistant request failed",
    attachedCount: (n: number) =>
      n === 0 ? "General (no Mind)" : `${n} Mind${n === 1 ? "" : "s"} active`,
    modelLabel: "Model",
    modelAuto: "Default AI (Auto)",
    modelOverridePh: "Override model ID…",
    manageKeys: "API Keys",
    noProvidersHint: "No AI key yet — configure one in API Manager.",
    kindLabel: {
      project: "Project",
      persona: "Persona",
      builtin: "Public",
    },
  },
  mn: {
    title: "Evermind Туслах",
    badge: "Төв · AI",
    pinnedSubtitle: "Mind-тай болон Mind-гүй ярилцах, даалгавар болон чат удирдах",
    chatMode: "Чат",
    taskMode: "Автоном Даалгавар",
    mindPickerLabel: "Оролцож буй Mind-ууд",
    generalMode: "Ерөнхий Туслах (0 Mind)",
    pickMinds: "Mind холбох",
    clearMinds: "Mind-гүй горим",
    mindLimitReached: "Нэг дор хамгийн ихдээ 4 Mind холбох боломжтой.",
    searchMindsPh: "Mind хайх…",
    noMindsFound: "Тохирох Mind алга",
    welcomeTitle: "Таны Evermind Төв Туслах",
    welcomeBody:
      "Mind сонгохгүйгээр шууд ярилцаж, 1–4 Mind зэрэг холбон олон өнцгөөс асууж, эсвэл Автоном Даалгавар горимоор Vault хайж чатуудаа аюулгүй удирдаарай.",
    composerPh: "Юу ч асуугаарай, эсвэл дээрээс Mind нэмнэ үү…",
    send: "Илгээх",
    sending: "Бодож байна…",
    clearChat: "Чат цэвэрлэх",
    clearConfirm: "Evermind Туслахын чат түүхийг цэвэрлэх үү?",
    clearedToast: "Чат цэвэрлэгдлээ",
    signIn: "Evermind Туслахыг нээхийн тулд нэвтэрнэ үү",
    addKeyHint: "Чатлахын тулд Тохиргооноос Assistant AI түлхүүр нэмнэ үү.",
    openKeys: "API түлхүүр нээх",
    tryTasksBtn: "Автоном Даалгавар горим руу шилжих",
    loading: "Туслахыг ачаалж байна…",
    requestFailed: "Туслахын хүсэлт амжилтгүй боллоо",
    attachedCount: (n: number) => (n === 0 ? "Ерөнхий (Mind-гүй)" : `${n} Mind идэвхтэй`),
    modelLabel: "Загвар",
    modelAuto: "Үндсэн AI (Авто)",
    modelOverridePh: "Загварын ID солих…",
    manageKeys: "AI Түлхүүр",
    noProvidersHint: "AI түлхүүр алга — API удирдлагаас нэмнэ үү.",
    kindLabel: {
      project: "Төсөл",
      persona: "Персонаж",
      builtin: "Нийтийн",
    },
  },
  ko: {
    title: "Evermind 어시스턴트",
    badge: "허브 · AI",
    pinnedSubtitle: "마인드 없이 또는 여러 마인드와 대화하고 채팅/작업을 관리하세요",
    chatMode: "채팅",
    taskMode: "자율 작업",
    mindPickerLabel: "컨텍스트 마인드",
    generalMode: "일반 어시스턴트 (0 마인드)",
    pickMinds: "마인드 연결",
    clearMinds: "마인드 해제",
    mindLimitReached: "한 번에 최대 4개의 마인드만 연결할 수 있습니다.",
    searchMindsPh: "마인드 검색…",
    noMindsFound: "일치하는 마인드 없음",
    welcomeTitle: "중앙 Evermind 어시스턴트",
    welcomeBody:
      "마인드 없이 바로 질문하거나, 1~4개의 마인드를 연결해 다각도 답변을 얻고, 자율 작업 모드로 볼트 검색과 채팅 관리를 안전하게 실행하세요.",
    composerPh: "무엇이든 물어보거나 위에서 마인드를 선택하세요…",
    send: "보내기",
    sending: "생각 중…",
    clearChat: "대화 비우기",
    clearConfirm: "Evermind 어시스턴트 대화 기록을 비울까요?",
    clearedToast: "대화가 비워졌습니다",
    signIn: "Evermind 어시스턴트를 열려면 로그인하세요",
    addKeyHint: "채팅하려면 설정에서 어시스턴트 AI 키를 추가하세요.",
    openKeys: "API 키 열기",
    tryTasksBtn: "자율 작업 모드로 전환",
    loading: "어시스턴트를 불러오는 중…",
    requestFailed: "어시스턴트 요청에 실패했습니다",
    attachedCount: (n: number) => (n === 0 ? "일반 (마인드 없음)" : `마인드 ${n}개 활성`),
    modelLabel: "모델",
    modelAuto: "기본 AI (자동)",
    modelOverridePh: "모델 ID 직접 입력…",
    manageKeys: "API 키",
    noProvidersHint: "아직 AI 키가 없습니다 — API 관리에서 추가하세요.",
    kindLabel: {
      project: "프로젝트",
      persona: "페르소나",
      builtin: "공개",
    },
  },
} as const;

export function toggleSelectedMindId(
  current: string[],
  mindId: string,
  max = MAX_ASSISTANT_MINDS,
): { next: string[]; limitReached: boolean } {
  if (current.includes(mindId)) {
    return { next: current.filter((id) => id !== mindId), limitReached: false };
  }
  if (current.length >= max) {
    return { next: current, limitReached: true };
  }
  return { next: [...current, mindId], limitReached: false };
}

export function filterAssistantMinds(
  minds: readonly AssistantMindItem[],
  query: string,
): AssistantMindItem[] {
  const q = query.trim().toLowerCase();
  if (!q) return [...minds];
  return minds.filter((m) => m.name.toLowerCase().includes(q));
}

export function formatProviderLabel(p: AssistantProviderChoice): string {
  const name = p.label || p.provider;
  const model = p.model ? ` · ${p.model}` : "";
  const host = p.provider === "custom" && p.endpointHost ? ` @ ${p.endpointHost}` : "";
  return `${name}${model}${host} (••••${p.tail})`;
}
