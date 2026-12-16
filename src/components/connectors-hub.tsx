import { useCallback, useEffect, useState } from "react";
import { toast } from "sonner";
import {
  CheckCircle2,
  Globe,
  Loader2,
  Pencil,
  Plug,
  Plus,
  RefreshCw,
  ShieldCheck,
  Trash2,
  Webhook,
  Wrench,
  XCircle,
} from "lucide-react";
import type {
  ConnectorAuthType,
  ConnectorKind,
  ConnectorToolDef,
  ConnectorView,
} from "@/lib/agent-types";
import { apiFetch } from "@/lib/api-fetch";
import { pickCopy, useLang, type Lang } from "@/lib/i18n";
import { Button } from "@/components/ui/button";
import { Switch } from "@/components/ui/switch";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";

export type ConnectorDraft = {
  name: string;
  kind: ConnectorKind;
  endpointUrl: string;
  authType: ConnectorAuthType;
  authHeaderName: string;
  authSecret: string;
};

export const EMPTY_CONNECTOR_DRAFT: ConnectorDraft = {
  name: "",
  kind: "mcp_server",
  endpointUrl: "",
  authType: "none",
  authHeaderName: "X-API-Key",
  authSecret: "",
};

export const CONNECTOR_COPY = {
  en: {
    title: "Connectors & External Tools",
    subtitle:
      "Connect outbound MCP servers, HTTPS webhooks, or read-only sites for the Autonomous Evermind Agent. Secrets stay on the server and write actions always ask your approval.",
    add: "Add connector",
    edit: "Edit connector",
    save: "Save connector",
    cancel: "Cancel",
    builtInName: "Evermind Vault & Minds",
    builtInDesc: "Built-in read-only tools: list Minds, search outlines, inspect health.",
    alwaysOn: "Built-in · Read-only",
    name: "Connector name",
    namePh: "e.g. Notion MCP or Team Webhook",
    kind: "Type",
    kinds: {
      mcp_server: "MCP Server (HTTPS)",
      webhook: "HTTPS Webhook",
      web_allowlist: "Web Page Reader",
    },
    url: "Endpoint URL (HTTPS)",
    urlPh: "https://example.com/mcp",
    authType: "Authentication",
    authTypes: { none: "None", bearer: "Bearer token", header: "Custom header" },
    headerName: "Header name",
    secret: "Secret / token",
    secretKeep: "Leave blank to keep saved secret",
    secretPh: "Paste token (stored server-side only)",
    test: "Test",
    testing: "Testing…",
    tools: "Tools",
    readOnly: "Read-only",
    approvalNeeded: "Approval required",
    statusOk: "Connected",
    statusError: "Error",
    statusUntested: "Untested",
    empty: "No external connectors yet. Add an MCP server or Webhook to extend Evermind.",
    deleteTitle: "Remove connector?",
    deleteDesc: "This removes the connector and its saved server token.",
    deleteConfirm: "Remove",
    savedToast: "Connector saved",
    deletedToast: "Connector removed",
    testOk: "Connection verified",
    errName: "Enter a connector name.",
    errUrl: "Enter a valid public HTTPS URL (localhost/private IPs are blocked).",
    errHeader: "Enter a valid custom header name.",
  },
  mn: {
    title: "Холбогч ба Гадаад Хэрэгслүүд",
    subtitle:
      "Автоном Evermind агентад зориулж гадаад MCP сервер, HTTPS webhook эсвэл унших сайт холбоно. Нууц түлхүүр зөвхөн серверт хадгалагдах ба гадаад бичилт бүр таны зөвшөөрлийг асууна.",
    add: "Холбогч нэмэх",
    edit: "Холбогч засах",
    save: "Хадгалах",
    cancel: "Болих",
    builtInName: "Evermind Vault & Minds",
    builtInDesc: "Үндсэн унших хэрэгслүүд: Mind жагсаах, тойм хайх, эрүүл мэнд шалгах.",
    alwaysOn: "Суурилуулсан · Зөвхөн унших",
    name: "Холбогчийн нэр",
    namePh: "Жнь: Notion MCP эсвэл Багийн Webhook",
    kind: "Төрөл",
    kinds: {
      mcp_server: "MCP Сервер (HTTPS)",
      webhook: "HTTPS Webhook",
      web_allowlist: "Веб хуудас уншигч",
    },
    url: "Холбогдох хаяг (HTTPS)",
    urlPh: "https://example.com/mcp",
    authType: "Баталгаажуулалт",
    authTypes: { none: "Байхгүй", bearer: "Bearer токен", header: "Тусгай header" },
    headerName: "Header нэр",
    secret: "Нууц түлхүүр / токен",
    secretKeep: "Хадгалсан нууц утгыг хэвээр үлдээх бол хоосон орхино уу",
    secretPh: "Токен оруулах (зөвхөн серверт хадгалагдана)",
    test: "Шалгах",
    testing: "Шалгаж байна…",
    tools: "Хэрэгслүүд",
    readOnly: "Зөвхөн унших",
    approvalNeeded: "Зөвшөөрөл шаардана",
    statusOk: "Холбогдсон",
    statusError: "Алдаа",
    statusUntested: "Шалгаагүй",
    empty:
      "Одоогоор гадаад холбогч алга. Evermind-ийг өргөтгөхийн тулд MCP эсвэл Webhook нэмнэ үү.",
    deleteTitle: "Холбогчийг устгах уу?",
    deleteDesc: "Энэ нь холбогч болон серверт хадгалагдсан токенийг устгана.",
    deleteConfirm: "Устгах",
    savedToast: "Холбогч хадгалагдлаа",
    deletedToast: "Холбогч устгагдлаа",
    testOk: "Холболт амжилттай шалгагдлаа",
    errName: "Холбогчийн нэр оруулна уу.",
    errUrl: "Зөвхөн нийтийн HTTPS хаяг оруулна уу (localhost/дотоод IP хориотой).",
    errHeader: "Зөв header нэр оруулна уу.",
  },
  ko: {
    title: "커넥터 및 외부 도구",
    subtitle:
      "자율 Evermind 에이전트를 위해 외부 MCP 서버, HTTPS 웹훅 또는 읽기 전용 사이트를 연결합니다. 비밀 키는 서버에만 저장되며 쓰기 작업은 항상 승인을 요청합니다.",
    add: "커넥터 추가",
    edit: "커넥터 수정",
    save: "저장",
    cancel: "취소",
    builtInName: "Evermind Vault & Minds",
    builtInDesc: "기본 읽기 전용 도구: 마인드 목록, 개요 검색, 상태 점검.",
    alwaysOn: "기본 내장 · 읽기 전용",
    name: "커넥터 이름",
    namePh: "예: Notion MCP 또는 팀 웹훅",
    kind: "유형",
    kinds: {
      mcp_server: "MCP 서버 (HTTPS)",
      webhook: "HTTPS 웹훅",
      web_allowlist: "웹 페이지 리더",
    },
    url: "엔드포인트 URL (HTTPS)",
    urlPh: "https://example.com/mcp",
    authType: "인증 방식",
    authTypes: { none: "없음", bearer: "Bearer 토큰", header: "사용자 지정 헤더" },
    headerName: "헤더 이름",
    secret: "비밀 키 / 토큰",
    secretKeep: "저장된 토큰을 유지하려면 비워 두세요",
    secretPh: "토큰 입력 (서버에만 저장됨)",
    test: "테스트",
    testing: "테스트 중…",
    tools: "도구",
    readOnly: "읽기 전용",
    approvalNeeded: "승인 필요",
    statusOk: "연결됨",
    statusError: "오류",
    statusUntested: "미확인",
    empty: "연결된 외부 커넥터가 없습니다. MCP 서버나 웹훅을 추가하세요.",
    deleteTitle: "커넥터를 삭제할까요?",
    deleteDesc: "커넥터와 저장된 서버 토큰이 삭제됩니다.",
    deleteConfirm: "삭제",
    savedToast: "커넥터가 저장되었습니다",
    deletedToast: "커넥터가 삭제되었습니다",
    testOk: "연결이 확인되었습니다",
    errName: "커넥터 이름을 입력하세요.",
    errUrl: "올바른 공개 HTTPS URL을 입력하세요 (localhost/사설 IP 차단).",
    errHeader: "올바른 헤더 이름을 입력하세요.",
  },
} as const;

