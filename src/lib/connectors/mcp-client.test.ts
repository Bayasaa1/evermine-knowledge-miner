import { describe, test } from "node:test";
import assert from "node:assert/strict";
import type { ConnectorExecutionRecord } from "@/lib/connectors-db.server";
import { callMcpConnectorTool, listMcpConnectorTools, normalizeMcpTools } from "./mcp-client";

const mcpConnector: ConnectorExecutionRecord = {
  id: "33333333-3333-4333-8333-333333333333",
  userId: "22222222-2222-4222-8222-222222222222",
  kind: "mcp_server",
  name: "Docs MCP",
  endpointUrl: "https://mcp.example.com/mcp",
  authType: "bearer",
  authHeaderName: null,
  authSecret: "mcp-secret-token",
  autoApprove: false,
  allowedTools: [],
  enabled: true,
};

describe("connectors/mcp-client", () => {
  test("defaults remote MCP tools to readOnly=false unless readOnlyHint is true", () => {
    const tools = normalizeMcpTools({
      tools: [
        { name: "read_doc", description: "Read doc", annotations: { readOnlyHint: true } },
        { name: "create_issue", description: "Create issue" },
      ],
    });
    assert.equal(tools.length, 2);
    assert.equal(tools[0]?.readOnly, true);
    assert.equal(tools[1]?.readOnly, false);
  });

  test("performs initialize -> tools/list and parses SSE responses", async () => {
    const methods: string[] = [];
    const sessionHeaders: Array<string | null> = [];

    const result = await listMcpConnectorTools(mcpConnector, {
      buildHeaders: () => ({ Authorization: "Bearer mcp-secret-token" }),
      safeFetch: async (_url, init) => {
        const body = JSON.parse(String(init.body)) as { method: string };
        methods.push(body.method);
        const h = new Headers(init.headers);
        sessionHeaders.push(h.get("Mcp-Session-Id"));

        if (body.method === "initialize") {
          return {
            status: 200,
            headers: new Headers({
              "content-type": "application/json",
              "mcp-session-id": "sess-42",
            }),
            text: JSON.stringify({ jsonrpc: "2.0", id: 1, result: { capabilities: {} } }),
          };
        }
        return {
          status: 200,
          headers: new Headers({ "content-type": "text/event-stream" }),
          text: `event: message\ndata: ${JSON.stringify({
            jsonrpc: "2.0",
            id: 2,
            result: {
              tools: [{ name: "ping", description: "Ping", annotations: { readOnlyHint: true } }],
            },
          })}\n\n`,
        };
      },
    });

    assert.deepEqual(methods, ["initialize", "tools/list"]);
    assert.deepEqual(sessionHeaders, [null, "sess-42"]);
    assert.equal(result[0]?.name, "ping");
    assert.equal(result[0]?.readOnly, true);
  });

  test("returns error when MCP tool call reports isError=true", async () => {
    const out = await callMcpConnectorTool(
      mcpConnector,
      "create_issue",
      { title: "Bug" },
      {
        buildHeaders: () => ({}),
        safeFetch: async (_url, init) => {
          const body = JSON.parse(String(init.body)) as { method: string };
          if (body.method === "initialize") {
            return {
              status: 200,
              headers: new Headers({ "content-type": "application/json" }),
              text: JSON.stringify({ jsonrpc: "2.0", id: 1, result: {} }),
            };
          }
          return {
            status: 200,
            headers: new Headers({ "content-type": "application/json" }),
            text: JSON.stringify({
              jsonrpc: "2.0",
              id: 2,
              result: { isError: true, content: [{ type: "text", text: "Permission denied" }] },
            }),
          };
        },
      },
    );
    assert.equal(out.ok, false);
    assert.ok(out.error?.includes("Permission denied"));
  });
});
