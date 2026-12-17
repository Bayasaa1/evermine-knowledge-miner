import type { ConnectorAuthType, ConnectorKind } from "../agent-types";
export const HMAC_SIGNATURE_HEADER = "X-Evermind-Signature";
export const HMAC_TIMESTAMP_HEADER = "X-Evermind-Timestamp";
export function isHmacSignatureHeader(headerName: string | null | undefined): boolean {
  return /^(?:x-evermind-signature(?:-256)?|x-(?:hub-)?signature-256)$/i.test(
    headerName?.trim() ?? "",
  );
}
export type ConnectorPresetId =
  | "notion_mcp"
  | "slack_discord_webhook"
  | "generic_mcp"
  | "docs_allowlist"
  | "sheets_mcp"
  | "figma_mcp"
  | "github_linear_mcp"
  | "automation_mcp";
export type ConnectorPreset = {
  id: ConnectorPresetId;
  name: string;
  kind: ConnectorKind;
  urlPlaceholder: string;
  authType: ConnectorAuthType;
  authHeaderName?: string;
  hmacSigning?: boolean;
  badge: "MCP" | "Webhook" | "Docs";
};
export const CONNECTOR_PRESETS: readonly ConnectorPreset[] = [
  {
    id: "notion_mcp",
    name: "Notion MCP",
    kind: "mcp_server",
    urlPlaceholder: "https://mcp.notion.com/mcp",
    authType: "bearer",
    badge: "MCP",
  },
  {
    id: "slack_discord_webhook",
    name: "Slack / Discord Webhook",
    kind: "webhook",
    urlPlaceholder: "https://hooks.slack.com/services/...",
    authType: "header",
    authHeaderName: HMAC_SIGNATURE_HEADER,
    hmacSigning: true,
    badge: "Webhook",
  },
  {
    id: "generic_mcp",
    name: "Generic MCP Server",
    kind: "mcp_server",
    urlPlaceholder: "https://mcp.example.com/rpc",
    authType: "bearer",
    badge: "MCP",
  },
  {
    id: "docs_allowlist",
    name: "Read-Only Docs / API",
    kind: "web_allowlist",
    urlPlaceholder: "https://docs.example.com/",
    authType: "none",
    badge: "Docs",
  },
  {
    id: "sheets_mcp",
    name: "Excel / Google Sheets MCP",
    kind: "mcp_server",
    urlPlaceholder: "https://mcp.zapier.com/api/mcp/s/.../mcp",
    authType: "bearer",
    badge: "MCP",
  },
  {
    id: "figma_mcp",
    name: "Figma MCP",
    kind: "mcp_server",
    urlPlaceholder: "https://mcp.figma.com/mcp",
    authType: "bearer",
    badge: "MCP",
  },
  {
    id: "github_linear_mcp",
    name: "GitHub / Linear MCP",
    kind: "mcp_server",
    urlPlaceholder: "https://api.githubcopilot.com/mcp/",
    authType: "bearer",
    badge: "MCP",
  },
  {
    id: "automation_mcp",
    name: "n8n / Zapier / Make MCP",
    kind: "mcp_server",
    urlPlaceholder: "https://your-n8n.example.com/mcp/...",
    authType: "bearer",
    badge: "MCP",
  },
];
