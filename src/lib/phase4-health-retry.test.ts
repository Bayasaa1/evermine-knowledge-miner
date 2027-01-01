import { test } from "node:test";
import assert from "node:assert/strict";
import { MiningRetryError, retryFailedMiningJobsForUser as retry } from "./mining-retry.server";
import { checkPublicHealth } from "./public-health.server";
import { MINING_LEASE_STALE_MS } from "./mining-jobs";

const owner = crypto.randomUUID();
const nowMs = Date.now();
function job(status: string, age = 600_000, user_id = owner, project_id = owner) {
  return {
    id: crypto.randomUUID(),
    status,
    user_id,
    project_id,
    updated_at: new Date(nowMs - age).toISOString(),
    next_index: 7,
    results: ["saved"],
    retry_after: null as string | null,
    last_error: "failed",
    attempts: 3,
  };
}

function database(rows: ReturnType<typeof job>[]) {
  return {
    from(table: string) {
      assert.equal(table, "mining_jobs");
      return {
        update(patch: object) {
          assert.deepEqual(patch, {
            status: "queued",
            attempts: 0,
            last_error: null,
            retry_after: null,
          });
          let scoped = false;
          let matches = rows;
          return {
            eq(key: "user_id" | "status" | "project_id", value: string) {
              if (key === "user_id" && value === owner) scoped = true;
              matches = matches.filter((row) => row[key] === value);
              return this;
            },
            in(key: "status" | "id", values: string[]) {
              matches = matches.filter((row) => values.includes(row[key]));
              return this;
            },
            or(filter: string) {
              const prefix = "retry_after.is.null,retry_after.lte.";
              assert.ok(filter.startsWith(prefix));
              matches = matches.filter((row) => !row.retry_after || row.retry_after <= filter.slice(prefix.length));
              return this;
            },
            lt(key: "updated_at", value: string) {
              matches = matches.filter((row) => row[key] < value);
              return this;
            },
            select(key: string) {
              assert.ok(scoped);
              assert.equal(key, "id");
              return { data: matches.map((row) => Object.assign(row, patch)), error: null };
            },
          };
        },
      };
    },
  } as never;
}

test("retry preserves active leases, foreign jobs, user decisions and checkpoints", async () => {
  const eligible = ["running", "error", "abandoned", "paused_quota"].map((s) => job(s));
  const untouched = [
    job("running", 60_000),
    job("running", MINING_LEASE_STALE_MS),
    job("paused_user"),
    job("stopped"),
    job("done"),
    job("running", 600_000, crypto.randomUUID()),
    job("error", 0, crypto.randomUUID()),
  ];
  const before = structuredClone(untouched);
  const result = await retry(
    owner,
    { nowMs },
    { sb: database([...eligible, ...untouched]), skipRateLimit: true },
  );
  assert.deepEqual(result, {
    ok: true,
    retriedCount: 4,
    stalledRecovered: 1,
    failedReset: 3,
    jobIds: eligible.map((row) => row.id),
  });
  assert.deepEqual(untouched, before);
  for (const row of eligible) {
    assert.equal(row.status, "queued");
    assert.equal(row.next_index, 7);
    assert.deepEqual(row.results, ["saved"]);
  }
});

test("both updates intersect project and job filters, including empty selections", async () => {
  const rows = ["running", "error"].flatMap((s) => [
    job(s),
    job(s, 600_000, owner, crypto.randomUUID()),
  ]);
  const deps = { sb: database(rows), skipRateLimit: true };
  assert.equal((await retry(owner, { jobIds: [] }, deps)).retriedCount, 0);
  const jobIds = rows.filter((r) => r.project_id !== owner).map((r) => r.id);
  assert.equal((await retry(owner, { projectId: owner, jobIds, nowMs }, deps)).retriedCount, 0);
});

test("retry rejects excess requests and invalid identifiers before writes", async () => {
  const status = (code: number) => (e: unknown) =>
    e instanceof MiningRetryError && e.status === code;
  await assert.rejects(
    retry(
      owner,
      {},
      {
        rateLimitFn(...args) {
          assert.deepEqual(args, ["mining-retry-failed", owner, 6]);
          return new Response(null, { status: 429 });
        },
      },
    ),
    status(429),
  );
  await assert.rejects(retry("bad"), status(400));
  await assert.rejects(retry(owner, { projectId: "" }), status(400));
  await assert.rejects(retry(owner, { jobIds: ["bad"] }), status(400));
});

test("health reports native auth and only a validated Pages commit", async () => {
  const sha = "0123456789abcdef".repeat(2) + "01234567";
  for (const commitSha of [sha, "", "sb_secret_LEAKED_12345", sha + "x"]) {
    const { payload, httpStatus } = await checkPublicHealth({
      commitSha,
      probeDb: async () => true,
    });
    assert.equal(httpStatus, 200);
    assert.deepEqual(payload, {
      status: "ok",
      dbReachable: true,
      timestamp: new Date(payload.timestamp).toISOString(),
      authMode: "direct",
      version: commitSha === sha ? sha.slice(0, 12) : "unknown",
      commitSha: commitSha === sha ? sha : null,
    });
  }
});

test("failed probes expose no diagnostics", async () => {
  for (const probeDb of [
    async () => false,
    async () => {
      throw new Error("sb_secret_LEAKED_12345");
    },
  ]) {
    const { payload, httpStatus } = await checkPublicHealth({ probeDb });
    assert.equal(httpStatus, 503);
    assert.equal(payload.status, "degraded");
    assert.equal(payload.dbReachable, false);
    assert.doesNotMatch(JSON.stringify(payload), /sb_secret_LEAKED_12345|Error:/);
  }
});

test("unresponsive database degrades within the probe deadline", async () => {
  let aborted = false;
  const result = await checkPublicHealth({
    timeoutMs: 80,
    probeDb: (signal) =>
      new Promise<boolean>((_resolve) => {
        signal.addEventListener("abort", () => {
          aborted = true;
        });
      }),
  });
  assert.equal(result.httpStatus, 503);
  assert.equal(result.payload.dbReachable, false);
  assert.equal(result.observability.outcome, "timeout");
  assert.equal(aborted, true);
  assert.ok(result.observability.dbLatencyMs >= 0 && result.observability.dbLatencyMs < 1500);
});

test("health probe records ok latency and avoids exact table counts in source", async () => {
  const { readFileSync } = await import("node:fs");
  const src = readFileSync("src/lib/public-health.server.ts", "utf8");
  assert.equal(src.includes('count: "exact"'), false);
  assert.match(src, /\.select\("id", \{ head: true \}\)\s*\.limit\(1\)/);

  const samples: number[] = [];
  for (let i = 0; i < 5; i += 1) {
    const res = await checkPublicHealth({ probeDb: async () => true });
    assert.equal(res.httpStatus, 200);
    assert.equal(res.observability.outcome, "ok");
    samples.push(res.observability.dbLatencyMs);
  }
  samples.sort((a, b) => a - b);
  const p95 = samples[Math.min(samples.length - 1, Math.floor(samples.length * 0.95))] ?? 0;
  assert.ok(p95 < 500);
});

test("bulk recovery preserves cooldowns even when other jobs are retryable", async () => {
  const rows = ["paused_quota", "error", "running"].map((status) => ({
    ...job(status), retry_after: new Date(nowMs + 60_000).toISOString(),
  }));
  const before = structuredClone(rows);
  const result = await retry(owner, { nowMs }, { sb: database(rows), skipRateLimit: true });
  assert.equal(result.retriedCount, 0);
  assert.deepEqual(rows, before);
});