export function isValidPublicHttpsUrl(raw: string): boolean {
  const trimmed = raw.trim();
  if (!trimmed) return false;
  try {
    const u = new URL(trimmed);
    if (u.protocol !== "https:") return false;
    if (u.username || u.password) return false;
    const host = u.hostname.toLowerCase().replace(/^\[|\]$/g, "");
    if (
      !host ||
      host === "localhost" ||
      host.endsWith(".localhost") ||
      host.endsWith(".local") ||
      host.endsWith(".internal")
    ) {
      return false;
    }
    if (
      /^(127\.|10\.|192\.168\.|169\.254\.|0\.)/.test(host) ||
      /^172\.(1[6-9]|2\d|3[0-1])\./.test(host) ||
      host === "::1" ||
      host === "::"
    ) {
      return false;
    }
    return host.includes(".") || host.includes(":");
  } catch {
    return false;
  }
}

export function validateConnectorDraft(draft: ConnectorDraft, lang: Lang = "en"): string | null {
  const t = pickCopy(CONNECTOR_COPY, lang);
  if (!draft.name.trim()) return t.errName;
  if (!isValidPublicHttpsUrl(draft.endpointUrl)) return t.errUrl;
  if (
    draft.authType === "header" &&
    !/^[!#$%&'*+\-.^_`|~0-9A-Za-z]{1,64}$/.test(draft.authHeaderName.trim())
  ) {
    return t.errHeader;
  }
  return null;
}

export function buildConnectorPayload(draft: ConnectorDraft, editingId?: string | null) {
  const base = {
    name: draft.name.trim(),
    kind: draft.kind,
    endpointUrl: draft.endpointUrl.trim(),
    authType: draft.authType,
    ...(draft.authType === "header"
      ? { authHeaderName: draft.authHeaderName.trim() }
      : { authHeaderName: null }),
  };
  const trimmedSecret = draft.authSecret.trim();
  if (editingId) {
    return {
      action: "update" as const,
      id: editingId,
      ...base,
      ...(draft.authType === "none"
        ? { authSecret: null }
        : trimmedSecret
          ? { authSecret: trimmedSecret }
          : {}),
    };
  }
  return {
    action: "create" as const,
    ...base,
    ...(draft.authType !== "none" && trimmedSecret ? { authSecret: trimmedSecret } : {}),
  };
}

export function formatConnectorStatus(
  c: Pick<ConnectorView, "lastStatus">,
  lang: Lang = "en",
): { label: string; tone: "ok" | "error" | "muted" } {
  const t = pickCopy(CONNECTOR_COPY, lang);
  if (c.lastStatus === "ok") return { label: t.statusOk, tone: "ok" };
  if (c.lastStatus === "error") return { label: t.statusError, tone: "error" };
  return { label: t.statusUntested, tone: "muted" };
}

function KindIcon({ kind }: { kind: ConnectorKind }) {
  if (kind === "mcp_server") return <Plug className="size-4 text-primary" />;
  if (kind === "webhook") return <Webhook className="size-4 text-primary" />;
  return <Globe className="size-4 text-primary" />;
}

export function ConnectorsHub() {
  const { lang } = useLang();
  const t = pickCopy(CONNECTOR_COPY, lang);
  const [connectors, setConnectors] = useState<ConnectorView[]>([]);
  const [loading, setLoading] = useState(true);
  const [formOpen, setFormOpen] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editingHasSecret, setEditingHasSecret] = useState(false);
  const [editingMask, setEditingMask] = useState<string | null>(null);
  const [draft, setDraft] = useState<ConnectorDraft>(EMPTY_CONNECTOR_DRAFT);
  const [saving, setSaving] = useState(false);
  const [testingId, setTestingId] = useState<string | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<ConnectorView | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const res = await apiFetch("/api/connectors");
      const data = (await res.json().catch(() => ({}))) as {
        connectors?: ConnectorView[];
        error?: string;
      };
      if (!res.ok) throw new Error(data.error ?? "Failed to load connectors");
      setConnectors(data.connectors ?? []);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Failed to load connectors");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  const startCreate = () => {
    setEditingId(null);
    setEditingHasSecret(false);
    setEditingMask(null);
    setDraft(EMPTY_CONNECTOR_DRAFT);
    setFormOpen(true);
  };

  const startEdit = (c: ConnectorView) => {
    setEditingId(c.id);
    setEditingHasSecret(c.hasSecret);
    setEditingMask(c.secretMask);
    setDraft({
      name: c.name,
      kind: c.kind,
      endpointUrl: c.endpointUrl,
      authType: c.authType,
      authHeaderName: c.authHeaderName ?? "X-API-Key",
      authSecret: "",
    });
    setFormOpen(true);
  };

  const save = async () => {
    const validationErr = validateConnectorDraft(draft, lang);
    if (validationErr) {
      toast.error(validationErr);
      return;
    }
    setSaving(true);
    try {
      const payload = buildConnectorPayload(draft, editingId);
      const res = await apiFetch("/api/connectors", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      const data = (await res.json().catch(() => ({}))) as {
        connector?: ConnectorView;
        error?: string;
      };
      if (!res.ok || !data.connector) {
        throw new Error(data.error ?? "Could not save connector");
      }
      toast.success(t.savedToast);
      setFormOpen(false);
      setEditingId(null);
      setDraft(EMPTY_CONNECTOR_DRAFT);
      await load();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Could not save connector");
    } finally {
      setSaving(false);
    }
  };

  const toggle = async (c: ConnectorView, enabled: boolean) => {
    try {
      const res = await apiFetch("/api/connectors", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "toggle", id: c.id, enabled }),
      });
      const data = (await res.json().catch(() => ({}))) as {
        connector?: ConnectorView;
        error?: string;
      };
      if (!res.ok || !data.connector) throw new Error(data.error ?? "Failed to update connector");
      setConnectors((prev) => prev.map((x) => (x.id === c.id ? data.connector! : x)));
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Failed to update connector");
    }
  };

  const runTest = async (c: ConnectorView) => {
    setTestingId(c.id);
    try {
      const res = await apiFetch("/api/connectors", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "test", id: c.id }),
      });
      const data = (await res.json().catch(() => ({}))) as {
        ok?: boolean;
        tools?: ConnectorToolDef[];
        error?: string;
      };
      if (!res.ok) throw new Error(data.error ?? "Health check failed");
      if (data.ok) {
        toast.success(`${t.testOk}${data.tools?.length ? ` (${data.tools.length})` : ""}`);
      } else {
        toast.error(data.error ?? "Health check failed");
      }
      await load();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Health check failed");
    } finally {
      setTestingId(null);
    }
  };

  const confirmDelete = async () => {
    if (!deleteTarget) return;
    try {
      const res = await apiFetch("/api/connectors", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "delete", id: deleteTarget.id }),
      });
      const data = (await res.json().catch(() => ({}))) as { error?: string };
      if (!res.ok) throw new Error(data.error ?? "Failed to remove connector");
      toast.success(t.deletedToast);
      setDeleteTarget(null);
      await load();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Failed to remove connector");
    }
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-start justify-between gap-3 rounded-xl border border-border bg-card p-4">
        <div className="min-w-0 flex-1 space-y-1">
          <h2 className="text-sm font-semibold text-foreground">{t.title}</h2>
          <p className="text-xs text-muted-foreground">{t.subtitle}</p>
        </div>
        {!formOpen && (
          <Button size="sm" onClick={startCreate} className="shrink-0 gap-1.5">
            <Plus className="size-4" />
            {t.add}
          </Button>
        )}
      </div>

      {/* Built-in always-on Evermind connector */}
      <div className="flex items-start gap-3 rounded-xl border border-border bg-card/80 p-3.5">
        <div className="flex size-9 shrink-0 items-center justify-center rounded-lg bg-primary/10 text-primary">
          <ShieldCheck className="size-4" />
        </div>
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-2">
            <p className="text-sm font-medium text-foreground">{t.builtInName}</p>
            <span className="rounded-full bg-primary/10 px-2 py-0.5 text-[10px] font-medium text-primary">
              {t.alwaysOn}
            </span>
          </div>
          <p className="mt-0.5 text-xs text-muted-foreground">{t.builtInDesc}</p>
        </div>
      </div>

      {formOpen && (
        <div className="space-y-3 rounded-xl border border-primary/40 bg-card p-4">
          <p className="text-sm font-semibold text-foreground">{editingId ? t.edit : t.add}</p>

          <div className="grid gap-3 sm:grid-cols-2">
            <label className="block space-y-1">
              <span className="text-xs text-muted-foreground">{t.name}</span>
              <input
                value={draft.name}
                onChange={(e) => setDraft((d) => ({ ...d, name: e.target.value }))}
                placeholder={t.namePh}
                className="h-10 w-full rounded-lg border border-border bg-background px-3 text-base text-foreground outline-none focus:border-primary"
              />
            </label>

            <label className="block space-y-1">
              <span className="text-xs text-muted-foreground">{t.kind}</span>
              <select
                value={draft.kind}
                disabled={Boolean(editingId)}
                onChange={(e) => setDraft((d) => ({ ...d, kind: e.target.value as ConnectorKind }))}
                className="h-10 w-full rounded-lg border border-border bg-background px-3 text-base text-foreground outline-none focus:border-primary disabled:opacity-60"
              >
                <option value="mcp_server">{t.kinds.mcp_server}</option>
                <option value="webhook">{t.kinds.webhook}</option>
                <option value="web_allowlist">{t.kinds.web_allowlist}</option>
              </select>
            </label>
          </div>

          <label className="block space-y-1">
            <span className="text-xs text-muted-foreground">{t.url}</span>
            <input
              type="url"
              value={draft.endpointUrl}
              onChange={(e) => setDraft((d) => ({ ...d, endpointUrl: e.target.value }))}
              placeholder={t.urlPh}
              className="h-10 w-full rounded-lg border border-border bg-background px-3 text-base text-foreground outline-none focus:border-primary"
            />
          </label>

          <div className="grid gap-3 sm:grid-cols-2">
            <label className="block space-y-1">
              <span className="text-xs text-muted-foreground">{t.authType}</span>
              <select
                value={draft.authType}
                onChange={(e) =>
                  setDraft((d) => ({ ...d, authType: e.target.value as ConnectorAuthType }))
                }
                className="h-10 w-full rounded-lg border border-border bg-background px-3 text-base text-foreground outline-none focus:border-primary"
              >
                <option value="none">{t.authTypes.none}</option>
                <option value="bearer">{t.authTypes.bearer}</option>
                <option value="header">{t.authTypes.header}</option>
              </select>
            </label>

            {draft.authType === "header" && (
              <label className="block space-y-1">
                <span className="text-xs text-muted-foreground">{t.headerName}</span>
                <input
                  value={draft.authHeaderName}
                  onChange={(e) => setDraft((d) => ({ ...d, authHeaderName: e.target.value }))}
                  placeholder="X-API-Key"
                  className="h-10 w-full rounded-lg border border-border bg-background px-3 text-base text-foreground outline-none focus:border-primary"
                />
              </label>
            )}
          </div>

          {draft.authType !== "none" && (
            <label className="block space-y-1">
              <span className="text-xs text-muted-foreground">{t.secret}</span>
              <input
                type="password"
                autoComplete="off"
                value={draft.authSecret}
                onChange={(e) => setDraft((d) => ({ ...d, authSecret: e.target.value }))}
                placeholder={
                  editingId && editingHasSecret
                    ? `${editingMask ?? "••••"} — ${t.secretKeep}`
                    : t.secretPh
                }
                className="h-10 w-full rounded-lg border border-border bg-background px-3 text-base text-foreground outline-none focus:border-primary"
              />
            </label>
          )}

          <div className="flex flex-wrap justify-end gap-2 pt-1">
            <Button
              type="button"
              variant="outline"
              size="sm"
              disabled={saving}
              onClick={() => {
                setFormOpen(false);
                setEditingId(null);
              }}
            >
              {t.cancel}
            </Button>
            <Button type="button" size="sm" disabled={saving} onClick={() => void save()}>
              {saving && <Loader2 className="mr-1.5 size-3.5 animate-spin" />}
              {t.save}
            </Button>
          </div>
        </div>
      )}

      {loading ? (
        <div className="flex items-center justify-center rounded-xl border border-border bg-card py-10 text-xs text-muted-foreground">
          <Loader2 className="mr-2 size-4 animate-spin" />
        </div>
      ) : connectors.length === 0 ? (
        <div className="rounded-xl border border-dashed border-border bg-card/50 p-6 text-center text-xs text-muted-foreground">
          {t.empty}
        </div>
      ) : (
        <div className="space-y-3">
          {connectors.map((c) => {
            const st = formatConnectorStatus(c, lang);
            return (
              <div key={c.id} className="space-y-2.5 rounded-xl border border-border bg-card p-3.5">
                <div className="flex items-start justify-between gap-2">
                  <div className="flex min-w-0 flex-1 items-start gap-2.5">
                    <div className="mt-0.5 flex size-8 shrink-0 items-center justify-center rounded-lg bg-muted">
                      <KindIcon kind={c.kind} />
                    </div>
                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <p className="truncate text-sm font-medium text-foreground">{c.name}</p>
                        <span className="rounded-md bg-muted px-1.5 py-0.5 text-[10px] text-muted-foreground">
                          {t.kinds[c.kind]}
                        </span>
                        <span
                          className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[10px] font-medium ${
                            st.tone === "ok"
                              ? "bg-emerald-500/10 text-emerald-600 dark:text-emerald-400"
                              : st.tone === "error"
                                ? "bg-destructive/10 text-destructive"
                                : "bg-muted text-muted-foreground"
                          }`}
                        >
                          {st.tone === "ok" && <CheckCircle2 className="size-3" />}
                          {st.tone === "error" && <XCircle className="size-3" />}
                          {st.label}
                        </span>
                      </div>
                      <p className="mt-0.5 truncate text-xs text-muted-foreground">
                        {c.endpointUrl}
                      </p>
                      {c.hasSecret && (
                        <p className="mt-0.5 text-[11px] text-muted-foreground">
                          {c.authType === "header" ? c.authHeaderName : "Bearer"} ·{" "}
                          <span className="font-mono">{c.secretMask}</span>
                        </p>
                      )}
                      {c.lastError && c.lastStatus === "error" && (
                        <p className="mt-1 break-words text-[11px] text-destructive">
                          {c.lastError}
                        </p>
                      )}
                    </div>
                  </div>
                  <Switch
                    checked={c.enabled}
                    onCheckedChange={(checked) => void toggle(c, checked)}
                    aria-label={c.name}
                  />
                </div>

                {c.allowedTools.length > 0 && (
                  <div className="flex flex-wrap gap-1.5 border-t border-border/60 pt-2">
                    <span className="inline-flex items-center gap-1 text-[10px] font-medium text-muted-foreground">
                      <Wrench className="size-3" /> {t.tools}:
                    </span>
                    {c.allowedTools.map((tool) => (
                      <span
                        key={tool.name}
                        className="inline-flex items-center gap-1 rounded-md border border-border bg-background px-1.5 py-0.5 text-[10px] text-foreground"
                      >
                        <span className="font-mono">{tool.name}</span>
                        <span
                          className={
                            tool.readOnly
                              ? "text-emerald-600 dark:text-emerald-400"
                              : "text-amber-600 dark:text-amber-400"
                          }
                        >
                          · {tool.readOnly ? t.readOnly : t.approvalNeeded}
                        </span>
                      </span>
                    ))}
                  </div>
                )}

                <div className="flex flex-wrap items-center justify-end gap-1.5 border-t border-border/60 pt-2">
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    disabled={testingId === c.id}
                    onClick={() => void runTest(c)}
                    className="h-8 gap-1 text-xs"
                  >
                    {testingId === c.id ? (
                      <Loader2 className="size-3.5 animate-spin" />
                    ) : (
                      <RefreshCw className="size-3.5" />
                    )}
                    {testingId === c.id ? t.testing : t.test}
                  </Button>
                  <Button
                    type="button"
                    size="sm"
                    variant="ghost"
                    onClick={() => startEdit(c)}
                    className="h-8 px-2 text-xs"
                    aria-label={t.edit}
                  >
                    <Pencil className="size-3.5" />
                  </Button>
                  <Button
                    type="button"
                    size="sm"
                    variant="ghost"
                    onClick={() => setDeleteTarget(c)}
                    className="h-8 px-2 text-xs text-destructive hover:text-destructive"
                    aria-label={t.deleteConfirm}
                  >
                    <Trash2 className="size-3.5" />
                  </Button>
                </div>
              </div>
            );
          })}
        </div>
      )}

      <AlertDialog
        open={Boolean(deleteTarget)}
        onOpenChange={(open) => {
          if (!open) setDeleteTarget(null);
        }}
      >
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>{t.deleteTitle}</AlertDialogTitle>
            <AlertDialogDescription>{t.deleteDesc}</AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>{t.cancel}</AlertDialogCancel>
            <AlertDialogAction
              className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
              onClick={() => void confirmDelete()}
            >
              {t.deleteConfirm}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}
