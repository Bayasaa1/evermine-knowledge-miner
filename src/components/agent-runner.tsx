import { UX } from "@/lib/ux-copy";
import { useCallback, useEffect, useState } from "react";
import { Link } from "@tanstack/react-router";
import { toast } from "sonner";
import {
  AlertTriangle,
  Bot,
  Check,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Clock,
  Copy,
  History,
  KeyRound,
  Loader2,
  Play,
  Plug,
  RotateCcw,
  ShieldAlert,
  Sparkles,
  Square,
  Wrench,
  X,
  XCircle,
} from "lucide-react";
import type { AgentRunStatus, AgentRunView, AgentStepView, ConnectorView } from "@/lib/agent-types";
import { apiFetch } from "@/lib/api-fetch";
import { pickCopy, useLang, type Lang } from "@/lib/i18n";
import { Button } from "@/components/ui/button";
import { OperatorMindSelector, useOperatorMind } from "@/components/chat/operator-mind-selector";

export const AGENT_RUNNER_COPY = {
  en: {
    title: "Autonomous Evermind Agent",
    subtitle:
      "Runs multi-step reasoning using your Mind and Connectors. External writes always pause for approval.",
    requestFailed: "Agent request failed",
    goalPh: "Describe what you want Evermind to research, inspect, or prepare…",
    connectors: "Enabled connectors",
    builtIn: "Evermind Vault (built-in)",
    manageConnectors: "Manage connectors",
    run: "Run Agent",
    running: "Running…",
    continueStep: "Continue run",
    cancel: "Cancel",
    approvalTitle: "Approval required before external action",
    targetRoomLabel: "Target chat room",
    draftMessageLabel: "Draft message to send",
    approve: "Approve & Execute",
    reject: "Reject",
    answer: "Final answer",
    copyAnswer: "Copy Final Answer",
    copiedAnswer: "Copied",
    steps: "Execution timeline",
    showTimeline: "Show timeline",
    hideTimeline: "Hide timeline",
    stepsCount: (n: number) => `${n} step${n === 1 ? "" : "s"}`,
    history: "Recent runs",
    rerun: "Re-run",
    noRuns: "No agent runs yet.",
    guidedBy: (n: number) => `Guided by ${n} Mind${n === 1 ? "" : "s"}`,
    autoRunTag: "Auto-Run",
    autoRunConnectors: "Auto-Run Connectors",
    playbooksTitle: "Quick Playbooks (1-click)",
    playbooks: {
      execute_with_minds: "Apply Mind framework to my tools",
      summarize_chats: "Summarize my recent chats",
      compare_minds: "Compare 2 Minds",
      search_vault: "Search my Vault & synthesize",
      mining_health: "Check mining failures & summarize",
      audit_minds: "Audit my Minds",
    },
    addKeyHint: "Add an Assistant AI key in Settings to run the agent.",
    openKeys: "Open API keys",
    status: {
      queued: "Queued",
      running: "Running",
      waiting_approval: "Waiting approval",
      completed: "Completed",
      failed: "Failed",
      cancelled: "Cancelled",
    },
    stepKind: {
      plan: "Thought",
      tool_call: "Tool call",
      tool_result: "Tool result",
      approval_request: "Approval requested",
      approval_decision: "Decision",
      final: "Final answer",
      error: "Error",
    },
  },
  mn: {
    title: "Автоном Evermind Агент",
    subtitle:
      "Таны Mind болон холбогчдыг ашиглан олон алхамт үйлдэл гүйцэтгэнэ. Гадаад бичилт бүр зөвшөөрөл асууна.",
    requestFailed: "Агентын хүсэлт амжилтгүй боллоо",
    goalPh: "Evermind-аар юу судлах, шалгах эсвэл бэлдүүлэхээ бичнэ үү…",
    connectors: "Идэвхтэй холбогчид",
    builtIn: "Evermind Vault (үндсэн)",
    manageConnectors: "Холбогч удирдах",
    run: "Агент ажиллуулах",
    running: "Ажиллаж байна…",
    continueStep: "Үргэлжлүүлэх",
    cancel: "Зогсоох",
    approvalTitle: "Гадаад үйлдэл хийхийн өмнө зөвшөөрөл шаардлагатай",
    targetRoomLabel: "Илгээх чат өрөө",
    draftMessageLabel: "Илгээх мессежийн ноорог",
    approve: "Зөвшөөрч гүйцэтгэх",
    reject: "Татгалзах",
    answer: "Эцсийн хариулт",
    copyAnswer: "Хариулт хуулах",
    copiedAnswer: "Хуулагдлаа",
    steps: "Гүйцэтгэлийн дараалал",
    showTimeline: "Дараалал нээх",
    hideTimeline: "Дараалал хураах",
    stepsCount: (n: number) => `${n} алхам`,
    history: "Сүүлийн гүйцэтгэлүүд",
    rerun: "Дахин ажиллуулах",
    noRuns: "Одоогоор агентын гүйцэтгэл алга.",
    guidedBy: (n: number) => `${n} Mind-аар удирдуулж байна`,
    autoRunTag: "Auto-Run",
    autoRunConnectors: "Auto-Run Холбогчид",
    playbooksTitle: "Түргэн загварууд (1 дарж эхлүүлэх)",
    playbooks: {
      execute_with_minds: "Сонгосон Mind-аар хэрэгсэл дээр ажиллах",
      summarize_chats: "Сүүлийн чатуудыг дүгнэх",
      compare_minds: "2 Mind харьцуулах",
      search_vault: "Vault-аас хайж нэгтгэх",
      mining_health: "Майнингийн алдааг шалгаж дүгнэх",
      audit_minds: "Миний Mind-уудыг аудитлах",
    },
    addKeyHint: "Агент ажиллуулахын тулд Тохиргооноос Assistant AI түлхүүр нэмнэ үү.",
    openKeys: "API түлхүүр нээх",
    status: {
      queued: "Дараалалд",
      running: "Ажиллаж байна",
      waiting_approval: "Зөвшөөрөл хүлээж байна",
      completed: "Дууссан",
      failed: "Амжилтгүй",
      cancelled: "Цуцлагдсан",
    },
    stepKind: {
      plan: "Бодол",
      tool_call: "Хэрэгсэл дуудалт",
      tool_result: "Хариу",
      approval_request: "Зөвшөөрөл хүссэн",
      approval_decision: "Шийдвэр",
      final: "Эцсийн хариулт",
      error: "Алдаа",
    },
  },
  ko: {
    title: "자율 Evermind 에이전트",
    subtitle:
      "마인드와 커넥터를 활용해 다단계 작업을 실행합니다. 외부 쓰기 작업은 항상 승인을 요청합니다.",
    requestFailed: "에이전트 요청에 실패했습니다",
    goalPh: "Evermind가 조사, 점검 또는 준비할 목표를 입력하세요…",
    connectors: "사용할 커넥터",
    builtIn: "Evermind Vault (기본)",
    manageConnectors: "커넥터 관리",
    run: "에이전트 실행",
    running: "실행 중…",
    continueStep: "계속 실행",
    cancel: "취소",
    approvalTitle: "외부 작업 실행 전 승인 필요",
    targetRoomLabel: "대상 채팅방",
    draftMessageLabel: "전송할 메시지 초안",
    approve: "승인 및 실행",
    reject: "거절",
    answer: "최종 답변",
    copyAnswer: "답변 복사",
    copiedAnswer: "복사됨",
    steps: "실행 타임라인",
    showTimeline: "타임라인 펼치기",
    hideTimeline: "타임라인 접기",
    stepsCount: (n: number) => `${n}단계`,
    history: "최근 실행",
    rerun: "다시 실행",
    noRuns: "아직 에이전트 실행 기록이 없습니다.",
    guidedBy: (n: number) => `마인드 ${n}개 가이드 활성`,
    autoRunTag: "자동 실행",
    autoRunConnectors: "자동 실행 커넥터",
    playbooksTitle: "빠른 플레이북 (원클릭)",
    playbooks: {
      execute_with_minds: "마인드 프레임워크로 연결 도구 실행",
      summarize_chats: "최근 채팅 요약",
      compare_minds: "2개 마인드 비교",
      search_vault: "내 볼트 검색 및 종합",
      mining_health: "마이닝 오류 점검 및 요약",
      audit_minds: "내 마인드 감사",
    },
    addKeyHint: "에이전트를 실행하려면 설정에서 어시스턴트 AI 키를 추가하세요.",
    openKeys: "API 키 열기",
    status: {
      queued: "대기 중",
      running: "실행 중",
      waiting_approval: "승인 대기",
      completed: "완료",
      failed: "실패",
      cancelled: "취소됨",
    },
    stepKind: {
      plan: "추론",
      tool_call: "도구 호출",
      tool_result: "도구 결과",
      approval_request: "승인 요청",
      approval_decision: "결정",
      final: "최종 답변",
      error: "오류",
    },
  },
} as const;

