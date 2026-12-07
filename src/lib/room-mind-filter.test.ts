import assert from "node:assert/strict";
import { test } from "node:test";
import { filterExistingRoomMinds } from "./room-mind-filter";

const mind = (mind_id: string) => ({ mind_id });

test("deleted project and persona references never reach active chips or turn order", () => {
  const rows = [mind("project:kept"), mind("project:deleted"), mind("persona:deleted-too")];
  assert.deepEqual(filterExistingRoomMinds(rows, new Set(["project:kept"])), [mind("project:kept")]);
});

test("built-in Minds remain available without a database UUID", () => {
  assert.deepEqual(filterExistingRoomMinds([mind("mind_horsemaster")], new Set()), [mind("mind_horsemaster")]);
});

test("a temporary existence-lookup failure does not empty the room", () => {
  const rows = [mind("persona:73a31a04-0000-0000-0000-000000000000")];
  assert.deepEqual(filterExistingRoomMinds(rows, null), rows);
});
