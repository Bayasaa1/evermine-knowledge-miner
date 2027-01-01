import { test } from "node:test";
import assert from "node:assert/strict";
import { QueryClient } from "@tanstack/react-query";
import { pollQueue } from "./mining-poll";
import type { MiningJob } from "./mining-jobs";

test("polls share a reconciliation, preserve unchanged display links, and respect account and revision changes", async () => {
  const client = new QueryClient();
  try {
    const restored = { id: "a", status: "done", vaultId: "saved", updatedAt: "one" } as MiningJob;
    const pending = { ...restored, status: "queued" as const, vaultId: null };
    const calls: boolean[] = [];
    const read = async (quick: boolean) => {
      calls.push(quick);
      return [quick ? pending : restored];
    };
    await Promise.all([pollQueue(client, "owner", read), pollQueue(client, "owner", read)]);
    assert.deepEqual(calls, [false]);
    assert.deepEqual(await pollQueue(client, "owner", read), [restored]);
    pending.updatedAt = "two";
    assert.deepEqual(await pollQueue(client, "owner", read), [pending]);
    await pollQueue(client, "other", read);
    assert.deepEqual(calls, [false, true, true, false]);
    assert.deepEqual(await pollQueue(client, "owner", async () => []), []);
  } finally {
    client.clear();
  }
});

test("a failed reconciliation cannot turn into duplicate work on the next poll", async () => {
  const client = new QueryClient();
  let reads = 0;
  try {
    for (let i = 0; i < 2; i++)
      await assert.rejects(
        pollQueue(client, "owner", async () => {
          reads++;
          throw new Error("offline");
        }),
        /offline/,
      );
    assert.equal(reads, 1);
  } finally {
    client.clear();
  }
});

test("simultaneous progress polls share one owner request after reconciliation", async () => {
  const client = new QueryClient();
  let calls = 0;
  const read = async () => { calls++; return []; };
  await pollQueue(client, "a", read);
  await Promise.all(Array.from({ length: 10 }, () => pollQueue(client, "a", read)));
  assert.equal(calls, 2);
  client.clear();
});
