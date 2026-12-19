import { test } from "node:test";
import assert from "node:assert/strict";
import {
  listConnectorsForExecution,
  updateUserConnector,
  type ConnectorExecutionRecord,
} from "./connectors-db.server";
import { claimApprovalTransition } from "./agent-runs-db.server";
import { isSafeEndpoint, isAllowedAiEndpoint, isAllowedWebPage } from "./safe-endpoint";
import { executeResolvedTool } from "./connectors/registry";
import { agentRunErrorResponse, AgentRunError } from "./agent-run-error";
import { aiErrorResponse, UserAiError } from "./user-ai.server";
import { stepAutonomousRun, approveAgentAction } from "./evermind-agent.server";

const id = "11111111-1111-4111-8111-111111111111";
const endpointUrl = "https://example.org/";
function database() {
  const row = {
    id,
    user_id: id,
    endpoint_url: endpointUrl,
    kind: "webhook",
    auth_type: "none",
    enabled: true,
    status: "waiting_approval",
    current_step: 2,
    pending_approval: { stepIndex: 2, connectorId: id, toolName: "post" },
  };
  const filters: Record<string, unknown> = {};
  let patch: Record<string, unknown> | undefined;
  let queries = 0;
  const builder = {
    from() {
      queries++;
      return this;
    },
    select() {
      return this;
    },
    eq(key: string, value: unknown) {
      if (patch) filters[key] = value;
      return this;
    },
    order() {
      return { data: [row] };
    },
    update(value: Record<string, unknown>) {
      patch = value;
      return this;
    },
    maybeSingle() {
      return { data: row };
    },
    rpc(fn: string) {
      return { data: fn === "has_role", error: null };
    },
    single() {
      return { data: { ...row, ...patch } };
    },
  };
  return { db: async () => builder as never, filters, queries: () => queries, patch: () => patch };
}
test("empty selection skips DB, omitted selection queries enabled connectors", async () => {
  const q = database();
  assert.deepEqual(await listConnectorsForExecution(id, [], q.db), []);
  assert.equal(q.queries(), 0);
  assert.equal((await listConnectorsForExecution(id, undefined, q.db)).length, 1);
  assert.equal(q.queries(), 1);
});
test("only changed endpoints clear health", async () => {
  for (const changed of [true, false]) {
    const q = database();
    await updateUserConnector(
      id,
      { id, endpointUrl: changed ? endpointUrl + "new" : endpointUrl },
      q.db,
    );
    assert.equal(q.patch()?.["last_status"], changed ? "untested" : undefined);
    for (const key of ["last_error", "last_tested_at"])
      assert.equal(q.patch()?.[key], changed ? null : undefined);
  }
});
test("approval update predicates include step and status", async () => {
  const q = database();
  await claimApprovalTransition(id, id, 2, id, 60, q.db);
  assert.equal(q.filters["current_step"], 2);
  assert.equal(q.filters["status"], "waiting_approval");
});
test("POST errors retain domain and provider status", async () => {
  const store = {
    claimRunLease: async () => null,
    getAgentRun: async () => null,
    claimApprovalTransition: async () => null,
  };
  const status = (e: unknown) => agentRunErrorResponse(e, aiErrorResponse).status;
  await assert.rejects(stepAutonomousRun(id, id, "en", { store }), (e) => status(e) === 404);
  await assert.rejects(
    approveAgentAction(id, id, 0, "en", {
      store: { ...store, getAgentRun: async () => ({ status: "completed" }) as never },
    }),
    (e) => status(e) === 409,
  );
  assert.equal(status(new AgentRunError("invalid", 400)), 400);
  assert.equal(status(new UserAiError("quota", "quota", 429)), 429);
});
test("normalized host policy", () => {
  for (const host of [
    "localhost.",
    "x.localhost..",
    "x.internal.",
    "[::]",
    "[0:0:0:0:0:0:0:1]",
    "[febf::1]",
    "[fc00::1]",
    "[::ffff:127.0.0.1]",
    "[::127.0.0.1]",
    "[::7f00:1]",
    "[0:0:0:0:0:ffff:a00:1]",
    "[64:ff9b::1]",
    "[100::1]",
    "[2001:db8::1]",
  ])
    assert.equal(isSafeEndpoint("https://" + host), false, host);
  assert.ok(isSafeEndpoint("https://[2606:4700:4700::1111]"));
  assert.ok(isAllowedAiEndpoint("https://api.openai.com."));
  assert.ok(isAllowedWebPage("https://en.wikipedia.org."));
});
const connector: ConnectorExecutionRecord = {
  id,
  userId: id,
  endpointUrl,
  name: "test",
  enabled: true,
  authType: "none",
  authSecret: null,
  authHeaderName: null,
  autoApprove: false,
  allowedTools: [],
  kind: "webhook",
};
for (const [kind, tool] of [
  ["webhook", "webhook.post"],
  ["mcp_server", "call"],
  ["web_allowlist", "web.read_page"],
] as const) {
  test(kind + " rejects prohibited redirect before next request", async () => {
    let count = 0;
    const fetchImpl = (async () => {
      count++;
      return Response.redirect(
        kind === "web_allowlist" && count === 1
          ? "https://sub.example.org"
          : "https://other.example",
        307,
      );
    }) as typeof fetch;
    const result = await executeResolvedTool(id, [{ ...connector, kind }], id, tool, {}, fetchImpl);
    assert.match(result.error ?? "", /redirect/i);
    assert.equal(count, kind === "web_allowlist" ? 2 : 1);
  });
}
test("MCP rejects unlisted tool before initialization", async () => {
  let calls = 0;
  const result = await executeResolvedTool(
    id,
    [
      {
        ...connector,
        kind: "mcp_server",
        allowedTools: [{ name: "ok", description: "ok", readOnly: true }],
      },
    ],
    id,
    "other",
    {},
    (async () => {
      calls++;
      return new Response();
    }) as typeof fetch,
  );
  assert.equal(result.error, "MCP tool is not in allowedTools.");
  assert.equal(calls, 0);
});
