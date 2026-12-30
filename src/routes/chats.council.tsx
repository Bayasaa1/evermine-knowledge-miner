import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { toast } from "sonner";
import {
  AlertTriangle,
  ArrowLeft,
  Brain,
  Check,
  CheckCircle2,
  ChevronUp,
  Cpu,
  ExternalLink,
  Eye,
  GitBranch,
  Home,
  KeyRound,
  Loader2,
  LogOut,
  Menu,
  MessageCircle,
  MessageSquare,
  PanelLeftClose,
  PanelLeftOpen,
  Play,
  Plug,
  Plus,
  RefreshCw,
  RotateCcw,
  Search,
  Send,
  Settings,
  ShieldAlert,
  ShieldCheck,
  Sparkles,
  Trash2,
  User,
  Users,
  X,
} from "lucide-react";

import { MessageResponse } from "@/components/ai-elements/message";
import { CopyButton } from "@/components/copy-button";
import { Button } from "@/components/ui/button";
import { useAuth } from "@/hooks/use-auth";
import { apiFetch } from "@/lib/api-fetch";
import {
  AI_COUNCIL_COPY,
  COUNCIL_CLAUDE_MODEL_OPTIONS,
  COUNCIL_DEFAULT_ANTIGRAVITY_MODEL,
  COUNCIL_DEFAULT_CLAUDE_MODEL,
  COUNCIL_DEFAULT_GEMINI_MODEL,
  COUNCIL_DEFAULT_NVIDIA_MODEL,
  COUNCIL_DEFAULT_SELECTED_MEMBERS,
  COUNCIL_GEMINI_FALLBACK_OPTIONS,
  COUNCIL_GEMINI_FLAGSHIP_PROVIDER,
  COUNCIL_LOCKED_BRANCH,
  COUNCIL_MEMBERS,
  COUNCIL_NVIDIA_MODEL_OPTIONS,
  MAX_COUNCIL_MINDS,
  NVIDIA_PRIMARY_ATTEMPT_TIMEOUT_MS,
  computeCouncilClientTimeoutMs,
  getCouncilMember,
  isCouncilFounderUser,
  pickDefaultSelectedMembers,
  resolveCouncilTargets,
  type AntigravityExecMode,
  type CouncilControlCenterSnapshot,
  type CouncilMemberId,
  type CouncilMemberStatus,
  type CouncilMode,
  type CouncilStoredMessage,
  type CouncilTaskView,
  type NvidiaDiagnosticResult,
} from "@/lib/ai-council";
import {
  filterAssistantMinds,
  toggleSelectedMindId,
  type AssistantMindItem,
} from "@/lib/assistant-hub";
import { pickCopy, useLang } from "@/lib/i18n";
import { saveUserAiKey } from "@/lib/user-ai-keys.functions";

export const Route = createFileRoute("/chats/council")({
  head: () => ({
    meta: [
      { title: "Founder AI Council — Evermind" },
      {
        name: "description",
        content: "Founder-only multi-AI command center grounded in Evermind Minds.",
      },
    ],
  }),
  component: AiCouncilPage,
});

const ALLOWED_PREVIEW_ROUTES = [
  { value: "/", label: "Home (/)" },
  { value: "/vaults", label: "Minds (/vaults)" },
  { value: "/chats", label: "Chats (/chats)" },
  { value: "/mining", label: "Mining (/mining)" },
  { value: "/profile", label: "Profile (/profile)" },
  { value: "/keys", label: "API Keys (/keys)" },
  { value: "/settings", label: "Settings (/settings)" },
] as const;

type PreviewRoute = (typeof ALLOWED_PREVIEW_ROUTES)[number]["value"];
type RightPanelTab = "tasks" | "models" | "preview";

function safePreviewSrc(route: string): PreviewRoute {
  if (route.startsWith("/chats/council")) return "/";
  const match = ALLOWED_PREVIEW_ROUTES.find((r) => r.value === route);
  return match ? match.value : "/";
}