export function runStatusTone(
  status: AgentRunStatus,
): "ok" | "warn" | "error" | "active" | "muted" {
  if (status === "completed") return "ok";
  if (status === "waiting_approval") return "warn";
  if (status === "failed") return "error";
  if (status === "running" || status === "queued") return "active";
  return "muted";
}

export function runStatusLabel(status: AgentRunStatus, lang: Lang = "en"): string {
  const t = pickCopy(AGENT_RUNNER_COPY, lang);
  return t.status[status];
}

export function canCancelRun(status: AgentRunStatus): boolean {
  return status === "queued" || status === "running" || status === "waiting_approval";
}

export type PlaybookId =
  | "execute_with_minds"
  | "summarize_chats"
  | "compare_minds"
  | "search_vault"
  | "mining_health"
  | "audit_minds";

export const AGENT_PLAYBOOK_PROMPTS: Record<PlaybookId, { en: string; mn: string; ko: string }> = {
  execute_with_minds: {
    en: "Apply the attached Minds' methodology, beliefs, and Vault knowledge to execute this workflow end-to-end across my enabled Connectors without asking unnecessary clarifying questions.",
    mn: "Хавсаргасан Mind-уудын арга зүй, итгэл үнэмшил болон Vault мэдлэгийг ашиглан идэвхтэй холбогчид дээр эцсийн үр дүнг эхнээс нь дуустал гүйцэтгэ.",
    ko: "연결된 마인드의 방법론, 신념 및 볼트 지식을 적용해 불필요한 추가 질문 없이 활성 커넥터에서 작업을 끝까지 실행해 주세요.",
  },
  summarize_chats: {
    en: "List my recent chat rooms, read recent messages in the most active rooms, and summarize key topics, decisions, and open action items.",
    mn: "Миний сүүлийн чат өрөөнүүдийг жагсааж, хамгийн идэвхтэй өрөөнүүдийн мессежүүдийг уншаад гол сэдэв, шийдвэр болон хийх ажлуудыг дүгнэ.",
    ko: "내 최근 채팅방 목록과 최근 메시지를 읽어 핵심 주제, 결정 사항 및 후속 할 일을 요약해 주세요.",
  },
  compare_minds: {
    en: "List my Minds, pick the top 2 owned Minds, and compare their core beliefs, decisions, agreements, contradictions, and unique insights with citations.",
    mn: "Миний эзэмшдэг Mind-уудыг жагсааж эхний 2-ыг нь сонгоод үндсэн итгэл үнэмшил, шийдвэр гаргалт, ижил болон ялгаатай талуудыг эшлэлтэй нь харьцуулж дүгнэ.",
    ko: "내 마인드 목록에서 상위 2개를 선택해 핵심 신념, 의사결정 방식, 공통점, 차이점 및 고유 인사이트를 인용과 함께 비교해 주세요.",
  },
  search_vault: {
    en: "Search my Vault & project outlines for the most important recurring themes and synthesize a concise executive brief with source citations.",
    mn: "Миний Vault болон төслийн тоймуудаас давтагдах гол сэдвүүдийг хайж, эх сурвалжийн эшлэлтэй товч нэгдсэн дүгнэлт гарга.",
    ko: "내 볼트와 프로젝트 개요에서 핵심 반복 주제를 검색하고 출처 인용을 포함한 요약 브리핑을 작성해 주세요.",
  },
  mining_health: {
    en: "Inspect my mining health status, count active/queued/completed/failed jobs, and summarize recent failure reasons with concrete next actions.",
    mn: "Миний майнингийн эрүүл мэндийг шалгаж идэвхтэй, дараалалд буй, дууссан болон алдаатай ажлуудын тоо, сүүлийн алдааны шалтгаануудыг шийдлийн хамт дүгнэ.",
    ko: "마이닝 상태를 점검해 진행 중·대기·완료·실패 작업 수와 최근 실패 원인을 요약하고 권장 조치를 알려 주세요.",
  },
  audit_minds: {
    en: "List my owned Minds and inspect brain health across my projects to identify thin coverage, missing citations, or contradictions to improve.",
    mn: "Миний бүх Mind-уудыг жагсааж мэдлэгийн нягтрал, эшлэл дутмаг болон сайжруулах шаардлагатай хэсгүүдийг аудитлан зөвлөмж гарга.",
    ko: "내 마인드 목록과 두뇌 상태를 점검해 근거가 부족하거나 보완이 필요한 영역과 개선 포인트를 진단해 주세요.",
  },
};

