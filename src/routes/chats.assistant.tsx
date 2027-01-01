import { createFileRoute, Link } from "@tanstack/react-router";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { toast } from "sonner";
import {
  ArrowLeft,
  Bot,
  ChevronDown,
  ChevronUp,
  KeyRound,
  Loader2,
  LogIn,
  MessageSquare,
  Plus,
  Search,
  Send,
  Sparkles,
  Trash2,
  Workflow,
  X,
} from "lucide-react";

import { AgentRunner } from "@/components/agent-runner";
import { MessageResponse } from "@/components/ai-elements/message";
import { Button } from "@/components/ui/button";
import { useAuth } from "@/hooks/use-auth";
import { apiFetch } from "@/lib/api-fetch";
import {
  ASSISTANT_HUB_COPY,
  MAX_ASSISTANT_MINDS,
  filterAssistantMinds,
  formatProviderLabel,
  toggleSelectedMindId,
  type AssistantMindItem,
  type AssistantProviderChoice,
} from "@/lib/assistant-hub";
import { parseAssistantMindSearch } from "@/lib/team-tray";
import { AI_COUNCIL_COPY, isCouncilFounderUser } from "@/lib/ai-council";
import { pickCopy, useLang } from "@/lib/i18n";
import { Cpu, Users } from "lucide-react";

export const Route = createFileRoute("/chats/assistant")({
  validateSearch: (
    search: Record<string, unknown>,
  ): { prompt?: string; mindId?: string; mindIds?: string } => ({
    ...(typeof search["prompt"] === "string" && search["prompt"].trim()
      ? { prompt: search["prompt"] }
      : {}),
    ...(typeof search["mindId"] === "string" && search["mindId"].trim()
      ? { mindId: search["mindId"] }
      : {}),
    ...(typeof search["mindIds"] === "string" && search["mindIds"].trim()
      ? { mindIds: search["mindIds"] }
      : {}),
  }),
  head: () => ({
    meta: [
      { title: "Evermind Assistant — Evermind" },
      {
        name: "description",
        content: "Chat with or without Minds, run autonomous tasks, and manage your chats.",
      },
    ],
  }),
  component: AssistantHubPage,
});

type AssistantMessage = {
  id: string;
  role: string;
  body: string;
  lang: string;
  created_at: string;
};