function AiCouncilPage() {
  const { lang } = useLang();
  const t = pickCopy(AI_COUNCIL_COPY, lang);
  const navigate = useNavigate();
  const { isAuthenticated, loading: authLoading, user, userId, signOut } = useAuth();
  const isFounder = isCouncilFounderUser(user);

  const [messages, setMessages] = useState<CouncilStoredMessage[]>([]);
  const [members, setMembers] = useState<CouncilMemberStatus[]>(
    COUNCIL_MEMBERS.map((m) => ({
      id: m.id,
      label: m.label,
      handle: m.handle,
      requiredProvider: m.requiredProvider,
      ready: false,
      providerId: null,
      model: null,
      reason: "missing_key",
      source: "none",
    })),
  );
  const [rounds, setRounds] = useState(2);
  const [claudeModel, setClaudeModel] = useState<string>(COUNCIL_DEFAULT_CLAUDE_MODEL);
  const [geminiModel, setGeminiModel] = useState<string>(COUNCIL_DEFAULT_GEMINI_MODEL);
  const [antigravityModel, setAntigravityModel] = useState<string>(
    COUNCIL_DEFAULT_ANTIGRAVITY_MODEL,
  );
  const [geminiModelOptions, setGeminiModelOptions] = useState<string[]>([
    ...COUNCIL_GEMINI_FALLBACK_OPTIONS,
  ]);
  const [nvidiaModel, setNvidiaModel] = useState<string>(COUNCIL_DEFAULT_NVIDIA_MODEL);
  const [nvidiaRemappedFrom, setNvidiaRemappedFrom] = useState<string | null>(null);
  const [nvidiaDiagnostic, setNvidiaDiagnostic] = useState<NvidiaDiagnosticResult | null>(null);
  const [testingNvidia, setTestingNvidia] = useState(false);
  const testingNvidiaRef = useRef(false);
  const nvidiaDiagAbortRef = useRef<AbortController | null>(null);
  const [antigravityMode, setAntigravityMode] = useState<AntigravityExecMode>("direct");
  const [allowFreeFallback, setAllowFreeFallback] = useState(false);
  const [flagshipGeminiConfigured, setFlagshipGeminiConfigured] = useState(false);
  const [controlCenter, setControlCenter] = useState<CouncilControlCenterSnapshot | null>(null);
  const [flagshipModalOpen, setFlagshipModalOpen] = useState(false);
  const [flagshipKeyInput, setFlagshipKeyInput] = useState("");
  const [savingFlagshipKey, setSavingFlagshipKey] = useState(false);
  const [runningAudit, setRunningAudit] = useState(false);
  const [connectorCount, setConnectorCount] = useState<number>(0);
  const [tasksSchemaReady, setTasksSchemaReady] = useState(true);
  const [availableMinds, setAvailableMinds] = useState<AssistantMindItem[]>([]);
  const [selectedMembers, setSelectedMembers] = useState<CouncilMemberId[]>(
    COUNCIL_DEFAULT_SELECTED_MEMBERS,
  );
  const [selectedMindIds, setSelectedMindIds] = useState<string[]>([]);
  const [mode, setMode] = useState<CouncilMode>("mention");
  const [pickerOpen, setPickerOpen] = useState(true);
  const [tasksOpen, setTasksOpen] = useState(true);
  const [tasks, setTasks] = useState<CouncilTaskView[]>([]);
  const [tasksLoading, setTasksLoading] = useState(false);
  const [approvingId, setApprovingId] = useState<string | null>(null);
  const [mindQuery, setMindQuery] = useState("");
  const [input, setInput] = useState("");
  const [loading, setLoading] = useState(true);
  const [hasLoadedWorkspace, setHasLoadedWorkspace] = useState(false);
  const [workspaceError, setWorkspaceError] = useState<string | null>(null);
  const [sending, setSending] = useState(false);
  const [retryingKey, setRetryingKey] = useState<string | null>(null);
  const [lastRoundTokens, setLastRoundTokens] = useState<number | null>(null);
  const endRef = useRef<HTMLDivElement>(null);
  const textareaRef = useRef<HTMLTextAreaElement>(null);
  const initializedSelectionRef = useRef(false);

  const [left, setLeft] = useState(true);
  const [right, setRight] = useState(true);
  const [drawer, setDrawer] = useState<"left" | "right" | null>(null);
  const [navCollapsed, setNavCollapsed] = useState(false);
  const [mobileNavOpen, setMobileNavOpen] = useState(false);
  const [profileMenuOpen, setProfileMenuOpen] = useState(false);
  const [rightTab, setRightTab] = useState<RightPanelTab>("tasks");
  const [previewRoute, setPreviewRoute] = useState<PreviewRoute>("/");
  const [previewKey, setPreviewKey] = useState(0);
  const [historyUnavailable, setHistoryUnavailable] = useState(false);
  const handleSignOut = async () => {
    setProfileMenuOpen(false);
    setMobileNavOpen(false);
    await signOut();
    void navigate({ to: "/auth" });
  };
  const founderEmail = user?.email ?? "Founder";
  const founderInitial = founderEmail.charAt(0).toUpperCase() || "F";
  const safePreviewPath = safePreviewSrc(previewRoute);
  const renderNavLinks = (collapsed: boolean, closeDrawer?: () => void) => (
    <nav aria-label="Primary navigation" className="flex flex-col gap-1">
      <Link
        to="/"
        onClick={closeDrawer}
        title="Home"
        className={`flex min-h-[38px] items-center gap-2.5 rounded-xl px-2.5 text-sm font-medium text-muted-foreground transition-colors hover:bg-muted hover:text-foreground ${collapsed ? "justify-center px-0" : ""}`}
      >
        <Home className="h-4 w-4 shrink-0" />
        {!collapsed && <span className="truncate">Home</span>}
      </Link>
      <Link
        to="/vaults"
        onClick={closeDrawer}
        title="Minds"
        className={`flex min-h-[38px] items-center gap-2.5 rounded-xl px-2.5 text-sm font-medium text-muted-foreground transition-colors hover:bg-muted hover:text-foreground ${collapsed ? "justify-center px-0" : ""}`}
      >
        <Brain className="h-4 w-4 shrink-0" />
        {!collapsed && <span className="truncate">Minds</span>}
      </Link>
      <Link
        to="/chats"
        onClick={closeDrawer}
        title="Chats"
        className={`flex min-h-[38px] items-center gap-2.5 rounded-xl px-2.5 text-sm font-medium text-muted-foreground transition-colors hover:bg-muted hover:text-foreground ${collapsed ? "justify-center px-0" : ""}`}
      >
        <MessageCircle className="h-4 w-4 shrink-0" />
        {!collapsed && <span className="truncate">Chats</span>}
      </Link>
      <Link
        to="/mining"
        onClick={closeDrawer}
        title="Mining"
        className={`flex min-h-[38px] items-center gap-2.5 rounded-xl px-2.5 text-sm font-medium text-muted-foreground transition-colors hover:bg-muted hover:text-foreground ${collapsed ? "justify-center px-0" : ""}`}
      >
        <Cpu className="h-4 w-4 shrink-0" />
        {!collapsed && <span className="truncate">Mining</span>}
      </Link>
      <Link
        to="/chats/council"
        onClick={closeDrawer}
        title="AI Council"
        className={`flex min-h-[38px] items-center gap-2.5 rounded-xl bg-primary/15 px-2.5 text-sm font-semibold text-primary transition-colors ${collapsed ? "justify-center px-0" : ""}`}
      >
        <Sparkles className="h-4 w-4 shrink-0" />
        {!collapsed && <span className="truncate">AI Council</span>}
      </Link>
      <Link
        to="/settings"
        search={{ panel: "connectors" }}
        onClick={closeDrawer}
        title="Connectors"
        className={`flex min-h-[38px] items-center gap-2.5 rounded-xl px-2.5 text-sm font-medium text-muted-foreground transition-colors hover:bg-muted hover:text-foreground ${collapsed ? "justify-center px-0" : ""}`}
      >
        <Plug className="h-4 w-4 shrink-0" />
        {!collapsed && <span className="truncate">Connectors</span>}
      </Link>
    </nav>
  );
  const renderProfileFooter = (collapsed: boolean, closeDrawer?: () => void) => (
    <div className="relative border-t border-border pt-2">
      {profileMenuOpen && (
        <div
          role="menu"
          className={`absolute bottom-full mb-2 w-48 rounded-xl border border-border bg-card p-1.5 shadow-lg ${collapsed ? "left-0" : "left-0 right-0 w-auto"}`}
        >
          <Link
            to="/profile"
            role="menuitem"
            onClick={() => {
              setProfileMenuOpen(false);
              closeDrawer?.();
            }}
            className="flex min-h-[34px] items-center gap-2 rounded-lg px-2.5 text-xs font-medium text-foreground hover:bg-muted"
          >
            <User className="h-3.5 w-3.5 text-muted-foreground" />
            Profile
          </Link>
          <Link
            to="/keys"
            role="menuitem"
            onClick={() => {
              setProfileMenuOpen(false);
              closeDrawer?.();
            }}
            className="flex min-h-[34px] items-center gap-2 rounded-lg px-2.5 text-xs font-medium text-foreground hover:bg-muted"
          >
            <KeyRound className="h-3.5 w-3.5 text-muted-foreground" />
            API Keys
          </Link>
          <Link
            to="/settings"
            role="menuitem"
            onClick={() => {
              setProfileMenuOpen(false);
              closeDrawer?.();
            }}
            className="flex min-h-[34px] items-center gap-2 rounded-lg px-2.5 text-xs font-medium text-foreground hover:bg-muted"
          >
            <Settings className="h-3.5 w-3.5 text-muted-foreground" />
            Settings
          </Link>
          <button
            type="button"
            role="menuitem"
            onClick={() => void handleSignOut()}
            className="flex min-h-[34px] w-full items-center gap-2 rounded-lg px-2.5 text-xs font-medium text-destructive hover:bg-destructive/10"
          >
            <LogOut className="h-3.5 w-3.5" />
            Sign Out
          </button>
        </div>
      )}
      <button
        type="button"
        aria-expanded={profileMenuOpen}
        aria-label="Profile and settings menu"
        onClick={() => setProfileMenuOpen((open) => !open)}
        className={`flex min-h-[42px] w-full items-center gap-2 rounded-xl px-2 py-1.5 text-left transition-colors hover:bg-muted ${collapsed ? "justify-center px-0" : ""}`}
      >
        <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-primary/15 text-xs font-bold text-primary">
          {founderInitial}
        </span>
        {!collapsed && (
          <>
            <span className="min-w-0 flex-1 truncate text-xs font-medium text-foreground">
              {founderEmail}
            </span>
            <ChevronUp
              className={`h-3.5 w-3.5 shrink-0 text-muted-foreground transition-transform ${profileMenuOpen ? "rotate-180" : ""}`}
            />
          </>
        )}
      </button>
    </div>
  );
  const toggle = (side: "left" | "right") => {
    if (window.matchMedia("(min-width: 1280px)").matches) {
      (side === "left" ? setLeft : setRight)((shown) => !shown);
    } else setDrawer((current) => (current === side ? null : side));
  };
  const loadAbortRef = useRef<AbortController | null>(null);

  const loadTasks = useCallback(async () => {
    if (!userId || !isFounder) return;
    setTasksLoading(true);
    const controller = new AbortController();
    const timer = window.setTimeout(() => controller.abort(), 9000);
    try {
      const res = await apiFetch("/api/council-tasks", { signal: controller.signal });
      if (!res.ok) return;
      const data = (await res.json().catch(() => ({}))) as {
        tasks?: CouncilTaskView[];
        schemaReady?: boolean;
      };
      setTasks(data.tasks ?? []);
      if (typeof data.schemaReady === "boolean") setTasksSchemaReady(data.schemaReady);
    } catch {
      toast.error("TASKS_UNAVAILABLE");
    } finally {
      window.clearTimeout(timer);
      setTasksLoading(false);
    }
  }, [userId, isFounder]);

  const watching = tasks.some((task) => task.status === "queued" || task.status === "running");
  useEffect(() => {
    if (!watching || !isFounder) return;
    const timer = window.setInterval(() => {
      if (!document.hidden) void loadTasks();
    }, 15000);
    return () => window.clearInterval(timer);
  }, [watching, isFounder, loadTasks]);

  const loadWorkspace = useCallback(async () => {
    if (authLoading) return;
    if (!userId || !isFounder) {
      setLoading(false);
      return;
    }
    loadAbortRef.current?.abort();
    const controller = new AbortController();
    loadAbortRef.current = controller;

    const timeout = new Promise<never>((_, reject) => {
      controller.signal.addEventListener("abort", () => reject(new Error("aborted")), {
        once: true,
      });
    });
    const timeoutId = window.setTimeout(() => controller.abort(), 22000);
    setLoading(true);
    setWorkspaceError(null);
    try {
      const res = await Promise.race([
        apiFetch("/api/ai-council", {
          signal: controller.signal,
          cache: "no-store",
          credentials: "omit",
        }),
        timeout,
      ]);
      const data = (await Promise.race([res.json().catch(() => null), timeout])) as null | {
        historyUnavailable?: boolean;
        code?: string;
        messages?: CouncilStoredMessage[];
        members?: CouncilMemberStatus[];
        claudeDefaultModel?: string;
        claudeEdgeMissing?: boolean;
        geminiDefaultModel?: string;
        antigravityDefaultModel?: string;
        geminiModelOptions?: string[];
        nvidiaDefaultModel?: string;
        nvidiaRemappedFrom?: string | null;
        connectorCount?: number;
        controlCenter?: CouncilControlCenterSnapshot;
        flagshipGeminiConfigured?: boolean;
        availableMinds?: AssistantMindItem[];
        error?: string;
      };

      if (controller.signal.aborted) return;
      if (
        !res.ok ||
        !Array.isArray(data?.members) ||
        data.members.length !== COUNCIL_MEMBERS.length ||
        !COUNCIL_MEMBERS.every((def) =>
          data.members?.some((m) => m?.id === def.id && typeof m.ready === "boolean"),
        ) ||
        !Array.isArray(data?.messages)
      ) {
        const code =
          typeof data?.code === "string" &&
          /^(?:(?:AUTH|FOUNDER|WORKSPACE)_(?:DENIED|TIMEOUT|ERROR)|PROVIDERS_UNAVAILABLE)$/.test(
            data.code,
          )
            ? data.code
            : res.status === 401 || res.status === 403
              ? "AUTH_DENIED"
              : res.status === 429
                ? "RATE_LIMIT"
                : data
                  ? "INVALID_RESPONSE"
                  : "INVALID_JSON";
        setWorkspaceError(`HTTP ${res.status} · ${code}`);
        return;
      }
      setHistoryUnavailable(Boolean(data.historyUnavailable));
      if (!data.historyUnavailable) setMessages(data.messages);
      if (data.claudeDefaultModel) setClaudeModel(data.claudeDefaultModel);
      if (data.geminiDefaultModel) setGeminiModel(data.geminiDefaultModel);
      if (data.antigravityDefaultModel) setAntigravityModel(data.antigravityDefaultModel);
      if (data.geminiModelOptions?.length) setGeminiModelOptions(data.geminiModelOptions);
      if (data.nvidiaDefaultModel) setNvidiaModel(data.nvidiaDefaultModel);
      if ("nvidiaRemappedFrom" in data) {
        setNvidiaRemappedFrom(data.nvidiaRemappedFrom ?? null);
      }
      if (typeof data.connectorCount === "number") setConnectorCount(data.connectorCount);
      if (data.controlCenter) setControlCenter(data.controlCenter);
      if (typeof data.flagshipGeminiConfigured === "boolean") {
        setFlagshipGeminiConfigured(data.flagshipGeminiConfigured);
      }
      const nextMembers = data.members ?? [];
      if (nextMembers.length) {
        setMembers(nextMembers);
        if (!initializedSelectionRef.current) {
          initializedSelectionRef.current = true;
          setSelectedMembers(pickDefaultSelectedMembers(nextMembers));
        }
      }
      setAvailableMinds(data.availableMinds ?? []);
      setHasLoadedWorkspace(true);
      setWorkspaceError(null);
    } catch {
      if (loadAbortRef.current !== controller) return;
      setWorkspaceError(
        controller.signal.aborted ? t.loadTimeout + " · CLIENT_TIMEOUT" : "NETWORK_ERROR",
      );
    } finally {
      window.clearTimeout(timeoutId);
      if (loadAbortRef.current === controller) {
        setLoading(false);
      }
    }
  }, [authLoading, userId, isFounder, t.loadTimeout]);

  useEffect(() => {
    if (authLoading) return;
    if (!isFounder) {
      setLoading(false);
      return;
    }
    void Promise.allSettled([loadWorkspace(), loadTasks()]);
    const onKeys = () => void loadWorkspace();
    window.addEventListener("evermind:ai-keys-changed", onKeys);
    return () => {
      window.removeEventListener("evermind:ai-keys-changed", onKeys);
      loadAbortRef.current?.abort();
      loadAbortRef.current = null;
      nvidiaDiagAbortRef.current?.abort();
      nvidiaDiagAbortRef.current = null;
    };
  }, [authLoading, isFounder, loadWorkspace, loadTasks]);

  useEffect(() => {
    const el = textareaRef.current;
    if (!el) return;
    el.style.height = "auto";
    el.style.height = `${Math.min(el.scrollHeight, 160)}px`;
  }, [input]);

  useEffect(() => {
    endRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages.length]);

  const filteredMinds = useMemo(
    () => filterAssistantMinds(availableMinds, mindQuery),
    [availableMinds, mindQuery],
  );

  const toggleMember = (id: CouncilMemberId) => {
    setSelectedMembers((prev) =>
      prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id],
    );
  };

  const insertMention = (handle: string) => {
    setInput((prev) => {
      const trimmed = prev.trimEnd();
      if (trimmed.toLowerCase().includes(handle.toLowerCase())) return prev;
      return trimmed ? `${trimmed} ${handle} ` : `${handle} `;
    });
  };

  const handleToggleMind = (mindId: string) => {
    const res = toggleSelectedMindId(selectedMindIds, mindId, MAX_COUNCIL_MINDS);
    if (res.limitReached) {
      toast.error(t.mindLimitReached);
      return;
    }
    setSelectedMindIds(res.next);
  };

  const appendUniqueMessages = useCallback((incoming: CouncilStoredMessage[]) => {
    if (!incoming.length) return;
    setMessages((prev) => {
      const seen = new Set(prev.map((m) => m.id));
      const added = incoming.filter((m) => {
        if (seen.has(m.id)) return false;
        seen.add(m.id);
        return true;
      });
      return added.length ? [...prev, ...added] : prev;
    });
  }, []);

  const runNvidiaDiagnostic = useCallback(async () => {
    if (!isFounder || testingNvidiaRef.current) return;
    testingNvidiaRef.current = true;
    setTestingNvidia(true);
    setNvidiaDiagnostic(null);
    nvidiaDiagAbortRef.current?.abort();
    const controller = new AbortController();
    nvidiaDiagAbortRef.current = controller;
    const timeoutMs = NVIDIA_PRIMARY_ATTEMPT_TIMEOUT_MS + 10_000;
    const timer = window.setTimeout(() => controller.abort(), timeoutMs);
    const startMs = typeof performance !== "undefined" ? performance.now() : Date.now();
    try {
      const res = await apiFetch("/api/ai-council", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        signal: controller.signal,
        body: JSON.stringify({ action: "test_nvidia" }),
      });
      const data = (await res.json().catch(() => null)) as NvidiaDiagnosticResult | null;
      if (controller.signal.aborted && !data) return;
      if (!res.ok || !data || typeof data.ok !== "boolean" || typeof data.model !== "string") {
        const elapsed = Math.max(
          0,
          Math.round((typeof performance !== "undefined" ? performance.now() : Date.now()) - startMs),
        );
        setNvidiaDiagnostic({
          ok: false,
          provider: "nvidia",
          model: nvidiaModel,
          remappedFrom: nvidiaRemappedFrom,
          httpStatus: res.status || null,
          httpStatusText: res.status ? `${res.status}` : null,
          latencyMs: elapsed,
          finalContentReceived: false,
          compatRetryUsed: false,
          failureCategory: res.status === 429 ? "rate_limited" : res.status === 403 ? "forbidden_account" : "network_error",
          timeoutStage: "none",
          reason:
            res.status === 429
              ? "Too many diagnostic requests — wait a moment"
              : res.status === 403
                ? "Founder authorization required"
                : "Diagnostic request failed",
        });
        return;
      }
      setNvidiaDiagnostic(data);
      if (data.model) setNvidiaModel(data.model);
      if (data.remappedFrom !== undefined) setNvidiaRemappedFrom(data.remappedFrom);
    } catch {
      const elapsed = Math.max(
        0,
        Math.round((typeof performance !== "undefined" ? performance.now() : Date.now()) - startMs),
      );
      setNvidiaDiagnostic({
        ok: false,
        provider: "nvidia",
        model: nvidiaModel,
        remappedFrom: nvidiaRemappedFrom,
        httpStatus: null,
        httpStatusText: null,
        latencyMs: elapsed,
        finalContentReceived: false,
        compatRetryUsed: false,
        failureCategory: controller.signal.aborted ? "primary_timeout" : "network_error",
        timeoutStage: controller.signal.aborted ? "primary_attempt" : "none",
        reason: controller.signal.aborted
          ? "Diagnostic request timed out"
          : "Network connection failure",
      });
    } finally {
      window.clearTimeout(timer);
      if (nvidiaDiagAbortRef.current === controller) {
        nvidiaDiagAbortRef.current = null;
      }
      testingNvidiaRef.current = false;
      setTestingNvidia(false);
    }
  }, [isFounder, nvidiaModel, nvidiaRemappedFrom]);

  const recipients = resolveCouncilTargets(input, mode, selectedMembers);
  const canSend = hasLoadedWorkspace && !sending && input.trim().length > 0 && recipients.length > 0;

  const send = async () => {
    const text = input.trim();
    if (!canSend) return;
    setSending(true);
    setInput("");
    const controller = new AbortController();
    const targetCount =
      mode === "debate"
        ? Math.max(1, rounds) * 2 + 1
        : recipients.length;
    const includesNvidia = recipients.includes("nvidia");
    const timeoutMs = computeCouncilClientTimeoutMs(targetCount, includesNvidia);
    const timer = window.setTimeout(() => controller.abort(), timeoutMs);
    try {
      const uiLang = lang === "mn" || lang === "ko" ? lang : "en";
      const res = await apiFetch("/api/ai-council", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        signal: controller.signal,
        body: JSON.stringify({
          action: "send",
          message: text,
          mode,
          maxRounds: rounds,
          selectedMembers,
          selectedMindIds,
          claudeModel,
          geminiModel,
          antigravityModel,
          nvidiaModel,
          antigravityMode,
          allowFreeFallback,
          lang: uiLang,
        }),
      });
      const data = (await res.json().catch(() => ({}))) as {
        messages?: CouncilStoredMessage[];
        members?: CouncilMemberStatus[];
        geminiDefaultModel?: string;
        antigravityDefaultModel?: string;
        geminiModelOptions?: string[];
        nvidiaDefaultModel?: string;
        nvidiaRemappedFrom?: string | null;
        usage?: { totalTokens?: number };
        error?: string;
      };
      if (!res.ok) throw new Error(data.error || `HTTP ${res.status} · REQUEST_ERROR`);
      if (data.messages?.length) {
        appendUniqueMessages(data.messages);
        if (data.messages.some((message) => message.meta?.actionPlan)) void loadTasks();
      }
      if (data.members?.length) setMembers(data.members);
      if (data.geminiModelOptions?.length) setGeminiModelOptions(data.geminiModelOptions);
      if (data.geminiDefaultModel) setGeminiModel(data.geminiDefaultModel);
      if (data.antigravityDefaultModel) setAntigravityModel(data.antigravityDefaultModel);
      if (data.nvidiaDefaultModel) setNvidiaModel(data.nvidiaDefaultModel);
      if ("nvidiaRemappedFrom" in data) setNvidiaRemappedFrom(data.nvidiaRemappedFrom ?? null);
      if (typeof data.usage?.totalTokens === "number") {
        setLastRoundTokens(data.usage.totalTokens);
      }
    } catch (err) {
      setInput(text);
      toast.error(
        controller.signal.aborted
          ? `Request timed out after ${Math.round(timeoutMs / 1000)}s`
          : err instanceof Error
            ? err.message
            : t.requestFailed,
      );
    } finally {
      window.clearTimeout(timer);
      setSending(false);
    }
  };

  const pending = (id: string) =>
    tasks.find((task) => task.id === id && task.status === "pending_approval");
  const approveActionPlan = async (msgId: string) => {
    const task = pending(msgId);
    if (
      approvingId ||
      !task ||
      !window.confirm(
        [t.approveAndRun + " · " + COUNCIL_LOCKED_BRANCH, task.taskPrompt].join("\n\n"),
      )
    )
      return;
    setApprovingId(msgId);
    try {
      const res = await apiFetch("/api/council-tasks", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "approve_and_queue",
          taskId: msgId,
          targetBranch: COUNCIL_LOCKED_BRANCH,
        }),
      });
      const data = (await res.json().catch(() => ({}))) as {
        task?: CouncilTaskView;
        error?: string;
      };
      if (!res.ok || !data.task) throw new Error(`HTTP ${res.status} · REQUEST_ERROR`);
      setTasks((prev) => [data.task!, ...prev.filter((x) => x.id !== data.task!.id)]);
      setTasksOpen(true);
      toast.success(t.taskQueued);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : t.requestFailed);
    } finally {
      setApprovingId(null);
    }
  };

  const runFullAudit = async () => {
    if (runningAudit) return;
    setRunningAudit(true);
    try {
      const res = await apiFetch("/api/council-tasks", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "create_audit",
          targetBranch: COUNCIL_LOCKED_BRANCH,
        }),
      });
      const data = (await res.json().catch(() => ({}))) as {
        task?: CouncilTaskView;
        error?: string;
      };
      if (!res.ok || !data.task) throw new Error(data.error || `HTTP ${res.status}`);
      setTasks((prev) => [data.task!, ...prev.filter((x) => x.id !== data.task!.id)]);
      setTasksOpen(true);
      toast.success(t.auditQueued);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : t.requestFailed);
    } finally {
      setRunningAudit(false);
    }
  };

  const handleSaveFlagshipKey = async () => {
    const trimmed = flagshipKeyInput.trim();
    if (!trimmed || savingFlagshipKey) return;
    setSavingFlagshipKey(true);
    try {
      await saveUserAiKey({
        data: {
          provider: COUNCIL_GEMINI_FLAGSHIP_PROVIDER,
          apiKey: trimmed,
          label: "Council Flagship Gemini",
          rank: 1,
          enabled: true,
          model: COUNCIL_DEFAULT_GEMINI_MODEL,
          costKind: "paid",
        },
      });
      setFlagshipKeyInput("");
      setFlagshipModalOpen(false);
      toast.success(t.flagshipKeySaved);
      void loadWorkspace();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : t.requestFailed);
    } finally {
      setSavingFlagshipKey(false);
    }
  };

  const cancelTask = async (taskId: string) => {
    try {
      const res = await apiFetch("/api/council-tasks", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "cancel", taskId }),
      });
      const data = (await res.json().catch(() => ({}))) as {
        task?: CouncilTaskView;
        error?: string;
      };
      if (!res.ok || !data.task) throw new Error(`HTTP ${res.status} · REQUEST_ERROR`);
      setTasks((prev) => prev.map((x) => (x.id === taskId ? data.task! : x)));
    } catch (err) {
      toast.error(err instanceof Error ? err.message : t.requestFailed);
    }
  };

  const retryMember = async (msg: CouncilStoredMessage) => {
    const memberId = msg.meta?.member;
    const prompt = msg.meta?.prompt;
    if (!memberId || !prompt || retryingKey) return;
    setRetryingKey(msg.id);
    const controller = new AbortController();
    const timeoutMs = computeCouncilClientTimeoutMs(1, memberId === "nvidia");
    const timer = window.setTimeout(() => controller.abort(), timeoutMs);
    try {
      const uiLang = lang === "mn" || lang === "ko" ? lang : "en";
      const res = await apiFetch("/api/ai-council", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        signal: controller.signal,
        body: JSON.stringify({
          action: "retry",
          message: prompt,
          mode: msg.meta?.mode ?? mode,
          retryMemberId: memberId,
          selectedMembers: [memberId],
          selectedMindIds,
          claudeModel,
          geminiModel,
          antigravityModel,
          nvidiaModel,
          antigravityMode,
          allowFreeFallback,
          lang: uiLang,
        }),
      });
      const data = (await res.json().catch(() => ({}))) as {
        messages?: CouncilStoredMessage[];
        usage?: { totalTokens?: number };
        error?: string;
      };
      if (!res.ok) throw new Error(data.error || `HTTP ${res.status} · REQUEST_ERROR`);
      if (data.messages?.length) {
        appendUniqueMessages(data.messages);
        if (data.messages.some((message) => message.meta?.actionPlan)) void loadTasks();
      }
      if (typeof data.usage?.totalTokens === "number") {
        setLastRoundTokens(data.usage.totalTokens);
      }
    } catch (err) {
      toast.error(
        controller.signal.aborted
          ? `Retry timed out after ${Math.round(timeoutMs / 1000)}s`
          : err instanceof Error
            ? err.message
            : t.requestFailed,
      );
    } finally {
      window.clearTimeout(timer);
      setRetryingKey(null);
    }
  };

  const clearRoom = async () => {
    if (!window.confirm(t.clearConfirm)) return;
    try {
      const res = await apiFetch("/api/ai-council", { method: "DELETE" });
      if (!res.ok) throw new Error(`HTTP ${res.status} · REQUEST_ERROR`);
      setMessages([]);
      setLastRoundTokens(null);
      toast.success(t.clearedToast);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : t.requestFailed);
    }
  };

  if (authLoading)
    return (
      <div role="status" className="p-6">
        {t.loading}
      </div>
    );
  if (!isAuthenticated || !isFounder) {
    return (
      <div className="mx-auto flex min-h-screen supports-[height:100dvh]:min-h-[100dvh] max-w-lg flex-col items-center justify-center gap-4 px-4 text-center">
        <div className="flex h-12 w-12 items-center justify-center rounded-full bg-destructive/15 text-destructive">
          <ShieldAlert className="h-6 w-6" />
        </div>
        <h1 className="text-lg font-semibold text-foreground">{t.founderOnlyTitle}</h1>
        <p className="text-sm text-muted-foreground">{t.founderOnlyBody}</p>
        <Link
          to="/chats"
          className="inline-flex min-h-[44px] items-center gap-2 rounded-xl border border-border px-4 py-2 text-sm font-medium text-foreground hover:bg-muted"
        >
          <ArrowLeft className="h-4 w-4" />
          {t.backToChats}
        </Link>
      </div>
    );
  }

  const readyCount = members.filter((m) => m.ready).length;
  const claudeStatus = members.find((m) => m.id === "claude");
  const nvidiaStatus = members.find((m) => m.id === "nvidia");
  const showMissingKeyBanner =
    hasLoadedWorkspace &&
    ((claudeStatus && !claudeStatus.ready) || (nvidiaStatus && !nvidiaStatus.ready));

  const planMessage = [...messages]
    .reverse()
    .find((msg) => msg.meta?.actionPlan && pending(msg.id));
  const panel =
    "absolute inset-y-0 z-30 min-h-0 min-w-0 max-w-[90%] overflow-y-auto overflow-x-hidden overscroll-y-contain bg-muted px-3 pt-[max(1rem,env(safe-area-inset-top))] pb-[max(1rem,env(safe-area-inset-bottom))] space-y-3 xl:static xl:block xl:shrink-0 [overflow-wrap:anywhere]";
  return (
    <div
      className="relative flex min-h-0 min-w-0 h-screen supports-[height:100dvh]:h-[100dvh] w-full overflow-hidden bg-background text-foreground"
      onKeyDown={(e) => {
        if (e.key === "Escape") {
          setDrawer(null);
          setMobileNavOpen(false);
          setProfileMenuOpen(false);
        }
      }}
    >
      <aside
        aria-label="Workspace navigation"
        className={`hidden shrink-0 flex-col justify-between border-r border-border bg-card/60 px-2 pb-[max(0.75rem,env(safe-area-inset-bottom))] pt-[max(0.75rem,env(safe-area-inset-top))] transition-[width] duration-150 lg:flex ${navCollapsed ? "w-[64px]" : "w-[216px]"}`}
      >
        <div className="space-y-3">
          <div
            className={`flex items-center px-1 ${navCollapsed ? "justify-center" : "justify-between"}`}
          >
            {!navCollapsed && (
              <Link to="/" className="truncate px-1.5 text-sm font-bold tracking-tight text-foreground">
                Evermind
              </Link>
            )}
            <button
              type="button"
              aria-label={navCollapsed ? "Expand navigation" : "Collapse navigation"}
              title={navCollapsed ? "Expand navigation" : "Collapse navigation"}
              onClick={() => setNavCollapsed((c) => !c)}
              className="flex h-8 w-8 items-center justify-center rounded-lg text-muted-foreground hover:bg-muted hover:text-foreground"
            >
              {navCollapsed ? (
                <PanelLeftOpen className="h-4 w-4" />
              ) : (
                <PanelLeftClose className="h-4 w-4" />
              )}
            </button>
          </div>
          {renderNavLinks(navCollapsed)}
        </div>
        {renderProfileFooter(navCollapsed)}
      </aside>
      {mobileNavOpen && (
        <>
          <button
            type="button"
            aria-label="Close navigation"
            className="absolute inset-0 z-40 bg-black/50 lg:hidden"
            onClick={() => setMobileNavOpen(false)}
          />
          <aside
            aria-label="Mobile navigation"
            className="absolute inset-y-0 left-0 z-50 flex w-[236px] max-w-[85%] flex-col justify-between border-r border-border bg-card px-3 pb-[max(1rem,env(safe-area-inset-bottom))] pt-[max(1rem,env(safe-area-inset-top))] shadow-xl lg:hidden"
          >
            <div className="space-y-3">
              <div className="flex items-center justify-between px-1">
                <Link
                  to="/"
                  onClick={() => setMobileNavOpen(false)}
                  className="text-sm font-bold tracking-tight text-foreground"
                >
                  Evermind
                </Link>
                <button
                  type="button"
                  aria-label="Close navigation"
                  onClick={() => setMobileNavOpen(false)}
                  className="flex h-8 w-8 items-center justify-center rounded-lg text-muted-foreground hover:bg-muted hover:text-foreground"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>
              {renderNavLinks(false, () => setMobileNavOpen(false))}
            </div>
            {renderProfileFooter(false, () => setMobileNavOpen(false))}
          </aside>
        </>
      )}
      {drawer && (
        <button
          aria-label="Close"
          className="absolute inset-0 z-20 bg-black/50 xl:hidden"
          onClick={() => setDrawer(null)}
        />
      )}
      <aside
        aria-label="Agents"
        className={`${panel} left-0 w-[272px] border-r ${drawer === "left" ? "block" : "hidden"} ${left ? "" : "xl:!hidden"}`}
      >
        <div className="flex justify-between items-center text-sm font-semibold">
          Agents · {readyCount}/5{" "}
          <button aria-label="Close agents" className="p-2" onClick={() => toggle("left")}>
            <X size={16} />
          </button>
        </div>
        <div className="grid grid-cols-1 gap-2">
          {members.map((status) => {
            const def = getCouncilMember(status.id);
            const selected = selectedMembers.includes(status.id);
            const activeModel =
              status.id === "gemini"
                ? geminiModel
                : status.id === "antigravity"
                  ? antigravityMode === "bridge"
                    ? `bridge · ${connectorCount} conn`
                    : antigravityModel
                  : status.id === "claude"
                    ? claudeModel
                    : status.id === "nvidia"
                      ? nvidiaModel
                      : status.model;
            const displayReady =
              hasLoadedWorkspace &&
              (status.ready || (status.id === "antigravity" && antigravityMode === "bridge"));
            return (
              <button
                key={status.id}
                role="checkbox"
                aria-checked={selected}
                type="button"
                title={`${def.label}${activeModel ? ` · ${activeModel}` : ""}`}
                onClick={() => toggleMember(status.id)}
                className={`flex min-h-[60px] min-w-0 items-center gap-1.5 rounded-xl border px-2 py-1 text-left transition-colors ${
                  selected && hasLoadedWorkspace
                    ? `${def.accentBorderClass} bg-card ring-1 ring-primary/20`
                    : "border-border bg-muted/20 opacity-80"
                }`}
              >
                <span
                  className={`flex h-6 w-6 shrink-0 items-center justify-center rounded-full text-[10px] font-bold ring-1 ${def.avatarClass}`}
                >
                  {def.shortLabel}
                </span>
                <span className="min-w-0 flex-1">
                  <span className="flex items-center gap-1">
                    <span className="whitespace-nowrap text-[11px] font-semibold leading-tight text-foreground sm:text-xs">
                      {def.label}
                    </span>
                    <span className="ml-auto h-4 w-4 rounded border border-muted-foreground">
                      {selected && <Check size={14} />}
                    </span>
                  </span>
                  <span
                    className={`block break-all text-[11px] [overflow-wrap:anywhere] ${
                      !hasLoadedWorkspace
                        ? "text-muted-foreground"
                        : displayReady
                          ? "text-emerald-600 dark:text-emerald-400"
                          : "text-amber-600 dark:text-amber-400"
                    }`}
                  >
                    {!hasLoadedWorkspace
                      ? "…"
                      : status.id === "antigravity" && antigravityMode === "bridge"
                        ? t.antigravityBridge
                        : status.ready
                          ? activeModel || (status.source === "secret" ? t.readySecret : t.ready)
                          : t.needsKey}
                  </span>
                  {hasLoadedWorkspace && status.id === "nvidia" && nvidiaRemappedFrom && (
                    <span className="mt-0.5 block text-[10px] text-amber-700 dark:text-amber-300">
                      Legacy model remapped
                    </span>
                  )}
                </span>
              </button>
            );
          })}
        </div>
        {hasLoadedWorkspace && claudeStatus?.ready && (
          <span className="inline-flex items-center rounded-full bg-muted px-2.5 py-1 text-[11px]">
            Claude ·{" "}
            {claudeStatus.source === "edge"
              ? "Supabase Secrets"
              : claudeStatus.source === "byok"
                ? "BYOK"
                : "Pages Secrets"}
          </span>
        )}
        {showMissingKeyBanner && (
          <div className="flex flex-col gap-1 rounded-xl border border-amber-500/40 bg-amber-500/10 px-3 py-1.5 text-[11px] text-amber-800 dark:text-amber-300">
            {claudeStatus && !claudeStatus.ready && (
              <span className="flex items-center gap-1.5">
                <KeyRound className="h-3.5 w-3.5 shrink-0" />
                {t.claudeSecretNeeded}
              </span>
            )}
            {nvidiaStatus && !nvidiaStatus.ready && (
              <span className="flex items-center gap-1.5">
                <KeyRound className="h-3.5 w-3.5 shrink-0" />
                {t.nvidiaSecretNeeded}
              </span>
            )}
          </div>
        )}
        <div className="flex flex-wrap items-center gap-1.5">
          <div className="inline-flex flex-wrap rounded-xl border border-border bg-muted/40 p-0.5">
            {(["mention", "roundtable", "debate"] as const).map((m) => (
              <button
                key={m}
                type="button"
                onClick={() => setMode(m)}
                className={`min-h-[36px] rounded-lg px-1.5 text-xs font-medium transition-colors ${
                  mode === m
                    ? "bg-primary text-primary-foreground"
                    : "text-muted-foreground hover:text-foreground"
                }`}
              >
                {m === "mention"
                  ? t.modeMention
                  : m === "roundtable"
                    ? t.modeRoundtable
                    : t.modeDebate}
              </button>
            ))}
          </div>
          {mode === "debate" && (
            <label className="inline-flex items-center gap-1 text-xs">
              {lang === "mn" ? "Үе" : lang === "ko" ? "라운드" : "Rounds"}
              <select
                value={rounds}
                onChange={(e) => setRounds(Number(e.target.value))}
                className="min-h-9 rounded-lg border bg-background px-2 text-base"
              >
                {[1, 2, 3].map((n) => (
                  <option key={n} value={n}>
                    {n}
                  </option>
                ))}
              </select>
            </label>
          )}
          <button
            type="button"
            onClick={() => setAntigravityMode((prev) => (prev === "direct" ? "bridge" : "direct"))}
            title={t.antigravityModeLabel}
            className={`inline-flex min-h-[36px] items-center gap-1 rounded-xl border px-2.5 text-xs font-medium transition-colors ${
              antigravityMode === "bridge"
                ? "border-violet-500/60 bg-violet-500/15 text-violet-700 dark:text-violet-300"
                : "border-border text-muted-foreground hover:bg-muted hover:text-foreground"
            }`}
          >
            AG: {antigravityMode === "bridge" ? t.antigravityBridge : t.antigravityDirect}
          </button>
          <button
            type="button"
            onClick={() => setAllowFreeFallback((prev) => !prev)}
            className={`inline-flex min-h-[34px] items-center gap-1 rounded-xl border px-2.5 text-xs font-medium transition-colors ${
              allowFreeFallback
                ? "border-amber-500/60 bg-amber-500/15 text-amber-800 dark:text-amber-300"
                : "border-border text-muted-foreground hover:bg-muted hover:text-foreground"
            }`}
          >
            {allowFreeFallback ? "✓ " : ""}
            {t.allowFreeFallback}
          </button>
          <button
            type="button"
            onClick={() => setFlagshipModalOpen(true)}
            className="inline-flex min-h-[34px] items-center gap-1 rounded-xl border border-border px-2.5 text-xs text-muted-foreground hover:bg-muted hover:text-foreground"
          >
            <KeyRound className="h-3.5 w-3.5" />
            {flagshipGeminiConfigured ? t.flagshipKeyReady : t.addKey}
          </button>
        </div>
        <p className=" text-[11px] text-muted-foreground ">
          {mode === "mention"
            ? t.modeMentionHint
            : mode === "roundtable"
              ? t.modeRoundtableHint
              : t.modeDebateHint}
        </p>
      </aside>
      <div className="flex min-h-0 min-w-0 flex-1 flex-col">
        <header className="shrink-0 border-b border-border bg-background/95 px-3 pb-2 pt-[max(0.625rem,env(safe-area-inset-top))] backdrop-blur sm:px-5">
          <div>
            <div className="flex items-center justify-between gap-2">
              <div className="flex min-w-0 items-center gap-2">
                <button
                  type="button"
                  aria-label="Open navigation"
                  onClick={() => setMobileNavOpen(true)}
                  className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border border-border text-muted-foreground hover:bg-muted hover:text-foreground lg:hidden"
                >
                  <Menu className="h-4 w-4" />
                </button>
                <Link
                  to="/chats"
                  aria-label="Back"
                  className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full text-muted-foreground hover:bg-muted hover:text-foreground"
                >
                  <ArrowLeft className="h-5 w-5" />
                </Link>
                <div className="min-w-0">
                  <div className="flex items-center gap-2">
                    <h1 className="truncate text-base font-semibold">{t.title}</h1>
                    <span className="hidden sm:inline-flex shrink-0 items-center gap-1 rounded-full bg-primary/15 px-2 py-0.5 text-[10px] font-semibold text-primary">
                      <ShieldCheck className="h-3 w-3" />
                      {t.founderBadge}
                    </span>
                  </div>
                  <p className="truncate text-xs text-muted-foreground">
                    {!hasLoadedWorkspace
                      ? `${t.loadingModels} · ${COUNCIL_LOCKED_BRANCH}`
                      : `${readyCount}/${COUNCIL_MEMBERS.length} ${t.ready} · ${COUNCIL_LOCKED_BRANCH}${
                          lastRoundTokens !== null ? ` · ${t.roundTokens(lastRoundTokens)}` : ""
                        }`}
                  </p>
                </div>
              </div>
              <div className="flex shrink-0 items-center gap-1.5">
                <button
                  aria-label="Toggle agents"
                  className="rounded-lg border p-2"
                  onClick={() => toggle("left")}
                >
                  <Users size={16} />
                </button>
                <button
                  aria-label="Toggle tools"
                  className="rounded-lg border p-2"
                  onClick={() => toggle("right")}
                >
                  <GitBranch size={16} />
                </button>
                <Link
                  to="/chats/assistant"
                  aria-label={t.openAssistant}
                  className="inline-flex min-h-[36px] items-center gap-1 rounded-xl border border-border px-2.5 text-xs font-medium text-muted-foreground hover:bg-muted hover:text-foreground"
                >
                  <MessageSquare className="h-3.5 w-3.5" />
                  <span className="hidden sm:inline">{t.openAssistant}</span>
                </Link>
                <button
                  type="button"
                  onClick={() => void clearRoom()}
                  aria-label={t.clearChat}
                  title={t.clearChat}
                  className="flex h-9 px-2 gap-1 shrink-0 items-center justify-center rounded-full text-muted-foreground hover:bg-muted hover:text-destructive"
                >
                  <span className="hidden lg:inline text-xs">{t.clearChat}</span>
                  <Trash2 className="h-4 w-4" />
                </button>
              </div>
            </div>
          </div>
          {controlCenter && (
            <div className="mt-2 flex flex-wrap items-center gap-1.5 text-[11px] text-muted-foreground">
              <span className="inline-flex items-center gap-1 rounded-full border border-border bg-card px-2 py-0.5 font-mono">
                {controlCenter.branch}
                {controlCenter.commitSha ? ` · ${controlCenter.commitSha.slice(0, 8)}` : ""}
              </span>
              <span
                className={`inline-flex items-center rounded-full px-2 py-0.5 font-medium ${
                  controlCenter.dbStatus === "ok"
                    ? "bg-emerald-500/15 text-emerald-700 dark:text-emerald-300"
                    : "bg-destructive/15 text-destructive"
                }`}
              >
                DB: {controlCenter.dbStatus}
              </span>
              <span
                className={`inline-flex items-center rounded-full px-2 py-0.5 font-medium ${
                  controlCenter.bridge.state === "online"
                    ? "bg-emerald-500/15 text-emerald-700 dark:text-emerald-300"
                    : "bg-amber-500/15 text-amber-800 dark:text-amber-300"
                }`}
              >
                {controlCenter.bridge.state === "online"
                  ? t.bridgeOnline(controlCenter.bridge.secondsAgo ?? 0)
                  : controlCenter.bridge.state === "schema_missing"
                    ? t.bridgeSchemaMissing
                    : t.bridgeOffline}
              </span>
              <span className="inline-flex items-center rounded-full bg-muted px-2 py-0.5 tabular-nums">
                Tasks:{" "}
                {controlCenter.operations.councilTasks.state === "error"
                  ? `err(${controlCenter.operations.councilTasks.code ?? "?"})`
                  : `${controlCenter.operations.councilTasks.count}${controlCenter.operations.councilTasks.failedCount ? `/${controlCenter.operations.councilTasks.failedCount}!` : ""}`}
              </span>
              <span className="inline-flex items-center rounded-full bg-muted px-2 py-0.5 tabular-nums">
                Runs:{" "}
                {controlCenter.operations.agentRuns.state === "error"
                  ? `err(${controlCenter.operations.agentRuns.code ?? "?"})`
                  : `${controlCenter.operations.agentRuns.count}${controlCenter.operations.agentRuns.failedCount ? `/${controlCenter.operations.agentRuns.failedCount}!` : ""}`}
              </span>
              <span className="inline-flex items-center rounded-full bg-muted px-2 py-0.5 tabular-nums">
                Mining:{" "}
                {controlCenter.operations.miningJobs.state === "error"
                  ? `err(${controlCenter.operations.miningJobs.code ?? "?"})`
                  : `${controlCenter.operations.miningJobs.count}${controlCenter.operations.miningJobs.failedCount ? `/${controlCenter.operations.miningJobs.failedCount}!` : ""}`}
              </span>
            </div>
          )}
        </header>

        <main className="min-h-0 min-w-0 overscroll-y-contain [overflow-wrap:anywhere] flex-1 overflow-y-auto px-3 py-3 sm:px-5">
          <div className="w-full space-y-3 pb-4">
            {(historyUnavailable || (workspaceError && hasLoadedWorkspace)) && (
              <button
                className="rounded-lg border p-2 text-xs"
                onClick={() => void loadWorkspace()}
              >
                {workspaceError || "HISTORY_UNAVAILABLE"} · {t.loadRetry}
              </button>
            )}
            {loading && !hasLoadedWorkspace ? (
              <div className="flex flex-col items-center justify-center gap-2 py-20 text-sm text-muted-foreground">
                <Loader2 className="h-5 w-5 animate-spin text-primary" />
                <span>{t.loading}</span>
              </div>
            ) : workspaceError && !hasLoadedWorkspace ? (
              <div className="mx-auto flex max-w-md flex-col items-center gap-3 rounded-2xl border border-destructive/40 bg-destructive/10 p-6 text-center">
                <AlertTriangle className="h-6 w-6 text-destructive" />
                <p className="text-sm font-medium text-foreground">{workspaceError}</p>
                <Button
                  type="button"
                  variant="outline"
                  onClick={() => void loadWorkspace()}
                  className="min-h-[40px] gap-1.5"
                >
                  <RefreshCw className="h-4 w-4" />
                  {t.loadRetry}
                </Button>
              </div>
            ) : messages.length === 0 ? (
              <div className="mx-auto max-w-md space-y-3 rounded-2xl border border-border bg-card p-6 text-center">
                <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-full bg-primary/15 text-primary">
                  <Users className="h-6 w-6" />
                </div>
                <h2 className="text-base font-semibold text-foreground">{t.welcomeTitle}</h2>
                <p className="text-sm text-muted-foreground">{t.welcomeBody}</p>
              </div>
            ) : (
              messages.map((msg) => {
                if (msg.role === "user") {
                  return (
                    <div key={msg.id} className="group flex items-end justify-end gap-1.5">
                      <CopyButton
                        text={msg.text}
                        className="shrink-0 opacity-70 hover:opacity-100"
                        label="Copy message"
                      />
                      <div className="max-w-[85%] rounded-2xl rounded-br-sm bg-primary px-3.5 py-2.5 text-sm text-primary-foreground">
                        <p className="whitespace-pre-wrap break-words">{msg.text}</p>
                      </div>
                    </div>
                  );
                }
                const memberDef = getCouncilMember(msg.meta?.member ?? "gemini");
                const isError = msg.meta?.status === "error";
                const isMissingKey = msg.meta?.status === "needs_key";
                const actionPlan = msg.meta?.actionPlan;
                return (
                  <div
                    key={msg.id}
                    className={`flex items-start gap-2.5 rounded-2xl border bg-card p-3 ${memberDef.accentBorderClass}`}
                  >
                    <span
                      className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-full text-xs font-bold ring-1 ${memberDef.avatarClass}`}
                    >
                      {memberDef.shortLabel}
                    </span>
                    <div className="min-w-0 flex-1 space-y-1.5">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <span className="text-sm font-semibold text-foreground">
                          {memberDef.label}
                        </span>
                        {msg.meta?.debateRole && (
                          <span className="rounded-full bg-primary/15 px-2 py-0.5 text-[10px] font-semibold uppercase text-primary">
                            {t.debateRole[msg.meta.debateRole]}
                          </span>
                        )}
                        <span
                          className={`rounded-full px-2 py-0.5 text-[10px] font-medium ${memberDef.badgeClass}`}
                        >
                          {pickCopy(memberDef.role, lang)}
                        </span>
                        {msg.meta?.isSynthesis && (
                          <span className="rounded-full bg-primary/15 px-2 py-0.5 text-[10px] font-semibold text-primary">
                            {t.synthesis}
                          </span>
                        )}
                        {msg.meta?.model && (
                          <span className="rounded bg-muted px-1.5 py-0.5 font-mono text-[10px] text-muted-foreground">
                            {msg.meta.model}
                          </span>
                        )}
                        {msg.meta?.fellBackFrom && msg.meta?.model && (
                          <span className="rounded-full bg-amber-500/15 px-2 py-0.5 text-[10px] font-medium text-amber-800 dark:text-amber-300">
                            {t.fallbackBadge(msg.meta.fellBackFrom, msg.meta.model)}
                          </span>
                        )}
                        {msg.meta?.status === "ok" && (
                          <span className="rounded bg-muted px-1.5 py-0.5 text-[10px] tabular-nums text-muted-foreground">
                            {t.tokens(msg.meta.inputTokens ?? 0, msg.meta.outputTokens ?? 0)}
                          </span>
                        )}
                        {!isError && !isMissingKey && msg.text.trim() && (
                          <CopyButton
                            text={msg.text}
                            className="ml-auto shrink-0"
                            label={`Copy ${memberDef.label} reply`}
                          />
                        )}
                      </div>

                      {isMissingKey ? (
                        <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-amber-500/40 bg-amber-500/10 p-2.5 text-xs">
                          <span className="flex items-center gap-1.5 text-foreground">
                            <KeyRound className="h-3.5 w-3.5 shrink-0 text-amber-600 dark:text-amber-400" />
                            {msg.meta?.error || t.needsKey}
                          </span>
                          <Link
                            to="/keys"
                            className="inline-flex min-h-[34px] items-center rounded-lg bg-primary px-2.5 text-xs font-medium text-primary-foreground"
                          >
                            {t.addKey}
                          </Link>
                        </div>
                      ) : isError ? (
                        <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-destructive/40 bg-destructive/10 p-2.5 text-xs">
                          <span className="flex items-center gap-1.5 break-words text-destructive">
                            <AlertTriangle className="h-3.5 w-3.5 shrink-0" />
                            {msg.meta?.error || t.requestFailed}
                          </span>
                          {msg.meta?.prompt && (
                            <Button
                              type="button"
                              size="sm"
                              variant="outline"
                              disabled={retryingKey === msg.id}
                              onClick={() => void retryMember(msg)}
                              className="h-8 gap-1 text-xs"
                            >
                              {retryingKey === msg.id ? (
                                <Loader2 className="h-3.5 w-3.5 animate-spin" />
                              ) : (
                                <RotateCcw className="h-3.5 w-3.5" />
                              )}
                              {retryingKey === msg.id ? t.retrying : t.retry}
                            </Button>
                          )}
                        </div>
                      ) : (
                        <div className="prose prose-sm max-w-none text-foreground dark:prose-invert">
                          <MessageResponse>{msg.text}</MessageResponse>
                        </div>
                      )}

                      {actionPlan && pending(msg.id) && (
                        <div className="mt-2 space-y-2 rounded-xl border border-primary/35 bg-primary/5 p-3">
                          <div className="flex flex-wrap items-center justify-between gap-2">
                            <div className="min-w-0">
                              <p className="flex items-center gap-1.5 text-xs font-semibold text-primary">
                                <CheckCircle2 className="h-3.5 w-3.5" />
                                {t.actionPlanTitle}: {actionPlan.title}
                              </p>
                              <p className="text-[10px] text-muted-foreground">{t.branchLocked}</p>
                            </div>
                            <Button
                              type="button"
                              size="sm"
                              disabled={approvingId === msg.id}
                              onClick={() => void approveActionPlan(msg.id)}
                              className="min-h-[38px] gap-1.5 text-xs"
                            >
                              {approvingId === msg.id ? (
                                <Loader2 className="h-3.5 w-3.5 animate-spin" />
                              ) : (
                                <Play className="h-3.5 w-3.5" />
                              )}
                              {approvingId === msg.id ? t.approving : t.approveAndRun}
                            </Button>
                          </div>
                        </div>
                      )}
                    </div>
                  </div>
                );
              })
            )}
            <div ref={endRef} />
          </div>
        </main>

        <footer className="shrink-0 border-t border-border bg-background/95 px-3 pb-[max(0.625rem,env(safe-area-inset-bottom))] pt-2 backdrop-blur sm:px-5">
          <div className="w-full">
            <div className="mb-1.5 flex flex-wrap items-center justify-between gap-1.5">
              <div className="flex flex-wrap gap-1.5">
                {COUNCIL_MEMBERS.map((m) => (
                  <button
                    key={m.id}
                    type="button"
                    onClick={() => insertMention(m.handle)}
                    className={`inline-flex min-h-[28px] items-center rounded-full px-2.5 text-[11px] font-medium transition-opacity hover:opacity-85 ${m.badgeClass}`}
                  >
                    {m.handle}
                  </button>
                ))}
              </div>
              <span className="hidden text-[10px] text-muted-foreground sm:inline">
                {t.composerHint}
              </span>
            </div>
            {hasLoadedWorkspace && (
              <p aria-live="polite" className="mb-1.5 break-words text-xs text-muted-foreground">
                {recipients.length
                  ? `${t.recipients} · ${recipients.map((id) => getCouncilMember(id).handle).join(", ")}`
                  : t.chooseAgent}
                {recipients.includes("claude") && <strong className="ml-2 text-foreground">{t.claudeCost}</strong>}
              </p>
            )}
            <div className="flex items-end gap-2">
              <textarea
                ref={textareaRef}
                rows={1}
                value={input}
                onChange={(e) => setInput(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === "Enter" && !e.nativeEvent.isComposing && !e.shiftKey) {
                    e.preventDefault();
                    void send();
                  }
                }}
                placeholder={t.composerPh}
                disabled={sending}
                className="max-h-40 min-h-[44px] flex-1 resize-none rounded-xl border border-border bg-card px-3 py-2.5 min-w-0 text-base leading-5 text-foreground outline-none focus:border-primary sm:text-sm"
              />
              <Button
                type="button"
                aria-label={t.send}
                disabled={!canSend}
                onClick={() => void send()}
                className="h-11 shrink-0 gap-1.5 px-4"
              >
                {sending ? (
                  <Loader2 className="h-4 w-4 animate-spin" />
                ) : (
                  <Send className="h-4 w-4" />
                )}
                <span className="hidden sm:inline">{sending ? t.sending : t.send}</span>
              </Button>
            </div>
          </div>
        </footer>
      </div>

      <aside
        aria-label="Tools"
        className={`${panel} right-0 w-[340px] border-l ${drawer === "right" ? "block" : "hidden"} ${right ? "" : "xl:!hidden"}`}
      >
        <div className="flex items-center justify-between gap-1.5">
          <div
            role="tablist"
            aria-label="Right panel views"
            className="inline-flex min-w-0 flex-1 rounded-xl border border-border bg-card p-0.5"
          >
            <button
              type="button"
              role="tab"
              aria-selected={rightTab === "tasks"}
              onClick={() => {
                setRightTab("tasks");
                void loadTasks();
              }}
              className={`inline-flex min-h-[32px] flex-1 items-center justify-center gap-1 rounded-lg px-2 text-xs font-medium transition-colors ${
                rightTab === "tasks"
                  ? "bg-primary text-primary-foreground"
                  : "text-muted-foreground hover:text-foreground"
              }`}
            >
              <GitBranch className="h-3.5 w-3.5 shrink-0" />
              <span className="truncate">Tasks</span>
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={rightTab === "models"}
              onClick={() => setRightTab("models")}
              className={`inline-flex min-h-[32px] flex-1 items-center justify-center gap-1 rounded-lg px-2 text-xs font-medium transition-colors ${
                rightTab === "models"
                  ? "bg-primary text-primary-foreground"
                  : "text-muted-foreground hover:text-foreground"
              }`}
            >
              <Cpu className="h-3.5 w-3.5 shrink-0" />
              <span className="truncate">Models</span>
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={rightTab === "preview"}
              onClick={() => setRightTab("preview")}
              className={`inline-flex min-h-[32px] flex-1 items-center justify-center gap-1 rounded-lg px-2 text-xs font-medium transition-colors ${
                rightTab === "preview"
                  ? "bg-primary text-primary-foreground"
                  : "text-muted-foreground hover:text-foreground"
              }`}
            >
              <Eye className="h-3.5 w-3.5 shrink-0" />
              <span className="truncate">Preview</span>
            </button>
          </div>
          <button aria-label="Close tools" className="shrink-0 p-1.5" onClick={() => toggle("right")}>
            <X size={16} />
          </button>
        </div>

        {rightTab === "preview" ? (
          <div className="space-y-2.5">
            <div className="flex items-center gap-1.5">
              <select
                value={safePreviewPath}
                onChange={(e) => setPreviewRoute(safePreviewSrc(e.target.value))}
                aria-label="Preview route"
                className="h-9 min-w-0 flex-1 rounded-lg border border-border bg-background px-2 font-mono text-base text-foreground outline-none focus:border-primary sm:text-xs"
              >
                {ALLOWED_PREVIEW_ROUTES.map((route) => (
                  <option key={route.value} value={route.value}>
                    {route.label}
                  </option>
                ))}
              </select>
              <button
                type="button"
                onClick={() => setPreviewKey((k) => k + 1)}
                aria-label="Refresh preview"
                title="Refresh preview"
                className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border border-border bg-background text-muted-foreground hover:bg-muted hover:text-foreground"
              >
                <RefreshCw className="h-3.5 w-3.5" />
              </button>
              <a
                href={safePreviewPath}
                target="_blank"
                rel="noopener noreferrer"
                aria-label="Open preview in new tab"
                title="Open in new tab"
                className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border border-border bg-background text-muted-foreground hover:bg-muted hover:text-foreground"
              >
                <ExternalLink className="h-3.5 w-3.5" />
              </a>
            </div>
            <iframe
              key={`${safePreviewPath}-${previewKey}`}
              src={safePreviewPath}
              sandbox="allow-scripts allow-same-origin allow-forms allow-popups"
              title="Evermind Live Preview"
              className="h-[520px] w-full rounded-xl border border-border bg-background"
            />
            <p className="text-[11px] text-muted-foreground">
              Sandboxed same-origin preview of live routes. Recursive /chats/council nesting is blocked.
            </p>
          </div>
        ) : rightTab === "models" ? (
          <div className="space-y-2">
            <p className="text-xs font-semibold text-foreground">{t.modelOverridesLabel}</p>
            <div className="grid grid-cols-1 gap-2 rounded-xl border border-border bg-card p-2.5">
              <label className="space-y-1 text-[11px] text-muted-foreground">
                <span className="font-medium text-foreground">Gemini</span>
                <select
                  value={geminiModel}
                  onChange={(e) => setGeminiModel(e.target.value)}
                  aria-label="Gemini model"
                  className="h-9 w-full rounded-lg border border-border bg-background px-2 font-mono text-base sm:text-sm text-foreground outline-none focus:border-primary"
                >
                  {geminiModelOptions.map((model) => (
                    <option key={model} value={model}>
                      {model}
                    </option>
                  ))}
                </select>
              </label>
              <label className="space-y-1 text-[11px] text-muted-foreground">
                <span className="font-medium text-foreground">Antigravity</span>
                <select
                  value={antigravityModel}
                  onChange={(e) => setAntigravityModel(e.target.value)}
                  aria-label="Antigravity model"
                  disabled={antigravityMode === "bridge"}
                  className="h-9 w-full rounded-lg border border-border bg-background px-2 font-mono text-base sm:text-sm text-foreground outline-none focus:border-primary disabled:opacity-50"
                >
                  {geminiModelOptions.map((model) => (
                    <option key={model} value={model}>
                      {model}
                    </option>
                  ))}
                </select>
              </label>
              <label className="space-y-1 text-[11px] text-muted-foreground">
                <span className="font-medium text-foreground">Claude</span>
                <select
                  value={claudeModel}
                  onChange={(e) => setClaudeModel(e.target.value)}
                  aria-label="Claude model"
                  className="h-9 w-full rounded-lg border border-border bg-background px-2 font-mono text-base sm:text-sm text-foreground outline-none focus:border-primary"
                >
                  {[
                    ...new Set(
                      claudeStatus?.source === "edge"
                        ? [claudeStatus.model!, "claude-sonnet-4-6", "claude-opus-4-6"]
                        : [claudeModel, ...COUNCIL_CLAUDE_MODEL_OPTIONS],
                    ),
                  ].map((model) => (
                    <option key={model} value={model}>
                      {model}
                    </option>
                  ))}
                </select>
              </label>
              <label className="space-y-1 text-[11px] text-muted-foreground">
                <span className="font-medium text-foreground">NVIDIA NIM</span>
                <select
                  value={nvidiaModel}
                  onChange={(e) => setNvidiaModel(e.target.value)}
                  aria-label="NVIDIA model"
                  className="h-9 w-full rounded-lg border border-border bg-background px-2 font-mono text-base sm:text-sm text-foreground outline-none focus:border-primary"
                >
                  {[...new Set([nvidiaModel, ...COUNCIL_NVIDIA_MODEL_OPTIONS])].map((model) => (
                    <option key={model} value={model}>
                      {model}
                    </option>
                  ))}
                </select>
              </label>
              {nvidiaRemappedFrom && (
                <p className="rounded-lg border border-amber-500/40 bg-amber-500/10 px-2.5 py-1.5 text-[11px] leading-snug text-amber-800 dark:text-amber-300 [overflow-wrap:anywhere]">
                  {t.nvidiaLegacyRemapNotice}
                </p>
              )}
              {isFounder && (
                <div className="space-y-2 border-t border-border/70 pt-2">
                  <div className="flex flex-wrap items-center gap-2">
                    <Button
                      type="button"
                      size="sm"
                      variant="outline"
                      disabled={testingNvidia}
                      onClick={() => void runNvidiaDiagnostic()}
                      className="min-h-[36px] flex-1 gap-1.5 text-xs"
                    >
                      {testingNvidia ? (
                        <Loader2 className="h-3.5 w-3.5 animate-spin" />
                      ) : (
                        <Cpu className="h-3.5 w-3.5" />
                      )}
                      {testingNvidia ? t.testingNvidiaConnection : t.testNvidiaConnection}
                    </Button>
                    <Link
                      to="/keys"
                      className="inline-flex min-h-[36px] items-center gap-1 rounded-lg border border-border px-2.5 text-[11px] text-muted-foreground hover:bg-muted hover:text-foreground"
                    >
                      <KeyRound className="h-3.5 w-3.5" />
                      {t.addKey}
                    </Link>
                  </div>
                  {nvidiaDiagnostic && (
                    <div
                      role="status"
                      data-testid="nvidia-diagnostic-result"
                      className={`min-w-0 space-y-1 rounded-lg border p-2.5 font-mono text-[11px] leading-relaxed [overflow-wrap:anywhere] ${
                        nvidiaDiagnostic.ok
                          ? "border-emerald-500/40 bg-emerald-500/10 text-emerald-900 dark:text-emerald-200"
                          : "border-destructive/40 bg-destructive/10 text-destructive"
                      }`}
                    >
                      <p className="font-sans text-xs font-semibold">
                        {nvidiaDiagnostic.ok ? t.nvidiaConnected : t.nvidiaFailed}
                      </p>
                      <p className="break-all">Model: {nvidiaDiagnostic.model}</p>
                      <p>
                        HTTP: {nvidiaDiagnostic.httpStatusText ?? (nvidiaDiagnostic.httpStatus ?? "No response")}
                      </p>
                      <p>Latency: {nvidiaDiagnostic.latencyMs} ms</p>
                      <p>
                        Final content: {nvidiaDiagnostic.finalContentReceived ? "Received" : "Not received"}
                      </p>
                      {nvidiaDiagnostic.compatRetryUsed && (
                        <p>Compatibility retry: Used</p>
                      )}
                      {!nvidiaDiagnostic.ok && (
                        <p className="font-sans">Reason: {nvidiaDiagnostic.reason}</p>
                      )}
                    </div>
                  )}
                </div>
              )}
            </div>
          </div>
        ) : (
          <div className="space-y-3">
        <Button
          type="button"
          size="sm"
          variant="outline"
          disabled={runningAudit}
          onClick={() => void runFullAudit()}
          className="w-full min-h-[38px] gap-1.5 text-xs"
        >
          {runningAudit ? (
            <Loader2 className="h-3.5 w-3.5 animate-spin" />
          ) : (
            <ShieldCheck className="h-3.5 w-3.5 text-primary" />
          )}
          {runningAudit ? t.auditing : t.runFullAudit}
        </Button>
        {planMessage?.meta?.actionPlan && (
          <div className="space-y-2 rounded-xl border bg-card p-3 text-xs">
            <details>
              <summary>{planMessage.meta.actionPlan.title}</summary>
              {planMessage.meta.actionPlan.taskPrompt}
            </details>
            <Button
              size="sm"
              disabled={!!approvingId}
              onClick={() => void approveActionPlan(planMessage.id)}
            >
              {t.approveAndRun}
            </Button>
          </div>
        )}
        {tasksOpen && (
          <div className="max-h-56 space-y-2 overflow-y-auto rounded-xl border border-border bg-card p-3">
            <div className="flex items-center justify-between gap-2">
              <p className="flex items-center gap-1.5 text-xs font-semibold text-foreground">
                <GitBranch className="h-3.5 w-3.5 text-primary" />
                {t.tasksTitle} · {t.branchLocked}
              </p>
              <div className="flex items-center gap-1">
                <button
                  type="button"
                  onClick={() => void loadTasks()}
                  aria-label="Refresh tasks"
                  className="flex h-8 w-8 items-center justify-center rounded-full hover:bg-muted"
                >
                  <RefreshCw className={`h-3.5 w-3.5 ${tasksLoading ? "animate-spin" : ""}`} />
                </button>
                <button
                  type="button"
                  onClick={() => setTasksOpen(false)}
                  aria-label="Close"
                  className="flex h-8 w-8 items-center justify-center rounded-full hover:bg-muted"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>
            </div>
            {!tasksSchemaReady && (
              <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-amber-500/40 bg-amber-500/10 px-2.5 py-1.5 text-[11px] text-amber-800 dark:text-amber-300">
                <span>{t.tasksSchemaMissing}</span>
                <Link
                  to="/chats/assistant"
                  className="inline-flex min-h-[28px] items-center rounded-md border border-amber-500/40 px-2 text-[10px] font-medium hover:bg-amber-500/20"
                >
                  {t.openAgentRunner}
                </Link>
              </div>
            )}
            {tasks.length === 0 ? (
              <p className="text-xs text-muted-foreground">{t.noTasks}</p>
            ) : (
              <div className="max-h-56 space-y-1.5 overflow-y-auto">
                {tasks.map((task) => (
                  <div
                    key={task.id}
                    className="space-y-1 rounded-lg border border-border/70 bg-background/70 p-2 text-xs"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="min-w-0 flex-1 truncate font-medium text-foreground">
                        {task.title}
                      </span>
                      <span
                        className={`rounded-full px-2 py-0.5 text-[10px] font-medium ${
                          task.status === "succeeded"
                            ? "bg-emerald-500/15 text-emerald-700 dark:text-emerald-300"
                            : task.status === "failed"
                              ? "bg-destructive/15 text-destructive"
                              : task.status === "running"
                                ? "bg-sky-500/15 text-sky-700 dark:text-sky-300"
                                : "bg-amber-500/15 text-amber-700 dark:text-amber-300"
                        }`}
                      >
                        {t.taskStatus[task.status]}
                      </span>
                    </div>
                    <p className="text-[10px] text-muted-foreground">
                      {task.targetBranch}
                      {task.commitSha ? ` · ${task.commitSha.slice(0, 8)}` : ""}
                      {task.releaseTag ? ` · ${task.releaseTag}` : ""}
                    </p>
                    {task.resultSummary && (
                      <p className="text-[11px] text-foreground">{task.resultSummary}</p>
                    )}
                    {task.logs && (
                      <details>
                        <summary className="cursor-pointer text-[10px] text-muted-foreground">
                          Logs
                        </summary>
                        <pre className="mt-1 max-h-28 overflow-auto rounded bg-muted/60 p-1.5 font-mono text-[10px]">
                          {task.logs}
                        </pre>
                      </details>
                    )}
                    {task.status === "pending_approval" && (
                      <details className="text-xs">
                        <summary>{t.actionPlanTitle}</summary>
                        <p className="my-2 whitespace-pre-wrap">{task.taskPrompt}</p>
                        <Button
                          size="sm"
                          disabled={!!approvingId}
                          onClick={() => void approveActionPlan(task.id)}
                        >
                          {t.approveAndRun}
                        </Button>
                      </details>
                    )}
                    {(task.status === "pending_approval" || task.status === "queued") && (
                      <div className="flex justify-end">
                        <Button
                          type="button"
                          size="sm"
                          variant="outline"
                          onClick={() => void cancelTask(task.id)}
                          className="h-7 px-2 text-[10px] text-destructive"
                        >
                          Cancel
                        </Button>
                      </div>
                    )}
                  </div>
                ))}
              </div>
            )}
          </div>
        )}
        <button
          type="button"
          onClick={() => setPickerOpen((o) => !o)}
          className="inline-flex min-h-[36px] items-center gap-1.5 rounded-xl border border-border px-3 text-xs font-medium text-foreground hover:bg-muted"
        >
          <Sparkles className="h-3.5 w-3.5 text-primary" />
          {selectedMindIds.length > 0
            ? `${t.attachMinds} (${selectedMindIds.length})`
            : t.attachMinds}
        </button>
        {pickerOpen && (
          <div className="mt-2 space-y-2 rounded-xl border border-border bg-card p-2.5">
            <div className="flex items-center gap-2">
              <Search className="h-4 w-4 shrink-0 text-muted-foreground" />
              <input
                value={mindQuery}
                onChange={(e) => setMindQuery(e.target.value)}
                placeholder={t.searchMindsPh}
                className="min-w-0 flex-1 bg-transparent text-base sm:text-sm outline-none"
              />
              {selectedMindIds.length > 0 && (
                <button
                  type="button"
                  onClick={() => setSelectedMindIds([])}
                  className="text-xs text-muted-foreground hover:text-foreground"
                >
                  {t.clearMinds}
                </button>
              )}
              <button
                type="button"
                onClick={() => setPickerOpen(false)}
                aria-label="Close"
                className="flex h-8 w-8 items-center justify-center rounded-full hover:bg-muted"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <div className="flex max-h-40 flex-wrap gap-1.5 overflow-y-auto">
              {filteredMinds.length === 0 ? (
                <p className="text-xs text-muted-foreground">{t.noMindsFound}</p>
              ) : (
                filteredMinds.map((m) => {
                  const active = selectedMindIds.includes(m.mindId);
                  return (
                    <button
                      key={m.mindId}
                      type="button"
                      onClick={() => handleToggleMind(m.mindId)}
                      className={`inline-flex min-h-[34px] items-center gap-1 rounded-full border px-2.5 text-xs ${
                        active
                          ? "border-primary bg-primary/10 font-medium text-primary"
                          : "border-border bg-background text-foreground hover:bg-muted"
                      }`}
                    >
                      <Plus className="h-3 w-3" />
                      {m.name}
                    </button>
                  );
                })
              )}
            </div>
          </div>
        )}
          </div>
        )}
      </aside>
      {flagshipModalOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label={t.flagshipKeyTitle}
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4"
        >
          <div className="w-full max-w-md space-y-3 rounded-2xl border border-border bg-card p-5 shadow-xl">
            <div className="flex items-start justify-between gap-2">
              <div className="space-y-1">
                <h2 className="text-sm font-semibold text-foreground">{t.flagshipKeyTitle}</h2>
                <p className="text-xs text-muted-foreground">{t.flagshipKeyHint}</p>
              </div>
              <button
                type="button"
                aria-label="Close"
                onClick={() => setFlagshipModalOpen(false)}
                className="rounded-full p-1 hover:bg-muted"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <input
              type="password"
              value={flagshipKeyInput}
              onChange={(e) => setFlagshipKeyInput(e.target.value)}
              placeholder={t.flagshipKeyPlaceholder}
              className="h-10 w-full rounded-xl border border-border bg-background px-3 font-mono text-base sm:text-sm outline-none focus:border-primary"
            />
            <div className="flex flex-wrap items-center justify-between gap-2">
              <Link
                to="/keys"
                className="inline-flex min-h-[36px] items-center gap-1 rounded-xl border border-border px-3 text-xs text-muted-foreground hover:bg-muted hover:text-foreground"
              >
                <KeyRound className="h-3.5 w-3.5" />
                API Keys
              </Link>
              <Button
                type="button"
                size="sm"
                disabled={savingFlagshipKey || !flagshipKeyInput.trim()}
                onClick={() => void handleSaveFlagshipKey()}
                className="min-h-[36px] gap-1.5"
              >
                {savingFlagshipKey ? (
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                ) : (
                  <KeyRound className="h-3.5 w-3.5" />
                )}
                {savingFlagshipKey ? t.savingFlagshipKey : t.saveFlagshipKey}
              </Button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
