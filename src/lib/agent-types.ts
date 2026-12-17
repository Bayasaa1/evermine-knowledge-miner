/**
 * Shared browser-safe types for Evermind Connectors and Autonomous Agent runs.
 */

export type ConnectorKind = "mcp_server" | "webhook" | "web_allowlist";

export type ConnectorAuthType = "none" | "bearer" | "header";

export type ConnectorHealthStatus = "ok" | "error" | "untested";

export type ConnectorToolDef = {
  name: string;
  description: string;
  readOnly: boolean;
  inputSchema?: Record<string, unknown> | undefined;
};

export type ConnectorView = {
  autoApprove?: boolean | undefined;
  id: string;
  kind: ConnectorKind;
  name: string;
  endpointUrl: string;
  authType: ConnectorAuthType;
  authHeaderName: string | null;
  hasSecret: boolean;
  secretMask: string | null;
  allowedTools: ConnectorToolDef[];
  enabled: boolean;
  lastTestedAt: string | null;
  lastStatus: ConnectorHealthStatus;
  lastError: string | null;
  createdAt: string;
  updatedAt: string;
};

export type AgentRunStatus =
  "queued" | "running" | "waiting_approval" | "completed" | "failed" | "cancelled";

export type AgentStepKind =
  | "plan"
  | "tool_call"
  | "tool_result"
  | "approval_request"
  | "approval_decision"
  | "final"
  | "error";

export type AgentStepStatus = "ok" | "pending" | "approved" | "rejected" | "error";

export type PendingApproval = {
  targetRoomTitle?: string | undefined;
  draftMessage?: string | undefined;
  stepIndex: number;
  connectorId: string;
  connectorName: string;
  toolName: string;
  method: string;
  summary: string;
  args: Record<string, unknown>;
};

export type AgentRunView = {
  selectedMindIds?: string[] | undefined;
  stepCount?: number | undefined;
  id: string;
  operatorMindId: string;
  goal: string;
  connectorIds: string[];
  status: AgentRunStatus;
  currentStep: number;
  maxSteps: number;
  pendingApproval: PendingApproval | null;
  finalAnswer: string | null;
  errorMessage: string | null;
  createdAt: string;
  updatedAt: string;
};

export type AgentStepView = {
  id: string;
  runId: string;
  stepIndex: number;
  kind: AgentStepKind;
  connectorId: string | null;
  toolName: string | null;
  inputJson: unknown;
  outputJson: unknown;
  status: AgentStepStatus;
  durationMs: number | null;
  createdAt: string;
};

export type ConnectorErrorCode =
  | "INVALID_URL"
  | "SSRF_BLOCKED"
  | "TIMEOUT"
  | "AUTH_FAILED"
  | "RATE_LIMITED"
  | "HTTP_ERROR"
  | "UNREACHABLE"
  | "INVALID_RESPONSE"
  | "MCP_ERROR"
  | "UNKNOWN";
export type ConnectorDiagnosticResult = {
  ok: boolean;
  status: "ok" | "error";
  latencyMs: number;
  toolCount: number;
  tools: ConnectorToolDef[];
  error?: string;
  errorCode?: ConnectorErrorCode;
};
