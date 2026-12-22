import assert from "node:assert/strict";
import { test } from "node:test";
import { readFeedRows, withFeedDeadline } from "./feed-request";

test("merge both public orders once, keeping the newest copy", async () => {
  const fresh = { id: "a", title: "New" };
  const popular = { id: "b", title: "Popular" };
  const rows = await readFeedRows(async (order) =>
    order === "created_at" ? [fresh] : [{ ...fresh, title: "Old" }, popular],
  );
  assert.deepEqual(rows, [fresh, popular]);
});

test("one failed order does not hide playable rows from the other", async () => {
  const rows = await readFeedRows(async (order) => {
    if (order === "created_at") throw new Error("Unavailable");
    return [{ id: "b" }];
  });
  assert.deepEqual(rows, [{ id: "b" }]);
});

test("only successful empty responses count as an empty feed", async () => {
  assert.deepEqual(await readFeedRows(async () => []), []);
  await assert.rejects(
    readFeedRows(async (order) => {
      if (order === "view_count") throw new Error("Permission denied");
      return [];
    }),
    /Permission denied/,
  );
  await assert.rejects(
    readFeedRows(async () => {
      throw new Error("Missing table");
    }),
    /Missing table/,
  );
});

test("a deadline aborts the transport and settles even if it ignores abort", async () => {
  let aborted = false;
  await assert.rejects(
    withFeedDeadline((signal) => {
      signal.addEventListener("abort", () => {
        aborted = true;
      });
      return new Promise<never>(() => {});
    }, 10),
    /timed out/,
  );
  assert.equal(aborted, true);
});

test("leaving Home cancels the active request without waiting for the deadline", async () => {
  const parent = new AbortController();
  const signals: AbortSignal[] = [];
  const pending = readFeedRows((_order, signal) => {
    signals.push(signal);
    return new Promise<never>(() => {});
  }, parent.signal);
  parent.abort(new Error("Left Home"));
  await assert.rejects(pending, /Left Home/);
  assert.deepEqual(
    signals.map((signal) => signal.aborted),
    [true],
  );
});

test("completed requests detach from the parent and clear their timers", async () => {
  const parent = new AbortController();
  const signal = await withFeedDeadline(async (request) => request, 10, parent.signal);
  parent.abort();
  await new Promise((resolve) => setTimeout(resolve, 20));
  assert.equal(signal.aborted, false);
});

test("an underfilled newest page avoids the redundant popularity sort", async () => {
  const orders: string[] = [];
  await readFeedRows(
    async (order) => {
      orders.push(order);
      return [{ id: "one" }];
    },
    undefined,
    200,
  );
  assert.deepEqual(orders, ["created_at"]);
});

test("permission errors never trigger a second query", async () => {
  let calls = 0;
  await assert.rejects(
    readFeedRows(async () => {
      calls++;
      throw Object.assign(new Error("Denied"), { status: 403 });
    }),
    /Denied/,
  );
  assert.equal(calls, 1);
});
