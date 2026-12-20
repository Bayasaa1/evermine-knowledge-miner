import assert from "node:assert/strict";
import test from "node:test";
import { authenticateCronRequest } from "./cron-auth";

test("mining can run independently without granting access to other cron jobs", async () => {
  const keys = [
    "CRON_SECRET",
    "MINING_CRON_SECRET",
    "PAYOUT_CRON_SECRET",
    "PAYOUT_CRON_SECRET_PREVIOUS",
  ];
  const saved = keys.map((key) => process.env[key]);
  const check = (authorization: string, scope?: "mining") =>
    authenticateCronRequest(
      new Request("https://example.org/", { headers: { authorization } }),
      scope,
    );
  try {
    for (const key of keys) delete process.env[key];
    // Missing credentials should not reveal which schedules have been configured.
    assert.equal((await check(""))?.status, 401);
    assert.equal((await check("", "mining"))?.status, 401);
    assert.equal((await check("Bearer mine", "mining"))?.status, 500);
    process.env["MINING_CRON_SECRET"] = "mine";
    assert.equal(await check("Bearer mine", "mining"), null);
    assert.equal((await check("Bearer mine"))?.status, 500);
    for (const invalid of ["", "mine", "Bearer wrong", "Bearer mine,other"]) {
      assert.equal((await check(invalid, "mining"))?.status, 401);
    }
    process.env["CRON_SECRET"] = "pages";
    assert.equal(await check("Bearer pages", "mining"), null);
    assert.equal((await check("Bearer mine", "mining"))?.status, 401);
    process.env["PAYOUT_CRON_SECRET"] = "current";
    process.env["PAYOUT_CRON_SECRET_PREVIOUS"] = "previous";
    assert.equal((await check("Bearer pages"))?.status, 401);
    const { Route } = await import("../../routes/api/public/cron/crypto-payouts");
    const { POST } = Route.options.server!.handlers as {
      POST(ctx: { request: Request }): Promise<Response>;
    };
    const request = new Request("https://example.org/api/public/cron/crypto-payouts", {
      method: "POST",
      headers: { authorization: "Bearer pages" },
    });
    assert.equal((await POST({ request })).status, 401);
    for (const token of ["current", "previous"]) {
      assert.equal(await check(`Bearer ${token}`), null);
      assert.equal((await check(`Bearer ${token}`, "mining"))?.status, 401);
    }
  } finally {
    keys.forEach((key, i) => {
      const value = saved[i];
      if (value === undefined) delete process.env[key];
      else process.env[key] = value;
    });
  }
});