export function playbookGoal(id: PlaybookId, lang: Lang = "en"): string {
  return pickCopy(AGENT_PLAYBOOK_PROMPTS[id], lang);
}

export function canRerunStatus(status: AgentRunStatus): boolean {
  return status !== "running";
}

export function stepSummaryText(step: AgentStepView): string {
  const out =
    step.outputJson && typeof step.outputJson === "object" && !Array.isArray(step.outputJson)
      ? (step.outputJson as Record<string, unknown>)
      : null;
  if (step.kind === "plan" && out && typeof out["thought"] === "string") {
    return out["thought"];
  }
  if (step.kind === "approval_request" && out && typeof out["summary"] === "string") {
    return out["summary"];
  }
  if (step.kind === "final" && out && typeof out["finalAnswer"] === "string") {
    return out["finalAnswer"];
  }
  if (step.kind === "error" && out) {
    const msg = out["error"] ?? out["message"];
    if (typeof msg === "string") return msg;
  }
  if (step.kind === "tool_result" && out) {
    if (typeof out["error"] === "string" && out["error"]) return out["error"].slice(0, 180);
    const data =
      out["data"] && typeof out["data"] === "object"
        ? JSON.stringify(out["data"])
        : JSON.stringify(out);
    if (data && data !== "{}") {
      const prefix = step.toolName ? `${step.toolName}: ` : "";
      const maxLen = Math.max(40, 180 - prefix.length);
      return `${prefix}${data.length > maxLen ? `${data.slice(0, maxLen)}…` : data}`;
    }
  }
  if (step.toolName) return step.toolName;
  return step.kind;
}

