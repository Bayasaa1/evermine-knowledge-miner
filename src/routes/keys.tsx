import { UX } from "@/lib/ux-copy";
import { createFileRoute } from "@tanstack/react-router";
import { KeyRound, Wallet } from "lucide-react";

import { AiKeysCard } from "@/components/ai-keys-card";
import { AiRolesCard } from "@/components/ai-roles-card";
import { TokenHistory } from "@/components/token-history";
import { TokenUsagePanel } from "@/components/token-usage-panel";
import { pickCopy, useLang } from "@/lib/i18n";

const copy = {
  en: {
    title: "API Manager",
    hint: "Your own AI keys live here. Add one, test it, remove it, and see what it uses.",
    keys: "Your keys",
    keysHint: "Add a key, test it, or remove one. Free keys need no card.",
    roles: "Who runs what",
    rolesHint: "Choose which key does the translating, mining, chatting, voice and more.",
    usage: "Tokens and cost",
    usageHint: "How much you used today, what is left free, and when it refills.",
    guide: "What $10 actually gets you",
    guideRows: [
      ["Gemini (paid)", "60–70 hours of video mining, or thousands of chat replies"],
      [
        "OpenRouter (1 key, all models)",
        "Free models ($0) or pay-as-you-go GPT, Claude, Gemini & DeepSeek",
      ],
      ["DeepSeek", "Lively chat + translation + Core Brain — months of normal use"],
      ["OpenAI (GPT-4o mini)", "The most reliable — never stalls, slightly pricier"],
      ["Claude", "Best writing quality, but $10 runs out the fastest"],
      ["Custom OpenAI-Compatible", "Any public HTTPS vLLM, LiteLLM, Gateway, or compatible API"],
      ["ElevenLabs", "Real voice cloning — roughly 60–70 minutes of speech"],
    ],
    guideNote:
      "Free keys (Gemini free tier) cover light use. Dead keys with errors can be removed below — they are never used automatically.",
  },
  mn: {
    title: "API удирдлага",
    hint: "Таны өөрийн AI түлхүүрүүд энд байна. Нэмэх, шалгах, устгах, зарцуулалтаа харах.",
    keys: "Таны түлхүүрүүд",
    keysHint: "Түлхүүр нэмэх, шалгах, устгах. Үнэгүй түлхүүрт карт хэрэггүй.",
    roles: "Хэн юу ажиллуулах вэ",
    rolesHint: "Орчуулга, олборлолт, чат, дуу зэргийг аль түлхүүр ажиллуулахыг сонго.",
    usage: "Токен ба зардал",
    usageHint: "Өнөөдөр хэр зарцуулсан, үнэгүй хэр үлдсэн, хэзээ шинэчлэгдэх.",
    guide: "$10-аар юу амжуулах вэ",
    guideRows: [
      ["Gemini (төлбөртэй)", "60–70 цагийн видео олборлолт, эсвэл мянга мянган чат хариу"],
      [
        "OpenRouter (1 түлхүүрээр бүх загвар)",
        "Үнэгүй загвар ($0) эсвэл GPT, Claude, Gemini, DeepSeek бүгд",
      ],
      ["DeepSeek", "Амьд чат + орчуулга + Core Brain — хэвийн хэрэглээнд хэдэн сар"],
      ["OpenAI (GPT-4o mini)", "Хамгийн найдвартай — хэзээ ч гацдаггүй, бага зэрэг үнэтэй"],
      ["Claude", "Хамгийн сайн бичвэр, гэхдээ $10 хамгийн хурдан дуусна"],
      ["Өөрийн OpenAI-нийцтэй API", "Дурын нийтийн HTTPS vLLM, LiteLLM болон бусад эх сурвалж"],
      ["ElevenLabs", "Жинхэнэ дуу хуулбар — ойролцоогоор 60–70 минутын яриа"],
    ],
    guideNote:
      "Үнэгүй түлхүүр (Gemini free tier) хөнгөн хэрэглээг хангана. Алдаа заасан түлхүүрүүдийг доороос устгаж болно — тэдгээр хэзээ ч автоматаар ашиглагдахгүй.",
  },
  ko: {
    title: "API 관리",
    hint: "내 AI 키를 여기서 관리합니다. 추가, 테스트, 삭제, 사용량 확인.",
    keys: "내 키",
    keysHint: "키를 추가하거나 테스트하거나 삭제하세요. 무료 키는 카드가 필요 없습니다.",
    roles: "누가 무엇을 실행할까요",
    rolesHint: "번역, 마이닝, 채팅, 음성을 어떤 키가 맡을지 고르세요.",
    usage: "토큰과 비용",
    usageHint: "오늘 사용량, 남은 무료 한도, 초기화 시각.",
    guide: "$10로 실제로 할 수 있는 것",
    guideRows: [
      ["Gemini (유료)", "60–70시간 영상 마이닝, 또는 수천 개의 채팅 답변"],
      [
        "OpenRouter (키 하나로 모든 모델)",
        "무료 모델($0)부터 GPT, Claude, Gemini, DeepSeek까지 모두 사용",
      ],
      ["DeepSeek", "생생한 채팅 + 번역 + Core Brain — 일반 사용으로 몇 달"],
      ["OpenAI (GPT-4o mini)", "가장 안정적 — 멈춤 없음, 약간 더 비쌈"],
      ["Claude", "최고의 글쓰기 품질, 하지만 $10이 가장 빨리 소진"],
      ["맞춤 OpenAI 호환 API", "모든 공개 HTTPS vLLM, LiteLLM 및 호환 엔드포인트"],
      ["ElevenLabs", "실제 음성 복제 — 약 60–70분 분량의 음성"],
    ],
    guideNote:
      "무료 키(Gemini 무료 등급)는 가벼운 사용을 커버합니다. 오류가 표시된 키는 아래에서 삭제할 수 있습니다 — 자동으로 사용되지 않습니다.",
  },
} as const;

