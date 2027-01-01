import { test } from "node:test";
import assert from "node:assert/strict";
import { driveRequest, executeDrive, sealDrive } from "./drive.server";
import { DRIVE_URL, driveTools } from "./drive";
import { workerContext } from "../worker-context.server";
import { executeResolvedTool, testConnectorConnection } from "./registry";
import type { ConnectorExecutionRecord } from "../connectors-db.server";

test("Drive binds encrypted grants to the owner, and lists only through Google", async () => {
  await workerContext.run({ env: { DRIVE_ENCRYPTION_KEY: "fixture-only" } }, async () => {
    const authSecret = await sealDrive("a", "fixture");
    assert.ok(!authSecret.includes("fixture"));
    const c: ConnectorExecutionRecord = {
      id: "drive",
      userId: "a",
      authSecret,
      endpointUrl: DRIVE_URL,
      name: "Google Drive",
      enabled: true,
      kind: "mcp_server",
      authType: "bearer",
      allowedTools: driveTools,
      authHeaderName: null,
      autoApprove: false,
    };
    let calls = 0;
    const transport = (async (url, init) => {
      calls++;
      assert.equal(new URL(String(url)).origin, "https://www.googleapis.com");
      assert.equal(init?.redirect, "manual");
      assert.equal(new Headers(init?.headers).get("Authorization"), "Bearer fixture");
      return Response.json({ files: [] });
    }) as typeof fetch;
    assert.equal((await testConnectorConnection(c, transport)).ok, true);
    assert.equal(
      (await executeResolvedTool("a", [c], "drive", "drive_list", {}, transport)).ok,
      true,
    );
    assert.equal(
      (await executeResolvedTool("b", [c], "drive", "drive_list", {}, transport)).ok,
      false,
    );
    await assert.rejects(executeDrive({ ...c, userId: "b" }, "drive_list", {}, transport));
    await assert.rejects(
      executeDrive({ ...c, endpointUrl: "https://example.org" }, "drive_list", {}, transport),
    );
    await assert.rejects(executeDrive(c, "delete", {}, transport));
    assert.equal(calls, 2);
  });
});
test("Drive folder creation is a write, expired grants fail closed", async () => {
  assert.equal(driveTools.find((t) => t.name === "drive_create_folder")?.readOnly, false);
  await driveRequest("fixture", "drive_create_folder", { name: "Reports" }, (async (_, init) => {
    assert.equal(init?.method, "POST");
    assert.equal(JSON.parse(String(init?.body)).name, "Reports");
    return Response.json({ id: "folder" });
  }) as typeof fetch);
  await assert.rejects(
    driveRequest(
      "fixture",
      "drive_list",
      {},
      (async () => new Response(null, { status: 401 })) as typeof fetch,
    ),
    /Reconnect/,
  );
});