export function AgentRunner({
  operatorMindId,
  providerId,
  modelOverride,
  selectedMindIds,
  availableMinds,
}: {
  operatorMindId?: string | undefined;
  providerId?: string | undefined;
  modelOverride?: string | undefined;
  selectedMindIds?: string[] | undefined;
  availableMinds?: { mindId: string; name: string }[] | undefined;
}) {
  const { lang } = useLang();
  const t = pickCopy(AGENT_RUNNER_COPY, lang);
  const localOperator = useOperatorMind();
  const activeOperatorId = operatorMindId ?? localOperator.id;

  const [connectors, setConnectors] = useState<ConnectorView[]>([]);
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [goal, setGoal] = useState("");
  const [runs, setRuns] = useState<AgentRunView[]>([]);
  const [activeRun, setActiveRun] = useState<AgentRunView | null>(null);
  const [steps, setSteps] = useState<AgentStepView[]>([]);
  const [busy, setBusy] = useState(false);
  const [cancelling, setCancelling] = useState(false);
  const [needsKey, setNeedsKey] = useState(false);
  const [historyOpen, setHistoryOpen] = useState(false);
  const [timelineOpen, setTimelineOpen] = useState(true);
  const [copiedAnswer, setCopiedAnswer] = useState(false);

  const loadInitial = useCallback(async () => {
    try {
      const [connRes, runsRes] = await Promise.all([
        apiFetch("/api/connectors"),
        apiFetch("/api/agent-run"),
      ]);
      if (connRes.ok) {
        const cData = (await connRes.json().catch(() => ({}))) as {
          connectors?: ConnectorView[];
        };
        const enabled = (cData.connectors ?? []).filter((c) => c.enabled);
        setConnectors(enabled);
        setSelectedIds((prev) =>
          prev.length
            ? prev.filter((id) => enabled.some((c) => c.id === id))
            : enabled.map((c) => c.id),
        );
      }
      if (runsRes.ok) {
        const rData = (await runsRes.json().catch(() => ({}))) as { runs?: AgentRunView[] };
        setRuns(rData.runs ?? []);
      }
    } catch {
      // handled on user action
    }
  }, []);

  useEffect(() => {
    void loadInitial();
  }, [loadInitial]);

  const openRun = async (runId: string) => {
    setBusy(true);
    try {
      const res = await apiFetch(`/api/agent-run?runId=${encodeURIComponent(runId)}`);
      const data = (await res.json().catch(() => ({}))) as {
        run?: AgentRunView;
        steps?: AgentStepView[];
        error?: string;
      };
      if (!res.ok || !data.run) throw new Error(data.error ?? t.requestFailed);
      setActiveRun(data.run);
      setSteps(data.steps ?? []);
      setTimelineOpen(true);
      setHistoryOpen(false);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : t.requestFailed);
    } finally {
      setBusy(false);
    }
  };

  const postAgent = async (body: Record<string, unknown>) => {
    setBusy(true);
    setNeedsKey(false);
    try {
      const res = await apiFetch("/api/agent-run", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          ...body,
          lang,
          ...(providerId ? { providerId } : {}),
          ...(modelOverride?.trim() ? { modelOverride: modelOverride.trim() } : {}),
          ...(body["action"] === "start" || body["action"] === "rerun"
            ? selectedMindIds?.length
              ? { selectedMindIds }
              : {}
            : {}),
        }),
      });
      const data = (await res.json().catch(() => ({}))) as {
        run?: AgentRunView;
        steps?: AgentStepView[];
        error?: string;
        code?: string;
      };
      if (!res.ok) {
        if (data.code === "no_credential" || data.code === "quota") {
          setNeedsKey(true);
        }
        throw new Error(data.error ?? `${t.requestFailed} (${res.status})`);
      }
      if (data.run) {
        setActiveRun(data.run);
        setCopiedAnswer(false);
        setTimelineOpen(true);
        if (data.steps) setSteps(data.steps);
        setRuns((prev) => [data.run!, ...prev.filter((r) => r.id !== data.run!.id)].slice(0, 20));
      }
    } catch (err) {
      toast.error(err instanceof Error ? err.message : t.requestFailed);
    } finally {
      setBusy(false);
    }
  };

  const toggleConnector = (id: string) => {
    setSelectedIds((prev) => (prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]));
  };

  const runPlaybook = (id: PlaybookId) => {
    const prompt = playbookGoal(id, lang);
    setGoal(prompt);
    void postAgent({
      action: "start",
      goal: prompt,
      operatorMindId: activeOperatorId,
      connectorIds: selectedIds,
    });
  };

  const cancelActiveRun = async (runId: string) => {
    setCancelling(true);
    try {
      const res = await apiFetch("/api/agent-run", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "cancel", runId, lang }),
      });
      const data = (await res.json().catch(() => ({}))) as {
        run?: AgentRunView;
        error?: string;
      };
      if (!res.ok) throw new Error(data.error ?? t.requestFailed);
      if (data.run) {
        setActiveRun(data.run);
        setRuns((prev) => [data.run!, ...prev.filter((r) => r.id !== data.run!.id)].slice(0, 20));
      }
    } catch (err) {
      toast.error(err instanceof Error ? err.message : t.requestFailed);
    } finally {
      setCancelling(false);
    }
  };

  const copyFinalAnswer = async (text: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedAnswer(true);
      toast.success(t.copiedAnswer);
      window.setTimeout(() => setCopiedAnswer(false), 2000);
    } catch {
      toast.error(t.requestFailed);
    }
  };

  return (
    <div className="space-y-3 p-3 text-xs">

      <div className="space-y-2 rounded-xl border border-border bg-card p-3">

        <textarea
          rows={3}
          value={goal}
          onChange={(e) => setGoal(e.target.value)}
          placeholder={t.goalPh}
          disabled={busy}
          className="w-full resize-none rounded-lg border border-border bg-background p-2.5 text-base text-foreground outline-none placeholder:text-muted-foreground focus:border-primary"
        />

        {(selectedMindIds?.length ?? 0) > 0 && (
          <div className="flex flex-wrap items-center gap-1.5 rounded-lg border border-primary/25 bg-primary/5 px-2.5 py-1.5">
            <span className="inline-flex items-center gap-1 text-[11px] font-medium text-primary">
              <Sparkles className="size-3" />
              {t.guidedBy(selectedMindIds!.length)}:
            </span>
            {selectedMindIds!.map((id) => {
              const name = availableMinds?.find((m) => m.mindId === id)?.name ?? id;
              return (
                <span
                  key={id}
                  className="rounded-full border border-primary/30 bg-background px-2 py-0.5 text-[10px] font-medium text-foreground"
                >
                  {name}
                </span>
              );
            })}
          </div>
        )}

          {connectors.some((c) => c.autoApprove && selectedIds.includes(c.id)) && (
            <p className="inline-flex items-center gap-1 rounded-md border border-amber-500/35 bg-amber-500/10 px-2 py-0.5 text-[10px] font-medium text-amber-600 dark:text-amber-400">
              <Sparkles className="size-2.5" />
              {t.autoRunConnectors}:{" "}
              {connectors
                .filter((c) => c.autoApprove && selectedIds.includes(c.id))
                .map((c) => c.name)
                .join(", ")}
            </p>
          )}

        <div className="flex flex-wrap items-center justify-end gap-2 pt-1">
          {busy && activeRun && canCancelRun(activeRun.status) && (
            <Button
              type="button"
              size="sm"
              variant="destructive"
              disabled={cancelling}
              onClick={() => void cancelActiveRun(activeRun.id)}
              className="gap-1.5"
            >
              <Square className="size-3.5" />
              {t.cancel}
            </Button>
          )}
          <Button
            type="button"
            size="sm"
            disabled={busy || !goal.trim()}
            onClick={() =>
              void postAgent({
                action: "start",
                goal: goal.trim(),
                operatorMindId: activeOperatorId,
                connectorIds: selectedIds,
              })
            }
            className="gap-1.5"
          >
            {busy ? <Loader2 className="size-3.5 animate-spin" /> : <Play className="size-3.5" />}
            {busy ? t.running : t.run}
          </Button>
        </div>
      <details className="space-y-3 text-sm"><summary className="cursor-pointer py-2 font-medium">{pickCopy(UX, lang).advanced}</summary>
      {!operatorMindId && (
        <div className="overflow-hidden rounded-xl border border-border">
          <OperatorMindSelector
            value={localOperator.id}
            onChange={localOperator.change}
            disabled={busy}
          />
        </div>
      )}
        <div className="grid items-start justify-between gap-2">
          <div className="min-w-0 flex-1">
            <p className="flex items-center gap-1.5 text-sm font-semibold text-foreground">
              <Bot className="size-4 text-primary" />
              {t.title}
            </p>
            <p className="mt-0.5 text-[11px] text-muted-foreground">{t.subtitle}</p>
          </div>
          <div className="flex flex-wrap items-center gap-1.5">
            <button
              type="button"
              aria-expanded={historyOpen}
              onClick={() => setHistoryOpen((o) => !o)}
              className={`inline-flex items-center gap-1 rounded-lg border px-2 py-1 text-[11px] transition-colors ${
                historyOpen
                  ? "border-primary bg-primary/10 font-medium text-primary"
                  : "border-border text-muted-foreground hover:bg-muted hover:text-foreground"
              }`}
            >
              <History className="size-3" />
              {t.history}
              {runs.length > 0 && (
                <span className="rounded-full bg-muted px-1.5 text-[10px] tabular-nums text-foreground">
                  {runs.length}
                </span>
              )}
            </button>
            <Link
              to="/settings"
              search={{ panel: "connectors" }}
              className="inline-flex shrink-0 items-center gap-1 rounded-lg border border-border px-2 py-1 text-[11px] text-muted-foreground hover:bg-muted hover:text-foreground"
            >
              <Plug className="size-3" />
              {t.manageConnectors}
            </Link>
          </div>
        </div>

        {historyOpen && (
          <div className="space-y-1.5 rounded-xl border border-border bg-background/80 p-2.5">
            <div className="flex items-center justify-between gap-2">
              <p className="text-[11px] font-medium text-muted-foreground">{t.history}</p>
              <button
                type="button"
                onClick={() => setHistoryOpen(false)}
                className="text-muted-foreground hover:text-foreground"
                aria-label={t.cancel}
              >
                <X className="size-3.5" />
              </button>
            </div>
            {runs.length === 0 ? (
              <p className="py-2 text-center text-[11px] text-muted-foreground">{t.noRuns}</p>
            ) : (
              <div className="max-h-56 space-y-1 overflow-y-auto">
                {runs.slice(0, 12).map((r) => {
                  const tone = runStatusTone(r.status);
                  return (
                    <div
                      key={r.id}
                      className={`flex items-center gap-1.5 rounded-lg border px-2 py-1.5 transition-colors ${
                        activeRun?.id === r.id
                          ? "border-primary bg-primary/5"
                          : "border-border bg-card hover:bg-muted/40"
                      }`}
                    >
                      <button
                        type="button"
                        disabled={busy}
                        onClick={() => void openRun(r.id)}
                        className="min-w-0 flex-1 text-left"
                      >
                        <p className="truncate text-[11px] font-medium text-foreground">{r.goal}</p>
                        <p className="text-[10px] text-muted-foreground">
                          <span
                            className={
                              tone === "ok"
                                ? "text-emerald-600 dark:text-emerald-400"
                                : tone === "error"
                                  ? "text-destructive"
                                  : tone === "warn"
                                    ? "text-amber-600 dark:text-amber-400"
                                    : ""
                            }
                          >
                            {runStatusLabel(r.status, lang)}
                          </span>{" "}
                          · {t.stepsCount(r.stepCount ?? r.currentStep)} ·{" "}
                          {new Date(r.updatedAt).toLocaleTimeString([], {
                            hour: "2-digit",
                            minute: "2-digit",
                          })}
                        </p>
                      </button>
                      {canRerunStatus(r.status) && (
                        <Button
                          type="button"
                          size="sm"
                          variant="ghost"
                          disabled={busy}
                          onClick={() =>
                            void postAgent({
                              action: "rerun",
                              runId: r.id,
                              connectorIds: selectedIds,
                            })
                          }
                          aria-label={t.rerun}
                          title={t.rerun}
                          className="h-7 shrink-0 gap-1 px-2 text-[10px]"
                        >
                          <RotateCcw className="size-3" />
                          {t.rerun}
                        </Button>
                      )}
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        )}

        <div className="space-y-1.5">
          <p className="flex items-center gap-1 text-[11px] font-medium text-muted-foreground">
            <Sparkles className="size-3 text-primary" />
            {t.playbooksTitle}
          </p>
          <div className="flex flex-wrap gap-1.5">
            {(Object.keys(AGENT_PLAYBOOK_PROMPTS) as PlaybookId[]).map((id) => (
              <button
                key={id}
                type="button"
                disabled={busy}
                onClick={() => runPlaybook(id)}
                className="inline-flex items-center gap-1 rounded-full border border-border bg-background px-2.5 py-1 text-[11px] font-medium text-foreground transition-colors hover:border-primary/50 hover:bg-primary/5 disabled:opacity-50"
              >
                <Play className="size-2.5 text-primary" />
                {t.playbooks[id]}
              </button>
            ))}
          </div>
        </div>
        <div className="space-y-1.5">
          <p className="text-[11px] font-medium text-muted-foreground">{t.connectors}</p>
          <div className="flex flex-wrap gap-1.5">
            <span className="inline-flex items-center gap-1 rounded-full bg-primary/10 px-2.5 py-1 text-[11px] font-medium text-primary">
              <CheckCircle2 className="size-3" />
              {t.builtIn}
            </span>
            {connectors.map((c) => {
              const selected = selectedIds.includes(c.id);
              return (
                <button
                  key={c.id}
                  type="button"
                  disabled={busy}
                  onClick={() => toggleConnector(c.id)}
                  className={`inline-flex items-center gap-1 rounded-full border px-2.5 py-1 text-[11px] transition-colors ${
                    selected
                      ? "border-primary bg-primary/10 font-medium text-primary"
                      : "border-border bg-background text-muted-foreground hover:text-foreground"
                  }`}
                >
                  <Plug className="size-3" />
                  {c.name}
                  {c.autoApprove && (
                    <span className="rounded bg-amber-500/20 px-1 text-[9px] font-semibold text-amber-600 dark:text-amber-400">
                      {t.autoRunTag}
                    </span>
                  )}
                </button>
              );
            })}
          </div>
        </div>
      </details>
      </div>

      {needsKey && (
        <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-amber-500/40 bg-amber-500/10 p-3">
          <p className="flex items-center gap-1.5 text-xs text-foreground">
            <KeyRound className="size-4 shrink-0 text-amber-600 dark:text-amber-400" />
            {t.addKeyHint}
          </p>
          <Link
            to="/keys"
            className="rounded-lg bg-primary px-2.5 py-1 text-[11px] font-medium text-primary-foreground"
          >
            {t.openKeys}
          </Link>
        </div>
      )}

      {activeRun && (
        <div className="space-y-3 rounded-xl border border-border bg-card p-3">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-border/60 pb-2">
            <div className="min-w-0 flex-1">
              <p className="truncate font-medium text-foreground">{activeRun.goal}</p>
              <p className="text-[11px] text-muted-foreground">
                {activeRun.currentStep}/{activeRun.maxSteps} ·{" "}
                <span className="font-medium">{runStatusLabel(activeRun.status, lang)}</span>
              </p>
            </div>
            <div className="flex items-center gap-1.5">
              {activeRun.status === "queued" && (
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  disabled={busy}
                  onClick={() => void postAgent({ action: "step", runId: activeRun.id })}
                  className="h-7 px-2 text-[11px]"
                >
                  {t.continueStep}
                </Button>
              )}
              {canCancelRun(activeRun.status) && (
                <Button
                  type="button"
                  size="sm"
                  variant="destructive"
                  disabled={cancelling}
                  onClick={() => void cancelActiveRun(activeRun.id)}
                  className="h-7 gap-1 px-2 text-[11px]"
                >
                  <Square className="size-3" />
                  {t.cancel}
                </Button>
              )}
            </div>
          </div>

          {activeRun.status === "waiting_approval" && activeRun.pendingApproval && (
            <div className="space-y-2 rounded-xl border border-amber-500/50 bg-amber-500/10 p-3">
              <div className="flex items-start gap-2">
                <ShieldAlert className="mt-0.5 size-4 shrink-0 text-amber-600 dark:text-amber-400" />
                <div className="min-w-0 flex-1">
                  <p className="text-xs font-semibold text-foreground">{t.approvalTitle}</p>
                  <p className="mt-0.5 text-xs text-foreground">
                    <span className="font-medium">{activeRun.pendingApproval.connectorName}</span> ·{" "}
                    <span className="font-mono">{activeRun.pendingApproval.toolName}</span> (
                    {activeRun.pendingApproval.method})
                  </p>
                  <p className="mt-1 text-xs text-muted-foreground">
                    {activeRun.pendingApproval.summary}
                  </p>
                  {activeRun.pendingApproval.targetRoomTitle && (
                    <p className="mt-1.5 text-xs text-foreground">
                      <span className="font-semibold text-muted-foreground">
                        {t.targetRoomLabel}:{" "}
                      </span>
                      <span className="rounded bg-background/80 px-1.5 py-0.5 font-medium">
                        {activeRun.pendingApproval.targetRoomTitle}
                      </span>
                    </p>
                  )}
                  {activeRun.pendingApproval.draftMessage && (
                    <div className="mt-1.5 rounded-lg border border-amber-500/30 bg-background/90 p-2">
                      <p className="text-[10px] font-semibold uppercase tracking-wide text-muted-foreground">
                        {t.draftMessageLabel}
                      </p>
                      <p className="mt-0.5 whitespace-pre-wrap text-xs text-foreground">
                        {activeRun.pendingApproval.draftMessage}
                      </p>
                    </div>
                  )}
                </div>
              </div>
              <pre className="max-h-32 overflow-auto rounded-lg bg-background/80 p-2 font-mono text-[10px] text-foreground">
                {JSON.stringify(activeRun.pendingApproval.args, null, 2)}
              </pre>
              <div className="flex flex-wrap justify-end gap-2">
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  disabled={busy}
                  onClick={() =>
                    void postAgent({
                      action: "reject",
                      runId: activeRun.id,
                      stepIndex: activeRun.pendingApproval!.stepIndex,
                    })
                  }
                  className="h-8 gap-1 text-xs"
                >
                  <X className="size-3.5" />
                  {t.reject}
                </Button>
                <Button
                  type="button"
                  size="sm"
                  disabled={busy}
                  onClick={() =>
                    void postAgent({
                      action: "approve",
                      runId: activeRun.id,
                      stepIndex: activeRun.pendingApproval!.stepIndex,
                    })
                  }
                  className="h-8 gap-1 text-xs"
                >
                  <Check className="size-3.5" />
                  {t.approve}
                </Button>
              </div>
            </div>
          )}

          {activeRun.finalAnswer && (
            <div className="space-y-1.5 rounded-xl border border-primary/30 bg-primary/5 p-3">
              <div className="flex items-center justify-between gap-2">
                <p className="text-[11px] font-semibold text-primary">{t.answer}</p>
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  onClick={() => void copyFinalAnswer(activeRun.finalAnswer!)}
                  className="h-7 gap-1 px-2 text-[10px]"
                >
                  {copiedAnswer ? (
                    <Check className="size-3 text-emerald-600 dark:text-emerald-400" />
                  ) : (
                    <Copy className="size-3" />
                  )}
                  {copiedAnswer ? t.copiedAnswer : t.copyAnswer}
                </Button>
              </div>
              <p className="whitespace-pre-wrap text-xs text-foreground">{activeRun.finalAnswer}</p>
            </div>
          )}

          {activeRun.errorMessage && (
            <div className="flex items-start gap-2 rounded-xl border border-destructive/40 bg-destructive/10 p-2.5 text-xs text-destructive">
              <AlertTriangle className="mt-0.5 size-3.5 shrink-0" />
              <p className="break-words">{activeRun.errorMessage}</p>
            </div>
          )}

          {steps.length > 0 && (
            <div className="space-y-1.5">
              <button
                type="button"
                aria-expanded={timelineOpen}
                onClick={() => setTimelineOpen((o) => !o)}
                className="flex w-full items-center justify-between rounded-lg border border-border/70 bg-background/60 px-2.5 py-1.5 text-[11px] font-medium text-foreground hover:bg-muted/40"
              >
                <span className="inline-flex items-center gap-1.5">
                  {t.steps}
                  <span className="rounded-full bg-muted px-1.5 py-0.5 text-[10px] text-muted-foreground">
                    {t.stepsCount(steps.length)}
                  </span>
                </span>
                <span className="inline-flex items-center gap-1 text-[10px] text-muted-foreground">
                  {timelineOpen ? t.hideTimeline : t.showTimeline}
                  {timelineOpen ? (
                    <ChevronUp className="size-3.5" />
                  ) : (
                    <ChevronDown className="size-3.5" />
                  )}
                </span>
              </button>
              {timelineOpen && (
                <div className="space-y-1.5 border-l-2 border-border/70 pl-2.5">
                  {steps.map((s) => (
                    <div
                      key={s.id}
                      className="rounded-lg border border-border/70 bg-background/60 p-2"
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <span className="inline-flex items-center gap-1.5 font-medium text-foreground">
                          {s.status === "error" || s.status === "rejected" ? (
                            <XCircle className="size-3.5 text-destructive" />
                          ) : s.status === "pending" ? (
                            <Clock className="size-3.5 text-amber-500" />
                          ) : (
                            <Wrench className="size-3.5 text-primary" />
                          )}
                          #{s.stepIndex + 1} · {t.stepKind[s.kind]}
                          {s.toolName && (
                            <span className="rounded bg-muted px-1 py-0.5 font-mono text-[10px] text-muted-foreground">
                              {s.toolName}
                            </span>
                          )}
                        </span>
                        <span className="inline-flex items-center gap-1.5 text-[10px] text-muted-foreground">
                          <span
                            className={`rounded-full px-1.5 py-0.5 ${
                              s.status === "error" || s.status === "rejected"
                                ? "bg-destructive/10 text-destructive"
                                : s.status === "pending"
                                  ? "bg-amber-500/10 text-amber-600 dark:text-amber-400"
                                  : "bg-emerald-500/10 text-emerald-600 dark:text-emerald-400"
                            }`}
                          >
                            {s.status}
                          </span>
                          {typeof s.durationMs === "number" && (
                            <span className="tabular-nums">{s.durationMs}ms</span>
                          )}
                        </span>
                      </div>
                      <p className="mt-1 break-words text-[11px] text-muted-foreground">
                        {stepSummaryText(s)}
                      </p>
                      {(s.inputJson !== null || s.outputJson !== null) && (
                        <details className="mt-1">
                          <summary className="cursor-pointer text-[10px] text-muted-foreground hover:text-foreground">
                            JSON
                          </summary>
                          <pre className="mt-1 max-h-28 overflow-auto rounded bg-muted/60 p-1.5 font-mono text-[10px]">
                            {JSON.stringify(
                              {
                                ...(s.inputJson !== null ? { input: s.inputJson } : {}),
                                ...(s.outputJson !== null ? { output: s.outputJson } : {}),
                              },
                              null,
                              2,
                            )}
                          </pre>
                        </details>
                      )}
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