export const Route = createFileRoute("/keys")({
  head: () => ({
    meta: [
      { title: "API Manager — Evermind" },
      {
        name: "description",
        content:
          "Add, test and remove your own AI keys, set spending limits and watch token usage in Evermind.",
      },
      { property: "og:title", content: "API Manager — Evermind" },
      { property: "og:description", content: "Manage your own AI keys, limits and token usage." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: KeysPage,
});

function KeysPage() {
  const { lang } = useLang();
  const t = pickCopy(copy, lang);

  return (
    <div className="max-lg:h-[calc(100dvh-5rem-env(safe-area-inset-bottom))] max-lg:overflow-y-auto lg:min-h-screen bg-background pb-28 lg:pb-12 text-foreground">
      <div className="mx-auto max-w-5xl px-4 py-8">
        <div className="flex items-center gap-3">
          <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-primary/10 text-primary">
            <KeyRound className="h-5 w-5" />
          </div>
          <h1 className="text-2xl font-semibold tracking-tight">{t.title}</h1>
        </div>
        <p className="mt-2 text-sm text-muted-foreground">{t.hint}</p>

        <section className="mt-6">
          <h2 className="text-sm font-semibold text-foreground">{t.keys}</h2>
          <p className="mb-3 mt-1 text-xs text-muted-foreground">{t.keysHint}</p>
          <AiKeysCard />
        </section>

        <section className="mt-8">
          <div className="rounded-xl border border-border bg-card p-4">
            <div className="flex items-center gap-2">
              <Wallet className="h-4 w-4 text-primary" />
              <h2 className="text-sm font-semibold text-foreground">{t.guide}</h2>
            </div>
            <ul className="mt-3 space-y-2">
              {t.guideRows.map(([name, what]) => (
                <li key={name} className="text-xs">
                  <span className="font-medium text-foreground">{name}</span>
                  <span className="text-muted-foreground"> — {what}</span>
                </li>
              ))}
            </ul>
            <p className="mt-3 text-[11px] text-muted-foreground">{t.guideNote}</p>
          </div>
        </section>

        <details className="space-y-3 text-sm"><summary className="cursor-pointer py-2 font-medium">{pickCopy(UX, lang).advanced}</summary>
        <section className="mt-8">
          <h2 className="text-sm font-semibold text-foreground">{t.roles}</h2>
          <p className="mb-3 mt-1 text-xs text-muted-foreground">{t.rolesHint}</p>
          <AiRolesCard />
        </section>
        </details>

        <section className="mt-8">
          <h2 className="text-sm font-semibold text-foreground">{t.usage}</h2>
          <p className="mb-3 mt-1 text-xs text-muted-foreground">{t.usageHint}</p>
          <TokenUsagePanel lang={lang} />
        </section>

        <section className="mt-8">
          <TokenHistory lang={lang} />
        </section>
      </div>
    </div>
  );
}
