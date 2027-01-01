import { Link } from "@tanstack/react-router";
import { DRIVE_URL } from "@/lib/connectors/drive";
import { startDrive, resultKey } from "@/lib/drive-consent";
import { ConnectorMarket, AppIcon } from "./connector-market";
import { catalog } from "@/lib/connectors/catalog";
import { useAuth } from "@/hooks/use-auth";
import { Dialog, DialogContent, DialogTitle } from "@/components/ui/dialog";
import { useCallback, useEffect, useRef, useState } from "react";
import { toast } from "sonner";
import {
  AlertTriangle,
  CheckCircle2,
  Globe,
  KeyRound,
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
  ConnectorDiagnosticResult,
  ConnectorErrorCode,
  ConnectorKind,
  ConnectorToolDef,
  ConnectorView,
} from "@/lib/agent-types";
import {
  HMAC_SIGNATURE_HEADER,
  isHmacSignatureHeader,
  type ConnectorPreset,
} from "@/lib/connectors/presets";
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
  autoApprove?: boolean | undefined;
};

export const EMPTY_CONNECTOR_DRAFT: ConnectorDraft = {
  name: "",
  kind: "mcp_server",
  endpointUrl: "",
  authType: "none",
  authHeaderName: "X-API-Key",
  authSecret: "",
  autoApprove: false,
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
    builtInDesc:
      "Built-in read-only tools: list Minds, search Vault & outlines, compare Minds, inspect mining health.",
    alwaysOn: "Built-in · Read-only",
    presetsTitle: "Quick-start presets",
    presetsSub: "Click a template to prefill safe defaults.",
    presetDesc: {
      notion_mcp: "Connect a Notion MCP server with Bearer auth.",
      sheets_mcp: "Connect Excel or Google Sheets via Zapier/n8n/Composio MCP.",
      drive_mcp: "Find files, create and edit documents",
      office_mcp: "OneDrive, Word, Excel and PowerPoint",
      adobe_mcp: "Photoshop, Illustrator and PDF workflows",
      autocad_mcp: "DWG files and Design Automation jobs",
      web_mcp: "Manage pages and CMS content",
      deploy_mcp: "Preview sites and trigger deployments",
      figma_mcp: "Read designs, components & tokens via Figma MCP.",
      github_linear_mcp: "Manage repos, PRs, or issues via GitHub/Linear MCP.",
      automation_mcp: "Trigger workflows across n8n, Zapier, or Make MCP.",
      slack_discord_webhook: "Send approved updates with HMAC-SHA256 signing.",
      generic_mcp: "Any HTTPS JSON-RPC 2.0 MCP tool server.",
      docs_allowlist: "Read-only public docs or JSON API URLs.",
    },
    execModeLabel: "Execution Mode",
    execModeSafe: "Ask before write (Safe)",
    execModeTrusted: "Trusted Auto-Run",
    execModeHint:
      "Safe asks before writes. Trusted Auto-Run lets external tools execute continuously (human chat messages still ask approval).",
    autoRunUpdatedToast: "Execution mode updated",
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
    authTypes: {
      none: "None",
      bearer: "Bearer token",
      header: "Custom header",
      hmac: "HMAC-SHA256 signature",
    },
    hmacHint:
      "Signs POST bodies with X-Evermind-Signature (sha256) and X-Evermind-Timestamp. Secret never leaves the server.",
    headerName: "Header name",
    secret: "Secret / token",
    secretKeep: "Leave blank to keep saved secret",
    secretPh: "Paste token (stored server-side only)",
    test: "Test Connection",
    testing: "Testing…",
    tools: "Tools",
    discoveredTools: (n: number) => `${n} MCP tool${n === 1 ? "" : "s"} discovered`,
    readOnly: "Read-only",
    approvalNeeded: "Approval required",
    statusOk: "Connected",
    statusDegraded: "Degraded",
    statusOffline: "Offline",
    statusError: "Error",
    statusUntested: "Untested",
    retry: "Retry",
    loadFailed: "Could not load connectors.",
    empty: "No external connectors yet. Add an MCP server or Webhook to extend Evermind.",
    adminOnlyBadge: "Admin only",
    adminOnlyNotice:
      "External MCP & webhook connections are currently restricted to administrators. Evermind Vault & Minds (read-only) is available to everyone.",
    signInTitle: "Sign in to view or manage your saved connectors.",
    signInCta: "Sign in",
    deleteTitle: "Remove connector?",
    deleteDesc: "This removes the connector and its saved server token.",
    deleteConfirm: "Remove",
    savedToast: "Connector saved",
    deletedToast: "Connector removed",
    testOk: "Connection verified",
    errName: "Enter a connector name.",
    errUrl: "Enter a valid public HTTPS URL (localhost/private IPs are blocked).",
    errHeader: "Enter a valid custom header name.",
    errorCodes: {
      INVALID_URL: "Invalid public HTTPS URL.",
      SSRF_BLOCKED: "Blocked private or unsafe network address.",
      TIMEOUT: "Connection timed out.",
      AUTH_FAILED: "Authentication failed (check secret/token).",
      RATE_LIMITED: "Target endpoint rate-limited the request.",
      HTTP_ERROR: "Endpoint returned an error status.",
      UNREACHABLE: "Could not reach the endpoint host.",
      INVALID_RESPONSE: "Endpoint returned an unexpected response.",
      MCP_ERROR: "MCP server returned a protocol error.",
      UNKNOWN: "Connection diagnostic failed.",
    },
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
    builtInDesc:
      "Үндсэн унших хэрэгслүүд: Mind жагсаах, Vault/тойм хайх, Mind харьцуулах, майнинг эрүүл мэнд шалгах.",
    alwaysOn: "Суурилуулсан · Зөвхөн унших",
    presetsTitle: "Бэлэн загварууд",
    presetsSub: "Загвар дээр дарж аюулгүй тохиргоог шууд бөглөнө үү.",
    presetDesc: {
      notion_mcp: "Bearer токеноор Notion MCP сервер холбох.",
      sheets_mcp: "Zapier/n8n/Composio MCP-ээр Excel эсвэл Google Sheets холбох.",
      drive_mcp: "Файл хайх, баримт үүсгэх, засах",
      office_mcp: "OneDrive файл, Word, Excel, PowerPoint",
      adobe_mcp: "Photoshop, Illustrator болон PDF автоматжуулалт",
      autocad_mcp: "DWG файл болон зургийн автоматжуулалт",
      web_mcp: "Вэб хуудас, CMS контент засах",
      deploy_mcp: "Сайт урьдчилан үзэх, нийтлэх",
      figma_mcp: "Figma MCP-ээр дизайн, компонент ба token унших.",
      github_linear_mcp: "GitHub/Linear MCP-ээр репо, PR болон даалгавар удирдах.",
      automation_mcp: "n8n, Zapier эсвэл Make MCP урсгал ажиллуулах.",
      slack_discord_webhook: "HMAC-SHA256 гарын үсэгтэй зөвшөөрөлт мэдэгдэл илгээх.",
      generic_mcp: "Дурын HTTPS JSON-RPC 2.0 MCP сервер.",
      docs_allowlist: "Зөвхөн унших нийтийн баримт бичиг эсвэл JSON API.",
    },
    execModeLabel: "Гүйцэтгэх горим",
    execModeSafe: "Бичихийн өмнө асуух (Аюулгүй)",
    execModeTrusted: "Итгэмжлэгдсэн Auto-Run",
    execModeHint:
      "Аюулгүй горим бичих бүрт зөвшөөрөл асууна. Auto-Run гадаад хэрэгслүүдийг шууд гүйцэтгэнэ (хүний чат өрөөнд бичих бол заавал асуусаар байна).",
    autoRunUpdatedToast: "Гүйцэтгэх горим шинэчлэгдлээ",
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
    authTypes: {
      none: "Байхгүй",
      bearer: "Bearer токен",
      header: "Тусгай header",
      hmac: "HMAC-SHA256 гарын үсэг",
    },
    hmacHint:
      "POST хүсэлт бүрийг X-Evermind-Signature (sha256) болон X-Evermind-Timestamp header-ээр гарын үсэг зурна. Нууц түлхүүр хэзээ ч илгээгдэхгүй.",
    headerName: "Header нэр",
    secret: "Нууц түлхүүр / токен",
    secretKeep: "Хадгалсан нууц утгыг хэвээр үлдээх бол хоосон орхино уу",
    secretPh: "Токен оруулах (зөвхөн серверт хадгалагдана)",
    test: "Холболт шалгах",
    testing: "Шалгаж байна…",
    tools: "Хэрэгслүүд",
    discoveredTools: (n: number) => `${n} MCP хэрэгсэл олдлоо`,
    readOnly: "Зөвхөн унших",
    approvalNeeded: "Зөвшөөрөл шаардана",
    statusOk: "Холбогдсон",
    statusDegraded: "Хязгаарлагдсан",
    statusOffline: "Оффлайн",
    statusError: "Алдаа",
    statusUntested: "Шалгаагүй",
    retry: "Дахин оролдох",
    loadFailed: "Холбогчдыг ачаалж чадсангүй.",
    empty:
      "Одоогоор гадаад холбогч алга. Evermind-ийг өргөтгөхийн тулд MCP эсвэл Webhook нэмнэ үү.",
    adminOnlyBadge: "Зөвхөн админ",
    adminOnlyNotice:
      "Гадаад MCP ба webhook холболтууд одоогоор зөвхөн админ эрхтэй хэрэглэгчдэд нээлттэй. Evermind Vault & Minds (унших) нь бүгдэд нээлттэй.",
    signInTitle: "Хадгалсан холбогчдоо харах эсвэл удирдахын тулд нэвтэрнэ үү.",
    signInCta: "Нэвтэрч орох",
    deleteTitle: "Холбогчийг устгах уу?",
    deleteDesc: "Энэ нь холбогч болон серверт хадгалагдсан токенийг устгана.",
    deleteConfirm: "Устгах",
    savedToast: "Холбогч хадгалагдлаа",
    deletedToast: "Холбогч устгагдлаа",
    testOk: "Холболт амжилттай шалгагдлаа",
    errName: "Холбогчийн нэр оруулна уу.",
    errUrl: "Зөвхөн нийтийн HTTPS хаяг оруулна уу (localhost/дотоод IP хориотой).",
    errHeader: "Зөв header нэр оруулна уу.",
    errorCodes: {
      INVALID_URL: "Хүчингүй нийтийн HTTPS хаяг байна.",
      SSRF_BLOCKED: "Дотоод эсвэл аюултай сүлжээний хаяг хаагдлаа.",
      TIMEOUT: "Холболтын хугацаа дууслаа.",
      AUTH_FAILED: "Баталгаажуулалт амжилтгүй (нууц түлхүүрээ шалгана уу).",
      RATE_LIMITED: "Серверийн хандалтын хязгаар хэтэрлээ.",
      HTTP_ERROR: "Сервер алдааны код буцаалаа.",
      UNREACHABLE: "Сервер рүү холбогдож чадсангүй.",
      INVALID_RESPONSE: "Серверээс буруу бүтэцтэй хариу ирлээ.",
      MCP_ERROR: "MCP сервер протоколын алдаа буцаалаа.",
      UNKNOWN: "Холболт шалгах үед алдаа гарлаа.",
    },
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
    builtInDesc: "기본 읽기 전용 도구: 마인드 목록, 볼트/개요 검색, 마인드 비교, 마이닝 상태 점검.",
    alwaysOn: "기본 내장 · 읽기 전용",
    presetsTitle: "빠른 시작 프리셋",
    presetsSub: "템플릿을 눌러 안전한 기본값을 자동으로 채우세요.",
    presetDesc: {
      notion_mcp: "Bearer 토큰으로 Notion MCP 서버를 연결합니다.",
      sheets_mcp: "Zapier/n8n/Composio MCP로 Excel 및 Google Sheets를 연결합니다.",
      drive_mcp: "파일 검색 및 문서 생성·편집",
      office_mcp: "OneDrive 파일, Word, Excel, PowerPoint",
      adobe_mcp: "Photoshop, Illustrator 및 PDF 자동화",
      autocad_mcp: "DWG 파일 및 설계 자동화",
      web_mcp: "웹 페이지 및 CMS 관리",
      deploy_mcp: "사이트 미리보기 및 배포",
      figma_mcp: "Figma MCP로 디자인, 컴포넌트, 토큰을 읽어옵니다.",
      github_linear_mcp: "GitHub/Linear MCP로 저장소, PR, 이슈를 관리합니다.",
      automation_mcp: "n8n, Zapier 또는 Make MCP 워크플로를 실행합니다.",
      slack_discord_webhook: "HMAC-SHA256 서명으로 승인된 알림을 전송합니다.",
      generic_mcp: "모든 HTTPS JSON-RPC 2.0 MCP 도구 서버.",
      docs_allowlist: "읽기 전용 공개 문서 또는 JSON API URL.",
    },
    execModeLabel: "실행 모드",
    execModeSafe: "쓰기 전 승인 요청 (안전)",
    execModeTrusted: "신뢰된 자동 실행 (Auto-Run)",
    execModeHint:
      "안전 모드는 쓰기 전마다 확인합니다. 자동 실행은 외부 도구를 멈춤 없이 실행합니다(단, 사람 채팅방 전송은 항상 승인 필요).",
    autoRunUpdatedToast: "실행 모드가 업데이트되었습니다",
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
    authTypes: {
      none: "없음",
      bearer: "Bearer 토큰",
      header: "사용자 지정 헤더",
      hmac: "HMAC-SHA256 서명",
    },
    hmacHint:
      "POST 요청을 X-Evermind-Signature(sha256) 및 X-Evermind-Timestamp 헤더로 서명합니다. 비밀 키는 전송되지 않습니다.",
    headerName: "헤더 이름",
    secret: "비밀 키 / 토큰",
    secretKeep: "저장된 토큰을 유지하려면 비워 두세요",
    secretPh: "토큰 입력 (서버에만 저장됨)",
    test: "연결 테스트",
    testing: "테스트 중…",
    tools: "도구",
    discoveredTools: (n: number) => `MCP 도구 ${n}개 발견됨`,
    readOnly: "읽기 전용",
    approvalNeeded: "승인 필요",
    statusOk: "연결됨",
    statusDegraded: "성능 저하",
    statusOffline: "오프라인",
    statusError: "오류",
    statusUntested: "미확인",
    retry: "다시 시도",
    loadFailed: "커넥터를 불러오지 못했습니다.",
    empty: "연결된 외부 커넥터가 없습니다. MCP 서버나 웹훅을 추가하세요.",
    adminOnlyBadge: "관리자 전용",
    adminOnlyNotice:
      "외부 MCP 및 웹훅 연결은 현재 관리자만 설정할 수 있습니다. Evermind Vault & Minds(읽기 전용)는 모두 이용할 수 있습니다.",
    signInTitle: "저장된 커넥터를 보거나 관리하려면 로그인하세요.",
    signInCta: "로그인",
    deleteTitle: "커넥터를 삭제할까요?",
    deleteDesc: "커넥터와 저장된 서버 토큰이 삭제됩니다.",
    deleteConfirm: "삭제",
    savedToast: "커넥터가 저장되었습니다",
    deletedToast: "커넥터가 삭제되었습니다",
    testOk: "연결이 확인되었습니다",
    errName: "커넥터 이름을 입력하세요.",
    errUrl: "올바른 공개 HTTPS URL을 입력하세요 (localhost/사설 IP 차단).",
    errHeader: "올바른 헤더 이름을 입력하세요.",
    errorCodes: {
      INVALID_URL: "올바른 공개 HTTPS URL이 아닙니다.",
      SSRF_BLOCKED: "사설 또는 안전하지 않은 네트워크 주소가 차단되었습니다.",
      TIMEOUT: "연결 시간이 초과되었습니다.",
      AUTH_FAILED: "인증에 실패했습니다 (비밀 키/토큰을 확인하세요).",
      RATE_LIMITED: "대상 엔드포인트 요청 제한을 초과했습니다.",
      HTTP_ERROR: "엔드포인트가 오류 상태를 반환했습니다.",
      UNREACHABLE: "엔드포인트 호스트에 연결할 수 없습니다.",
      INVALID_RESPONSE: "엔드포인트 응답 형식이 올바르지 않습니다.",
      MCP_ERROR: "MCP 서버가 프로토콜 오류를 반환했습니다.",
      UNKNOWN: "연결 진단에 실패했습니다.",
    },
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
    autoApprove: Boolean(draft.autoApprove),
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

export type ConnectorDerivedState = "connected" | "degraded" | "offline" | "untested";

export function deriveConnectorHealth(
  c: Pick<ConnectorView, "lastStatus"> &
    Partial<
      Pick<ConnectorView, "enabled" | "lastError" | "kind" | "allowedTools" | "lastTestedAt">
    >,
  lang: Lang = "en",
  errorCode?: ConnectorErrorCode,
): { state: ConnectorDerivedState; label: string; tone: "ok" | "warn" | "error" | "muted" } {
  const t = pickCopy(CONNECTOR_COPY, lang);
  if (c.enabled === false) {
    return { state: "offline", label: t.statusOffline, tone: "muted" };
  }
  if (c.lastStatus === "error") {
    const isDegraded =
      errorCode === "TIMEOUT" ||
      errorCode === "RATE_LIMITED" ||
      errorCode === "AUTH_FAILED" ||
      errorCode === "MCP_ERROR" ||
      /timeout|timed out|rate|429|401|403|5\d\d|degraded|http_error/i.test(c.lastError ?? "");
    return isDegraded
      ? { state: "degraded", label: t.statusDegraded, tone: "warn" }
      : { state: "offline", label: t.statusOffline, tone: "error" };
  }
  if (c.lastStatus === "ok") {
    if (
      c.kind === "mcp_server" &&
      c.lastTestedAt &&
      Array.isArray(c.allowedTools) &&
      c.allowedTools.length === 0
    ) {
      return { state: "degraded", label: t.statusDegraded, tone: "warn" };
    }
    return { state: "connected", label: t.statusOk, tone: "ok" };
  }
  return { state: "untested", label: t.statusUntested, tone: "muted" };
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

/** Prevents duplicate concurrent writes on rapid clicks or double submissions. */
export function claimWriteLock(locks: Set<string>, key: string): boolean {
  if (locks.has(key)) return false;
  locks.add(key);
  return true;
}

export function releaseWriteLock(locks: Set<string>, key: string): void {
  locks.delete(key);
}

export function isHmacDraft(
  draft: Pick<ConnectorDraft, "kind" | "authType" | "authHeaderName">,
): boolean {
  return (
    draft.kind === "webhook" &&
    draft.authType === "header" &&
    isHmacSignatureHeader(draft.authHeaderName)
  );
}

export function draftFromPreset(preset: ConnectorPreset): ConnectorDraft {
  return {
    name: preset.name,
    kind: preset.kind,
    endpointUrl: "",
    authType: preset.authType,
    authHeaderName: preset.authHeaderName ?? "X-API-Key",
    authSecret: "",
    autoApprove: false,
  };
}

export function formatDiagnosticError(
  errorCode: ConnectorErrorCode | undefined,
  fallbackError: string | undefined,
  lang: Lang = "en",
): string {
  const t = pickCopy(CONNECTOR_COPY, lang);
  if (errorCode && errorCode in t.errorCodes) {
    return t.errorCodes[errorCode];
  }
  return fallbackError || t.errorCodes.UNKNOWN;
}

function KindIcon({ kind }: { kind: ConnectorKind }) {
  if (kind === "mcp_server") return <Plug className="size-4 text-primary" />;
  if (kind === "webhook") return <Webhook className="size-4 text-primary" />;
  return <Globe className="size-4 text-primary" />;
}

export function ConnectorsHub() {
  const { lang } = useLang();
  const { isAuthenticated, loading: authLoading } = useAuth();
  const t = pickCopy(CONNECTOR_COPY, lang);
  const [connectors, setConnectors] = useState<ConnectorView[]>([]);
  const [loading, setLoading] = useState(false);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [installed, setInstalled] = useState(false);
  const i = lang === "mn" ? 1 : lang === "ko" ? 2 : 0;
  const hint =
    lang === "mn"
      ? "Үйлчилгээнд холбогдсон MCP серверийн HTTPS хаяг, токен оруулна. Хадгалаад шалгана уу. Унших, үүсгэх, засах, автоматжуулах эрх нь серверийн хэрэгслээс хамаарна."
      : lang === "ko"
        ? "연결된 MCP 서버의 HTTPS 주소와 토큰을 입력한 후 저장하고 테스트하세요. 읽기, 생성, 편집 및 자동화는 서버 도구에 따라 달라집니다."
        : "Enter the HTTPS URL and token of a connected MCP server, then save and test. Read, create, edit and automation depend on the tools it exposes.";
  const [formOpen, setFormOpen] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editingHasSecret, setEditingHasSecret] = useState(false);
  const [editingMask, setEditingMask] = useState<string | null>(null);
  const [draft, setDraft] = useState<ConnectorDraft>(EMPTY_CONNECTOR_DRAFT);
  const [saving, setSaving] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [testingId, setTestingId] = useState<string | null>(null);
  const [busyIds, setBusyIds] = useState<Record<string, boolean>>({});
  const writeLocksRef = useRef<Set<string>>(new Set());
  const [selected, setSelected] = useState<string | null>(null);
  const app = catalog.find((a) => a.preset.name === selected);
  const [urlPh, setUrlPh] = useState<string | null>(null);
  const [diagById, setDiagById] = useState<Record<string, ConnectorDiagnosticResult>>({});
  const [deleteTarget, setDeleteTarget] = useState<ConnectorView | null>(null);

  const load = useCallback(async () => {
    if (!isAuthenticated) {
      setConnectors([]);
      setLoadError(null);
      setLoading(false);
      return;
    }
    setLoading(true);
    setLoadError(null);
    try {
      const res = await apiFetch("/api/connectors");
      const data = (await res.json().catch(() => ({}))) as {
        connectors?: ConnectorView[];
        error?: string;
      };
      if (res.status === 401) {
        setConnectors([]);
        setLoadError(null);
        return;
      }
      if (res.status === 403) {
        setConnectors([]);
        setLoadError(data.error ?? t.adminOnlyNotice);
        return;
      }
      if (!res.ok) throw new Error(data.error ?? t.loadFailed);
      setConnectors(data.connectors ?? []);
    } catch (err) {
      const msg = err instanceof Error ? err.message : t.loadFailed;
      setLoadError(msg);
      toast.error(msg);
    } finally {
      setLoading(false);
    }
  }, [isAuthenticated, t.adminOnlyNotice, t.loadFailed]);

  useEffect(() => {
    if (authLoading) return;
    void load();
  }, [authLoading, load]);

  const [connecting, setConnecting] = useState(false);
  useEffect(() => {
    let outcome;
    try {
      outcome = sessionStorage.getItem(resultKey);
      sessionStorage.removeItem(resultKey);
    } catch {
      return;
    }
    if (!outcome) return;
    if (outcome === "connected") {
      setInstalled(true);
      toast.success(
        ["Google Drive connected", "Google Drive холбогдлоо", "Google Drive 연결됨"][i],
      );
    } else if (outcome === "cancelled")
      toast.info(["Connection cancelled", "Холболтыг цуцаллаа", "연결 취소됨"][i]);
    else
      toast.error(
        (outcome === "admin"
          ? ["Admin access required", "Админ эрх шаардлагатай", "관리자 권한 필요"]
          : outcome === "account"
            ? [
                "Choose your Evermind Google account",
                "Evermind-д нэвтэрсэн Google хаягаа сонгоно уу",
                "Evermind 로그인 계정을 선택하세요",
              ]
            : outcome === "permission"
              ? [
                  "Check Google Drive API access and allow file access.",
                  "Drive API болон файлын зөвшөөрлөө шалгана уу.",
                  "Drive API 및 파일 권한을 확인하세요.",
                ]
              : [
                  "Could not connect Google Drive",
                  "Google Drive холбож чадсангүй",
                  "Drive 연결 실패",
                ])[i],
      );
  }, [i]);
  const connectGoogle = () => {
    if (connecting) return;
    setConnecting(true);
    void startDrive().catch(() => {
      setConnecting(false);
      toast.error(
        [
          "Sign in and retry Google Drive",
          "Нэвтэрч Google Drive-г дахин холбоно уу",
          "로그인 후 다시 시도하세요",
        ][i],
      );
    });
  };

  const startCreate = () => {
    setEditingId(null);
    setEditingHasSecret(false);
    setEditingMask(null);
    setSelected(null);
    setUrlPh(null);
    setDraft(EMPTY_CONNECTOR_DRAFT);
    setFormOpen(true);
  };

  const applyPreset = (preset: ConnectorPreset) => {
    if (preset.name === "Google Drive") return connectGoogle();
    setEditingId(null);
    setEditingHasSecret(false);
    setEditingMask(null);
    setSelected(preset.name);
    setUrlPh(preset.urlPlaceholder);
    setDraft(draftFromPreset(preset));

    setFormOpen(true);
  };

  const startEdit = (c: ConnectorView) => {
    setEditingId(c.id);
    setEditingHasSecret(c.hasSecret);
    setEditingMask(c.secretMask);
    setSelected(null);
    setUrlPh(null);
    setDraft({
      name: c.name,
      kind: c.kind,
      endpointUrl: c.endpointUrl,
      authType: c.authType,
      authHeaderName: c.authHeaderName ?? "X-API-Key",
      authSecret: "",
      autoApprove: Boolean(c.autoApprove),
    });
    setFormOpen(true);
  };

  const save = async () => {
    const lockKey = editingId ? `save:${editingId}` : "save:create";
    const validationErr = validateConnectorDraft(draft, lang);
    if (validationErr) {
      toast.error(validationErr);
      return;
    }
    if (!claimWriteLock(writeLocksRef.current, lockKey)) return;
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
      setInstalled(true);
      setFormOpen(false);
      setEditingId(null);
      setDraft(EMPTY_CONNECTOR_DRAFT);
      await load();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Could not save connector");
    } finally {
      releaseWriteLock(writeLocksRef.current, lockKey);
      setSaving(false);
    }
  };

  const toggle = async (c: ConnectorView, enabled: boolean) => {
    const lockKey = `toggle:${c.id}`;
    if (!claimWriteLock(writeLocksRef.current, lockKey)) return;
    setBusyIds((prev) => ({ ...prev, [c.id]: true }));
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
    } finally {
      releaseWriteLock(writeLocksRef.current, lockKey);
      setBusyIds((prev) => ({ ...prev, [c.id]: false }));
    }
  };

  const toggleAutoApprove = async (c: ConnectorView, autoApprove: boolean) => {
    const lockKey = `auto:${c.id}`;
    if (!claimWriteLock(writeLocksRef.current, lockKey)) return;
    setBusyIds((prev) => ({ ...prev, [c.id]: true }));
    try {
      const res = await apiFetch("/api/connectors", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "toggleAutoApprove", id: c.id, autoApprove }),
      });
      const data = (await res.json().catch(() => ({}))) as {
        connector?: ConnectorView;
        error?: string;
      };
      if (!res.ok || !data.connector) throw new Error(data.error ?? "Failed to update connector");
      setConnectors((prev) => prev.map((x) => (x.id === c.id ? data.connector! : x)));
      toast.success(t.autoRunUpdatedToast);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Failed to update connector");
    } finally {
      releaseWriteLock(writeLocksRef.current, lockKey);
      setBusyIds((prev) => ({ ...prev, [c.id]: false }));
    }
  };

  const runTest = async (c: ConnectorView) => {
    const lockKey = `test:${c.id}`;
    if (!claimWriteLock(writeLocksRef.current, lockKey)) return;
    setTestingId(c.id);
    try {
      const res = await apiFetch("/api/connectors/test", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ connectorId: c.id }),
      });
      const data = (await res.json().catch(() => ({}))) as Partial<ConnectorDiagnosticResult> & {
        error?: string;
      };
      if (!res.ok)
        throw new Error(data.error ?? formatDiagnosticError(data.errorCode, undefined, lang));
      const diag: ConnectorDiagnosticResult = {
        ok: Boolean(data.ok),
        status: data.status === "ok" ? "ok" : "error",
        latencyMs: typeof data.latencyMs === "number" ? data.latencyMs : 0,
        toolCount: typeof data.toolCount === "number" ? data.toolCount : (data.tools?.length ?? 0),
        tools: Array.isArray(data.tools) ? data.tools : [],
        ...(data.errorCode ? { errorCode: data.errorCode } : {}),
        ...(data.error ? { error: data.error } : {}),
      };
      setDiagById((prev) => ({ ...prev, [c.id]: diag }));
      if (diag.ok) {
        const suffix =
          c.kind === "mcp_server"
            ? ` · ${t.discoveredTools(diag.toolCount)}`
            : ` (${diag.latencyMs}ms)`;
        toast.success(`${t.testOk}${suffix}`);
      } else {
        toast.error(formatDiagnosticError(diag.errorCode, diag.error, lang));
      }
      await load();
    } catch (err) {
      toast.error(
        err instanceof Error ? err.message : formatDiagnosticError(undefined, undefined, lang),
      );
    } finally {
      releaseWriteLock(writeLocksRef.current, `test:${c.id}`);
      setTestingId(null);
    }
  };

  const confirmDelete = async () => {
    if (!deleteTarget) return;
    const lockKey = `delete:${deleteTarget.id}`;
    if (!claimWriteLock(writeLocksRef.current, lockKey)) return;
    setDeleting(true);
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
    } finally {
      releaseWriteLock(writeLocksRef.current, lockKey);
      setDeleting(false);
    }
  };

  return (
    <div className="mx-auto max-w-[880px] space-y-4 pb-24">
      <div className="flex flex-wrap items-center gap-2 rounded-xl border border-amber-500/30 bg-amber-500/10 px-3 py-2 text-xs text-foreground">
        <span className="inline-flex shrink-0 items-center rounded-full bg-amber-500/20 px-2 py-0.5 text-[10px] font-semibold text-amber-700 dark:text-amber-300">
          {t.adminOnlyBadge}
        </span>
        <span className="min-w-0 flex-1 text-muted-foreground">{t.adminOnlyNotice}</span>
      </div>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="inline-flex rounded-full border border-border p-1 text-sm">
          {[
            ["Marketplace", "Каталог", "마켓플레이스"][i],
            ["Installed", "Нэмсэн", "설치됨"][i],
          ].map((label, n) => (
            <button
              type="button"
              key={n}
              aria-pressed={installed === Boolean(n)}
              className="min-h-10 rounded-full px-3 font-medium text-muted-foreground aria-pressed:bg-muted aria-pressed:text-foreground"
              onClick={() => setInstalled(Boolean(n))}
            >
              {label}
              {n === 1 && isAuthenticated && !loading && !loadError && " · " + (connectors.length + 1)}
            </button>
          ))}
        </div>
        <Button variant="ghost" onClick={startCreate} className="gap-1">
          <Plus size={16} />
          {["Custom", "Гараар нэмэх", "직접 추가"][i]}
        </Button>
      </div>
      {connecting && (
        <p role="status" className="text-sm">
          {["Opening Google…", "Google нээж байна…", "Google 여는 중…"][i]}
        </p>
      )}
      {!installed && <ConnectorMarket onAdd={applyPreset} />}
      <Dialog
        open={formOpen}
        onOpenChange={(open) => {
          if (!saving && !open) {
            setFormOpen(false);
            setDraft(EMPTY_CONNECTOR_DRAFT);
            setEditingId(null);
          }
        }}
      >
        <DialogContent
          aria-describedby={undefined}
          className="max-h-[85vh] w-[calc(100%-1.5rem)] max-w-xl overflow-y-auto overscroll-contain rounded-2xl p-5 supports-[height:100dvh]:max-h-[85dvh] [&_input]:min-w-0 [&_select]:min-w-0"
        >
          <DialogTitle className="flex flex-wrap items-center gap-2.5 pr-6">
            {app && <AppIcon icon={app.icon} />}
            <span>{editingId ? t.edit : (app?.preset.name ?? t.add)}</span>
            <span className="rounded-full bg-amber-500/20 px-2 py-0.5 text-[10px] font-semibold text-amber-700 dark:text-amber-300">
              {t.adminOnlyBadge}
            </span>
          </DialogTitle>
          {draft.kind === "mcp_server" && <p className="text-sm text-muted-foreground">{hint}</p>}
          {!app && (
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
                  onChange={(e) =>
                    setDraft((d) => ({ ...d, kind: e.target.value as ConnectorKind }))
                  }
                  className="h-10 w-full rounded-lg border border-border bg-background px-3 text-base text-foreground outline-none focus:border-primary disabled:opacity-60"
                >
                  <option value="mcp_server">{t.kinds.mcp_server}</option>
                  <option value="webhook">{t.kinds.webhook}</option>
                  <option value="web_allowlist">{t.kinds.web_allowlist}</option>
                </select>
              </label>
            </div>
          )}

          <label className="block space-y-1">
            <span className="text-xs text-muted-foreground">{t.url}</span>
            <input
              type="url"
              autoComplete="off"
              value={draft.endpointUrl}
              onChange={(e) => setDraft((d) => ({ ...d, endpointUrl: e.target.value }))}
              placeholder={urlPh ?? t.urlPh}
              className="h-10 w-full rounded-lg border border-border bg-background px-3 text-base text-foreground outline-none focus:border-primary"
            />
          </label>

          <div className="grid gap-3 sm:grid-cols-2">
            <label className="block space-y-1">
              <span className="text-xs text-muted-foreground">{t.authType}</span>
              <select
                value={isHmacDraft(draft) ? "hmac" : draft.authType}
                onChange={(e) => {
                  const val = e.target.value;
                  if (val === "hmac") {
                    setDraft((d) => ({
                      ...d,
                      authType: "header",
                      authHeaderName: HMAC_SIGNATURE_HEADER,
                    }));
                  } else {
                    const nextAuth = val as ConnectorAuthType;
                    setDraft((d) => ({
                      ...d,
                      authType: nextAuth,
                      authHeaderName:
                        nextAuth === "header" && isHmacSignatureHeader(d.authHeaderName)
                          ? "X-API-Key"
                          : d.authHeaderName,
                    }));
                  }
                }}
                className="h-10 w-full rounded-lg border border-border bg-background px-3 text-base text-foreground outline-none focus:border-primary"
              >
                <option value="none">{t.authTypes.none}</option>
                <option value="bearer">{t.authTypes.bearer}</option>
                <option value="header">{t.authTypes.header}</option>
                {draft.kind === "webhook" && <option value="hmac">{t.authTypes.hmac}</option>}
              </select>
            </label>

            {draft.authType === "header" && !isHmacDraft(draft) && (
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

          {isHmacDraft(draft) && (
            <p className="flex items-start gap-1.5 rounded-lg border border-primary/25 bg-primary/5 px-2.5 py-2 text-[11px] text-muted-foreground">
              <KeyRound className="mt-0.5 size-3.5 shrink-0 text-primary" />
              <span>{t.hmacHint}</span>
            </p>
          )}

          {draft.authType !== "none" && (
            <label className="block space-y-1">
              <span className="text-xs text-muted-foreground">{t.secret}</span>
              <input
                type="password"
                autoComplete="new-password"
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

          <div className="space-y-1.5 rounded-lg border border-border/80 bg-background/60 p-2.5">
            <p className="text-xs font-medium text-foreground">{t.execModeLabel}</p>
            <div className="grid gap-1.5 sm:grid-cols-2">
              <button
                type="button"
                onClick={() => setDraft((d) => ({ ...d, autoApprove: false }))}
                className={`rounded-lg border px-2.5 py-2 text-left text-xs transition-colors ${
                  !draft.autoApprove
                    ? "border-primary bg-primary/10 font-medium text-primary"
                    : "border-border bg-card text-muted-foreground hover:text-foreground"
                }`}
              >
                {t.execModeSafe}
              </button>
              <button
                type="button"
                onClick={() => setDraft((d) => ({ ...d, autoApprove: true }))}
                className={`rounded-lg border px-2.5 py-2 text-left text-xs transition-colors ${
                  draft.autoApprove
                    ? "border-amber-500/60 bg-amber-500/10 font-medium text-amber-600 dark:text-amber-400"
                    : "border-border bg-card text-muted-foreground hover:text-foreground"
                }`}
              >
                {t.execModeTrusted}
              </button>
            </div>
            <p className="text-[11px] text-muted-foreground">{t.execModeHint}</p>
          </div>

          <div className="flex flex-wrap justify-end gap-2 pt-1">
            <Button
              type="button"
              variant="outline"
              size="sm"
              disabled={saving}
              onClick={() => {
                setDraft(EMPTY_CONNECTOR_DRAFT);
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
        </DialogContent>
      </Dialog>
      {installed && (
        <>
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

          {!authLoading && !isAuthenticated ? (
            <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-border bg-card p-4 text-xs">
              <span className="text-muted-foreground">{t.signInTitle}</span>
              <Link
                to="/auth"
                className="inline-flex min-h-9 items-center rounded-lg bg-primary px-3 py-1.5 font-medium text-primary-foreground"
              >
                {t.signInCta}
              </Link>
            </div>
          ) : loading ? (
            <div className="flex items-center justify-center rounded-xl border border-border bg-card py-10 text-xs text-muted-foreground">
              <Loader2 className="mr-2 size-4 animate-spin" />
            </div>
          ) : loadError ? (
            <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-destructive/40 bg-destructive/10 p-4 text-xs">
              <span className="flex items-center gap-2 text-destructive">
                <AlertTriangle className="size-4 shrink-0" />
                {loadError}
              </span>
              <Button
                type="button"
                size="sm"
                variant="outline"
                onClick={() => void load()}
                className="gap-1.5"
              >
                <RefreshCw className="size-3.5" />
                {t.retry}
              </Button>
            </div>
          ) : connectors.length === 0 ? (
            <div className="rounded-xl border border-dashed border-border bg-card/50 p-6 text-center text-xs text-muted-foreground">
              {t.empty}
            </div>
          ) : (
            <div className="space-y-3">
              {connectors.map((c) => {
                const diag = diagById[c.id];
                const st = deriveConnectorHealth(c, lang, diag?.errorCode);
                const rowBusy = Boolean(busyIds[c.id]);
                const hmacMode =
                  c.kind === "webhook" &&
                  c.authType === "header" &&
                  isHmacSignatureHeader(c.authHeaderName);
                return (
                  <div
                    key={c.id}
                    className="space-y-2.5 rounded-xl border border-border bg-card p-3.5"
                  >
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
                                  : st.tone === "warn"
                                    ? "bg-amber-500/15 text-amber-600 dark:text-amber-400"
                                    : st.tone === "error"
                                      ? "bg-destructive/10 text-destructive"
                                      : "bg-muted text-muted-foreground"
                              }`}
                            >
                              {st.tone === "ok" && <CheckCircle2 className="size-3" />}
                              {st.tone === "warn" && <AlertTriangle className="size-3" />}
                              {st.tone === "error" && <XCircle className="size-3" />}
                              {st.label}
                              {diag ? ` · ${diag.latencyMs}ms` : ""}
                            </span>
                            {diag?.ok && c.kind === "mcp_server" && (
                              <span className="rounded-full bg-primary/10 px-2 py-0.5 text-[10px] font-medium text-primary">
                                {t.discoveredTools(diag.toolCount)}
                              </span>
                            )}
                            <span
                              className={`rounded-full px-2 py-0.5 text-[10px] font-medium ${
                                c.autoApprove
                                  ? "bg-amber-500/15 text-amber-600 dark:text-amber-400"
                                  : "bg-muted text-muted-foreground"
                              }`}
                            >
                              {c.autoApprove ? t.execModeTrusted : t.execModeSafe}
                            </span>
                          </div>
                          <p className="mt-0.5 truncate text-xs text-muted-foreground">
                            {c.endpointUrl === DRIVE_URL
                              ? [
                                  "Google access expires. Reconnect when needed.",
                                  "Эрхийн хугацаа дуусвал дахин холбоно уу.",
                                  "만료 시 다시 연결하세요.",
                                ][i]
                              : c.endpointUrl}
                          </p>
                          {c.endpointUrl !== DRIVE_URL && c.hasSecret && (
                            <p className="mt-0.5 text-[11px] text-muted-foreground">
                              {hmacMode
                                ? `HMAC-SHA256 (${c.authHeaderName})`
                                : c.authType === "header"
                                  ? c.authHeaderName
                                  : "Bearer"}{" "}
                              · <span className="font-mono">{c.secretMask}</span>
                            </p>
                          )}
                          {c.lastStatus === "error" && (diag?.errorCode || c.lastError) && (
                            <p className="mt-1 break-words text-[11px] text-destructive">
                              {diag?.errorCode
                                ? formatDiagnosticError(
                                    diag.errorCode,
                                    c.lastError ?? undefined,
                                    lang,
                                  )
                                : c.lastError}
                            </p>
                          )}
                        </div>
                      </div>
                      <Switch
                        checked={c.enabled}
                        disabled={rowBusy}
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

                    <div className="flex flex-wrap items-center justify-between gap-2 border-t border-border/60 pt-2">
                      <button
                        type="button"
                        disabled={rowBusy}
                        onClick={() => void toggleAutoApprove(c, !c.autoApprove)}
                        title={t.execModeHint}
                        className={`rounded-lg border px-2 py-1 text-[11px] font-medium transition-colors disabled:opacity-50 ${
                          c.autoApprove
                            ? "border-amber-500/50 bg-amber-500/10 text-amber-600 dark:text-amber-400"
                            : "border-border bg-background text-muted-foreground hover:text-foreground"
                        }`}
                      >
                        {t.execModeLabel}: {c.autoApprove ? t.execModeTrusted : t.execModeSafe}
                      </button>
                      <div className="flex flex-wrap items-center gap-1.5">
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
                        {c.endpointUrl === DRIVE_URL ? (
                          <Button
                            size="sm"
                            variant="outline"
                            disabled={connecting}
                            onClick={connectGoogle}
                          >
                            {["Reconnect", "Дахин холбох", "다시 연결"][i]}
                          </Button>
                        ) : (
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
                        )}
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
                  </div>
                );
              })}
            </div>
          )}
        </>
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
              disabled={deleting}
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
