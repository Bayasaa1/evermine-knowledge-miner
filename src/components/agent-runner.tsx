import { useCallback, useEffect, useState } from "react";
import { Link } from "@tanstack/react-router";
import { toast } from "sonner";
import {
  AlertTriangle,
  Bot,
  Check,
  CheckCircle2,
  Clock,
  KeyRound,
  Loader2,
  Play,
  Plug,
  ShieldAlert,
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
    approve: "Approve & Execute",
    reject: "Reject",
    answer: "Final answer",
    steps: "Execution steps",
    history: "Recent runs",
    noRuns: "No agent runs yet.",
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
    approve: "Зөвшөөрч гүйцэтгэх",
    reject: "Татгалзах",
    answer: "Эцсийн хариулт",
    steps: "Гүйцэтгэлийн алхмууд",
    history: "Сүүлийн гүйцэтгэлүүд",
    noRuns: "Одоогоор агентын гүйцэтгэл алга.",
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
    approve: "승인 및 실행",
    reject: "거절",
    answer: "최종 답변",
    steps: "실행 단계",
    history: "최근 실행",
    noRuns: "아직 에이전트 실행 기록이 없습니다.",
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
  if (step.toolName) return step.toolName;
  return step.kind;
}

export function AgentRunner({ operatorMindId }: { operatorMindId?: string | undefined }) {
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
  const [needsKey, setNeedsKey] = useState(false);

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
        body: JSON.stringify({ ...body, lang }),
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

  return (
    <div className="space-y-3 p-3 text-xs">
      {!operatorMindId && (
        <div className="overflow-hidden rounded-xl border border-border">
          <OperatorMindSelector
            value={localOperator.id}
            onChange={localOperator.change}
            disabled={busy}
          />
        </div>
      )}

      <div className="space-y-2 rounded-xl border border-border bg-card p-3">
        <div className="flex items-start justify-between gap-2">
          <div className="min-w-0 flex-1">
            <p className="flex items-center gap-1.5 text-sm font-semibold text-foreground">
              <Bot className="size-4 text-primary" />
              {t.title}
            </p>
            <p className="mt-0.5 text-[11px] text-muted-foreground">{t.subtitle}</p>
          </div>
          <Link
            to="/settings"
            search={{ panel: "connectors" } as never}
            className="inline-flex shrink-0 items-center gap-1 rounded-lg border border-border px-2 py-1 text-[11px] text-muted-foreground hover:bg-muted hover:text-foreground"
          >
            <Plug className="size-3" />
            {t.manageConnectors}
          </Link>
        </div>

        <textarea
          rows={3}
          value={goal}
          onChange={(e) => setGoal(e.target.value)}
          placeholder={t.goalPh}
          disabled={busy}
          className="w-full resize-none rounded-lg border border-border bg-background p-2.5 text-base text-foreground outline-none placeholder:text-muted-foreground focus:border-primary"
        />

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
                </button>
              );
            })}
          </div>
        </div>

        <div className="flex flex-wrap items-center justify-end gap-2 pt-1">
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
      </div>

      {needsKey && (
        <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-amber-500/40 bg-amber-500/10 p-3">
          <p className="flex items-center gap-1.5 text-xs text-foreground">
            <KeyRound className="size-4 shrink-0 text-amber-600 dark:text-amber-400" />
            {t.addKeyHint}
          </p>
          <Link
            to="/settings"
            search={{ panel: "api" } as never}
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
                  variant="ghost"
                  disabled={busy}
                  onClick={() => void postAgent({ action: "cancel", runId: activeRun.id })}
                  className="h-7 gap-1 px-2 text-[11px] text-destructive"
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
            <div className="space-y-1 rounded-xl border border-primary/30 bg-primary/5 p-3">
              <p className="text-[11px] font-semibold text-primary">{t.answer}</p>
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
              <p className="text-[11px] font-medium text-muted-foreground">{t.steps}</p>
              <div className="space-y-1.5">
                {steps.map((s) => (
                  <div
                    key={s.id}
                    className="rounded-lg border border-border/70 bg-background/60 p-2"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="inline-flex items-center gap-1.5 font-medium text-foreground">
                        {s.status === "error" || s.status === "rejected" ? (
                          <XCircle className="size-3.5 text-destructive" />
                        ) : s.status === "pending" ? (
                          <Clock className="size-3.5 text-amber-500" />
                        ) : (
                          <Wrench className="size-3.5 text-primary" />
                        )}
                        #{s.stepIndex + 1} · {t.stepKind[s.kind]}
                      </span>
                      {typeof s.durationMs === "number" && (
                        <span className="text-[10px] text-muted-foreground">{s.durationMs}ms</span>
                      )}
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
            </div>
          )}
        </div>
      )}

      {runs.length > 0 && (
        <div className="space-y-1.5">
          <p className="text-[11px] font-medium text-muted-foreground">{t.history}</p>
          <div className="space-y-1">
            {runs.slice(0, 6).map((r) => (
              <button
                key={r.id}
                type="button"
                disabled={busy}
                onClick={() => void openRun(r.id)}
                className={`flex w-full items-center justify-between gap-2 rounded-lg border px-2.5 py-1.5 text-left transition-colors ${
                  activeRun?.id === r.id
                    ? "border-primary bg-primary/5"
                    : "border-border bg-card hover:bg-muted/50"
                }`}
              >
                <span className="min-w-0 flex-1 truncate text-[11px] text-foreground">
                  {r.goal}
                </span>
                <span className="shrink-0 text-[10px] text-muted-foreground">
                  {runStatusLabel(r.status, lang)}
                </span>
              </button>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