function AssistantHubPage() {
  const { lang } = useLang();
  const t = pickCopy(ASSISTANT_HUB_COPY, lang);
  const { isAuthenticated, loading: authLoading, user, userId } = useAuth();
  const isFounder = isCouncilFounderUser(user);
  const searchParams = Route.useSearch();
  const appliedHandoffRef = useRef(false);

  const [mode, setMode] = useState<"chat" | "task">("chat");
  const [messages, setMessages] = useState<AssistantMessage[]>([]);
  const [availableMinds, setAvailableMinds] = useState<AssistantMindItem[]>([]);
  const [availableProviders, setAvailableProviders] = useState<AssistantProviderChoice[]>([]);
  const [selectedProviderId, setSelectedProviderId] = useState("");
  const [modelOverride, setModelOverride] = useState("");
  const [selectedMindIds, setSelectedMindIds] = useState<string[]>([]);
  const [pickerOpen, setPickerOpen] = useState(false);
  const [mindQuery, setMindQuery] = useState("");
  const [loading, setLoading] = useState(true);
  const [sending, setSending] = useState(false);
  const [needsKey, setNeedsKey] = useState(false);
  const [input, setInput] = useState("");
  const endRef = useRef<HTMLDivElement>(null);

  const loadWorkspace = useCallback(async () => {
    if (!userId) {
      setLoading(false);
      return;
    }
    setLoading(true);
    try {
      const res = await apiFetch("/api/assistant-chat");
      const data = (await res.json().catch(() => ({}))) as {
        messages?: AssistantMessage[];
        availableMinds?: AssistantMindItem[];
        availableProviders?: AssistantProviderChoice[];
        error?: string;
      };
      if (!res.ok) throw new Error(data.error ?? t.requestFailed);
      setMessages(data.messages ?? []);
      setAvailableMinds(data.availableMinds ?? []);
      const providers = data.availableProviders ?? [];
      setAvailableProviders(providers);
      setSelectedProviderId((prev) => (prev && providers.some((p) => p.id === prev) ? prev : ""));
    } catch (err) {
      toast.error(err instanceof Error ? err.message : t.requestFailed);
    } finally {
      setLoading(false);
    }
  }, [userId, t.requestFailed]);

  useEffect(() => {
    void loadWorkspace();
    const onKeys = () => void loadWorkspace();
    window.addEventListener("evermind:ai-keys-changed", onKeys);
    return () => window.removeEventListener("evermind:ai-keys-changed", onKeys);
  }, [loadWorkspace]);

  useEffect(() => {
    if (appliedHandoffRef.current) return;
    const prefill = searchParams.prompt?.trim();
    const requestedMindIds = parseAssistantMindSearch(searchParams, MAX_ASSISTANT_MINDS);
    if (!prefill && requestedMindIds.length === 0) return;
    if (prefill && !input) {
      setInput(prefill);
      setMode("chat");
    }
    if (requestedMindIds.length > 0 && !loading) {
      const availableSet = new Set(availableMinds.map((m) => m.mindId));
      const matched = requestedMindIds.filter((id) => availableSet.has(id));
      const missingCount = requestedMindIds.length - matched.length;
      if (matched.length > 0) {
        setSelectedMindIds((prev) => {
          const merged = [...prev];
          for (const id of matched) {
            if (!merged.includes(id) && merged.length < MAX_ASSISTANT_MINDS) merged.push(id);
          }
          return merged;
        });
      }
      if (missingCount > 0) {
        toast.info(
          lang === "mn"
            ? "Зарим нийтийн Mind-ийг одоогоор зөвхөн эзэмшигч нь Туслах руу холбох боломжтой."
            : lang === "ko"
              ? "일부 공개 마인드는 현재 소유자만 어시스턴트에 연결할 수 있습니다."
              : "Some public Minds can currently be attached in Assistant by their owner only.",
        );
      }
      appliedHandoffRef.current = true;
    } else if (prefill && requestedMindIds.length === 0) {
      appliedHandoffRef.current = true;
    }
  }, [searchParams, availableMinds, input, loading, lang]);

  useEffect(() => {
    if (mode === "chat") {
      endRef.current?.scrollIntoView({ behavior: "smooth" });
    }
  }, [messages.length, mode]);

  const filteredMinds = useMemo(
    () => filterAssistantMinds(availableMinds, mindQuery),
    [availableMinds, mindQuery],
  );

  const selectedMinds = useMemo(
    () =>
      selectedMindIds
        .map((id) => availableMinds.find((m) => m.mindId === id))
        .filter((m): m is AssistantMindItem => Boolean(m)),
    [availableMinds, selectedMindIds],
  );

  const handleToggleMind = (mindId: string) => {
    const res = toggleSelectedMindId(selectedMindIds, mindId, MAX_ASSISTANT_MINDS);
    if (res.limitReached) {
      toast.error(t.mindLimitReached);
      return;
    }
    setSelectedMindIds(res.next);
  };

  const send = async () => {
    const text = input.trim();
    if (!text || sending) return;
    setSending(true);
    setNeedsKey(false);
    const optimisticId = `temp-${Date.now()}`;
    const optimistic: AssistantMessage = {
      id: optimisticId,
      role: "user",
      body: text,
      lang,
      created_at: new Date().toISOString(),
    };
    setInput("");
    setMessages((prev) => [...prev, optimistic]);
    try {
      const uiLang = lang === "mn" || lang === "ko" ? lang : "en";
      const cleanModel = modelOverride.trim();
      const res = await apiFetch("/api/assistant-chat", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          message: text,
          selectedMindIds,
          lang: uiLang,
          ...(selectedProviderId ? { providerId: selectedProviderId } : {}),
          ...(cleanModel ? { modelOverride: cleanModel } : {}),
        }),
      });
      const data = (await res.json().catch(() => ({}))) as {
        userMessage?: AssistantMessage;
        assistantMessage?: AssistantMessage;
        error?: string;
        code?: string;
      };
      if (!res.ok) {
        if (data.code === "no_credential" || data.code === "quota") {
          setNeedsKey(true);
        }
        throw new Error(data.error ?? t.requestFailed);
      }
      setMessages((prev) => [
        ...prev.filter((m) => m.id !== optimisticId),
        ...(data.userMessage ? [data.userMessage] : [optimistic]),
        ...(data.assistantMessage ? [data.assistantMessage] : []),
      ]);
    } catch (err) {
      setMessages((prev) => prev.filter((m) => m.id !== optimisticId));
      setInput(text);
      toast.error(err instanceof Error ? err.message : t.requestFailed);
    } finally {
      setSending(false);
    }
  };

  const clearThread = async () => {
    if (!messages.length || !window.confirm(t.clearConfirm)) return;
    try {
      const res = await apiFetch("/api/assistant-chat", { method: "DELETE" });
      if (!res.ok) throw new Error(t.requestFailed);
      setMessages([]);
      toast.success(t.clearedToast);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : t.requestFailed);
    }
  };

  if (!authLoading && !isAuthenticated) {
    return (
      <main className="min-h-screen bg-background px-4 pb-36 pt-16 text-foreground">
        <Link
          to="/auth"
          className="mx-auto flex max-w-sm items-center justify-center gap-2 rounded-full border border-border px-5 py-3 text-sm font-medium"
        >
          <LogIn className="h-4 w-4" />
          {t.signIn}
        </Link>
      </main>
    );
  }

  return (
    <main className="assistant-workspace mx-auto flex h-screen supports-[height:100dvh]:h-[100dvh] min-h-0 min-w-0 max-w-2xl flex-col bg-background text-foreground">
      {/* Header */}
      <header className="workspace-bar flex shrink-0 items-center justify-between gap-2 border-b border-border px-3 pb-2.5 pt-[calc(env(safe-area-inset-top)+10px)]">
        <div className="flex min-w-0 items-center gap-2">
          <Link
            to="/chats"
            aria-label={lang === "mn" ? "Буцах" : lang === "ko" ? "뒤로" : "Back"}
            className="rounded-full p-2 hover:bg-muted"
          >
            <ArrowLeft className="h-5 w-5" />
          </Link>
          <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-primary/15 text-primary">
            <Sparkles className="h-4 w-4" />
          </div>
          <div className="min-w-0">
            <div className="flex items-center gap-1.5">
              <h1 className="truncate text-sm font-semibold">{t.title}</h1>
              <span className="shrink-0 rounded-full bg-primary/10 px-2 py-0.5 text-[10px] font-semibold text-primary">
                {t.badge}
              </span>
            </div>
            <p className="truncate text-[11px] text-muted-foreground">
              {t.attachedCount(selectedMindIds.length)}
            </p>
          </div>
        </div>

        <div className="flex shrink-0 items-center gap-1.5">
          {isFounder && (
            <Link
              to="/chats/council"
              className="inline-flex min-h-[36px] items-center gap-1 rounded-xl border border-border px-2.5 text-xs font-medium text-muted-foreground hover:bg-muted hover:text-foreground"
            >
              <Users className="h-3.5 w-3.5" />
              <span className="hidden sm:inline">{pickCopy(AI_COUNCIL_COPY, lang).title}</span>
            </Link>
          )}
          {mode === "chat" && messages.length > 0 && (
            <Button
              type="button"
              variant="ghost"
              size="icon"
              aria-label={t.clearChat}
              title={t.clearChat}
              onClick={() => void clearThread()}
              className="h-8 w-8 text-muted-foreground hover:text-destructive"
            >
              <Trash2 className="h-4 w-4" />
            </Button>
          )}
        </div>
      </header>

      {/* Mode Switch + Mind Picker */}
      <div className="assistant-controls shrink-0 space-y-2 border-b border-border bg-card/50 px-3 py-2">
        <div className="flex gap-1 rounded-xl border border-border bg-background p-1 text-xs font-medium">
          <button
            type="button"
            aria-pressed={mode === "chat"}
            onClick={() => setMode("chat")}
            className={`inline-flex flex-1 items-center justify-center gap-1.5 rounded-lg px-2.5 py-1.5 transition-colors ${
              mode === "chat"
                ? "bg-primary text-primary-foreground"
                : "text-muted-foreground hover:bg-muted hover:text-foreground"
            }`}
          >
            <MessageSquare className="h-3.5 w-3.5" />
            {t.chatMode}
          </button>
          <button
            type="button"
            aria-pressed={mode === "task"}
            onClick={() => setMode("task")}
            className={`inline-flex flex-1 items-center justify-center gap-1.5 rounded-lg px-2.5 py-1.5 transition-colors ${
              mode === "task"
                ? "bg-primary text-primary-foreground"
                : "text-muted-foreground hover:bg-muted hover:text-foreground"
            }`}
          >
            <Workflow className="h-3.5 w-3.5" />
            {t.taskMode}
          </button>
        </div>

        <div className="flex flex-wrap items-center gap-1.5 lg:grid lg:grid-cols-1 lg:gap-2">
          <span className="inline-flex items-center gap-1 text-[11px] font-medium text-muted-foreground">
            <Cpu className="h-3 w-3 text-primary" />
            {t.modelLabel}:
          </span>
          <select
            aria-label={t.modelLabel}
            value={selectedProviderId}
            onChange={(e) => setSelectedProviderId(e.target.value)}
            className="h-7 min-w-0 max-w-[260px] flex-1 rounded-lg border border-border bg-background px-2 text-[11px] text-foreground outline-none focus:border-primary"
          >
            <option value="">{t.modelAuto}</option>
            {availableProviders.map((p) => (
              <option key={p.id} value={p.id}>
                {formatProviderLabel(p)}
              </option>
            ))}
          </select>
          <input
            value={modelOverride}
            onChange={(e) => setModelOverride(e.target.value.slice(0, 160))}
            placeholder={t.modelOverridePh}
            aria-label={t.modelOverridePh}
            className="h-7 min-w-[135px] max-w-[190px] rounded-lg border border-border bg-background px-2 font-mono text-[11px] text-foreground outline-none placeholder:text-muted-foreground focus:border-primary"
          />
          <Link
            to="/keys"
            className={`inline-flex h-7 shrink-0 items-center gap-1 rounded-lg border px-2 text-[11px] font-medium transition-colors ${
              availableProviders.length === 0
                ? "border-amber-500/50 bg-amber-500/10 text-amber-600 dark:text-amber-400"
                : "border-border bg-background text-muted-foreground hover:bg-muted hover:text-foreground"
            }`}
          >
            <KeyRound className="h-3 w-3" />
            {t.manageKeys}
          </Link>
        </div>

        <div className="space-y-1.5">
          <div className="flex flex-wrap items-center gap-1.5">
            <span className="text-[11px] font-medium text-muted-foreground">
              {t.mindPickerLabel}:
            </span>
            {selectedMinds.length === 0 ? (
              <span className="inline-flex items-center gap-1 rounded-full border border-border bg-background px-2.5 py-0.5 text-[11px] text-foreground">
                <Sparkles className="h-3 w-3 text-primary" />
                {t.generalMode}
              </span>
            ) : (
              selectedMinds.map((m) => (
                <span
                  key={m.mindId}
                  className="inline-flex items-center gap-1 rounded-full border border-primary/40 bg-primary/10 px-2.5 py-0.5 text-[11px] font-medium text-primary"
                >
                  <Bot className="h-3 w-3" />
                  <span className="max-w-[120px] truncate">{m.name}</span>
                  <button
                    type="button"
                    aria-label={m.name}
                    onClick={() => handleToggleMind(m.mindId)}
                    className="rounded-full p-0.5 hover:bg-primary/20"
                  >
                    <X className="h-2.5 w-2.5" />
                  </button>
                </span>
              ))
            )}

            <button
              type="button"
              aria-expanded={pickerOpen}
              onClick={() => setPickerOpen((o) => !o)}
              className="ml-auto inline-flex items-center gap-1 rounded-full border border-border bg-background px-2.5 py-0.5 text-[11px] text-foreground hover:bg-muted"
            >
              <Plus className="h-3 w-3" />
              {t.pickMinds}
              {pickerOpen ? <ChevronUp className="h-3 w-3" /> : <ChevronDown className="h-3 w-3" />}
            </button>
          </div>

          {pickerOpen && (
            <div className="space-y-2 rounded-xl border border-border bg-background p-2.5 shadow-sm">
              <div className="flex items-center gap-2">
                <div className="flex min-w-0 flex-1 items-center gap-1.5 rounded-lg border border-border bg-card px-2.5">
                  <Search className="h-3.5 w-3.5 text-muted-foreground" />
                  <input
                    value={mindQuery}
                    onChange={(e) => setMindQuery(e.target.value)}
                    placeholder={t.searchMindsPh}
                    className="w-full bg-transparent py-1.5 text-xs outline-none"
                  />
                </div>
                {selectedMindIds.length > 0 && (
                  <Button
                    type="button"
                    variant="ghost"
                    size="sm"
                    onClick={() => setSelectedMindIds([])}
                    className="h-7 px-2 text-[11px]"
                  >
                    {t.clearMinds}
                  </Button>
                )}
              </div>

              {filteredMinds.length === 0 ? (
                <p className="py-2 text-center text-[11px] text-muted-foreground">
                  {t.noMindsFound}
                </p>
              ) : (
                <div className="flex max-h-40 flex-wrap gap-1.5 overflow-y-auto">
                  {filteredMinds.slice(0, 40).map((m) => {
                    const active = selectedMindIds.includes(m.mindId);
                    return (
                      <button
                        key={m.mindId}
                        type="button"
                        onClick={() => handleToggleMind(m.mindId)}
                        className={`inline-flex items-center gap-1 rounded-full border px-2.5 py-1 text-[11px] transition-colors ${
                          active
                            ? "border-primary bg-primary/10 font-medium text-primary"
                            : "border-border bg-card text-foreground hover:bg-muted"
                        }`}
                      >
                        <span>{m.name}</span>
                        <span className="text-[10px] text-muted-foreground">
                          · {t.kindLabel[m.kind]}
                        </span>
                      </button>
                    );
                  })}
                </div>
              )}
            </div>
          )}
        </div>
      </div>

      {/* Main Content */}
      {mode === "task" ? (
        <section className="min-h-0 flex-1 overflow-y-auto pb-8">
          <AgentRunner
            providerId={selectedProviderId || undefined}
            modelOverride={modelOverride.trim() || undefined}
            selectedMindIds={selectedMindIds}
            availableMinds={availableMinds}
          />
        </section>
      ) : (
        <>
          <div className="min-h-0 flex-1 space-y-3 overflow-y-auto px-3 py-4">
            {loading ? (
              <div className="flex items-center justify-center py-12 text-xs text-muted-foreground">
                <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                {t.loading}
              </div>
            ) : messages.length === 0 ? (
              <div className="mx-auto mt-6 max-w-md space-y-3 rounded-2xl border border-border bg-card p-5 text-center">
                <div className="mx-auto flex h-11 w-11 items-center justify-center rounded-full bg-primary/15 text-primary">
                  <Sparkles className="h-5 w-5" />
                </div>
                <h2 className="text-sm font-semibold">{t.welcomeTitle}</h2>
                <p className="text-xs leading-relaxed text-muted-foreground">{t.welcomeBody}</p>
                <div className="pt-1">
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    onClick={() => setMode("task")}
                    className="gap-1.5 text-xs"
                  >
                    <Workflow className="h-3.5 w-3.5 text-primary" />
                    {t.tryTasksBtn}
                  </Button>
                </div>
              </div>
            ) : (
              messages.map((m) => {
                const mine = m.role === "user";
                return (
                  <div key={m.id} className={`flex ${mine ? "justify-end" : "justify-start"}`}>
                    <div
                      className={`min-w-0 max-w-[85%] rounded-2xl px-3.5 py-2.5 text-sm ${
                        mine
                          ? "bg-primary text-primary-foreground"
                          : "border border-border bg-card text-foreground"
                      }`}
                    >
                      {mine ? (
                        <p className="whitespace-pre-wrap break-words">{m.body}</p>
                      ) : (
                        <div className="prose prose-sm dark:prose-invert max-w-none break-words">
                          <MessageResponse>{m.body}</MessageResponse>
                        </div>
                      )}
                    </div>
                  </div>
                );
              })
            )}

            {needsKey && (
              <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-amber-500/40 bg-amber-500/10 p-3 text-xs">
                <p className="flex items-center gap-1.5">
                  <KeyRound className="h-4 w-4 shrink-0 text-amber-600 dark:text-amber-400" />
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
            <div ref={endRef} />
          </div>

          <form
            onSubmit={(e) => {
              e.preventDefault();
              void send();
            }}
            className="flex shrink-0 items-end gap-2 border-t border-border bg-background p-3 pb-[calc(env(safe-area-inset-bottom)+12px)]"
          >
            <textarea
              rows={2}
              value={input}
              onKeyDown={(e) => {
                if (e.key === "Enter" && !e.shiftKey) {
                  e.preventDefault();
                  void send();
                }
              }}
              onChange={(e) => setInput(e.target.value)}
              placeholder={t.composerPh}
              disabled={sending}
              className="min-w-0 flex-1 resize-none rounded-xl border border-border bg-card px-3 py-2 text-base text-foreground outline-none placeholder:text-muted-foreground focus:border-primary"
            />
            <Button
              type="submit"
              size="icon"
              disabled={!input.trim() || sending}
              aria-label={t.send}
              className="h-10 w-10 shrink-0 rounded-xl"
            >
              {sending ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : (
                <Send className="h-4 w-4" />
              )}
            </Button>
          </form>
        </>
      )}
    </main>
  );
}
