// Run with bun scripts/bench/mining-load.ts. Loopback only, no production credentials.
import assert from "node:assert/strict";
import { QueryClient } from "@tanstack/react-query";
import { pollQueue } from "../../src/lib/mining-poll";
import type { MiningJob } from "../../src/lib/mining-jobs";

for (const users of [10, 20]) {
  const clients = Array.from({ length: users }, () => new QueryClient());
  const fixtures = clients.map((_, owner) =>
    JSON.stringify(
      Array.from({ length: 750 }, (_, i) => ({
        id: owner + "-" + i,
        status: i < 3 ? "running" : "done",
        updatedAt: "2026-01-01T00:00:00Z",
        vaultId: i < 3 ? null : "vault-" + i,
        nextIndex: 4,
        totalChunks: 10,
      })),
    ),
  );
  let calls = 0;
  const server = Bun.serve({
    hostname: "127.0.0.1",
    port: 0,
    fetch(request) {
      calls++;
      return new Response(fixtures[Number(new URL(request.url).pathname.slice(1))], {
        headers: { "Content-Type": "application/json" },
      });
    },
  });
  const times: number[] = [];
  try {
    for (let round = 0; round < 6; round++) {
      await Promise.all(
        clients.map(async (client, i) => {
          const start = performance.now();
          const results = await Promise.all(
            Array.from({ length: 3 }, () =>
              pollQueue(client, String(i), async () => {
                const res = await fetch(new URL("/" + i, server.url));
                return (await res.json()) as MiningJob[];
              }),
            ),
          );
          times.push(performance.now() - start);
          for (const rows of results)
            assert.ok(rows.length === 750 && rows.every((r) => r.id.startsWith(i + "-")));
        }),
      );
    }
    console.log({
      users,
      calls,
      expected: users * 6,
      p95ms: Math.round(times.sort((a, b) => a - b)[Math.ceil(times.length * 0.95) - 1]!),
    });
    if (calls !== users * 6) process.exitCode = 1;
  } finally {
    server.stop(true);
    clients.forEach((c) => c.clear());
  }
}
