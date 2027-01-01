import { strict as assert } from "node:assert";
import { test } from "node:test";
import {
  MAX_TEAM_TRAY_MINDS,
  buildAssistantTeamSearch,
  parseAssistantMindSearch,
  toggleTeamTrayMember,
} from "./team-tray";

test("toggleTeamTrayMember adds, deduplicates, enforces max 3, and removes", () => {
  const a = { mindId: "project:71620b5a-4e06-449b-8bc1-c335572df3a8", name: "Josh Tried Coding" };
  const b = { mindId: "project:cd0b5ecf-b52c-4195-b1b9-360288dfc499", name: "ThePrimeagen" };
  const c = { mindId: "project:e3c24dcb-3120-4958-914a-c50a389af333", name: "Hussein Nasser" };
  const d = { mindId: "project:e1822dfd-33a4-4e41-a11f-fc76d04b0596", name: "Dave Farley" };

  assert.equal(MAX_TEAM_TRAY_MINDS, 3);

  const r1 = toggleTeamTrayMember([], a);
  assert.equal(r1.added, true);
  assert.equal(r1.limitReached, false);
  assert.equal(r1.next.length, 1);

  const r2 = toggleTeamTrayMember(r1.next, b);
  const r3 = toggleTeamTrayMember(r2.next, c);
  assert.equal(r3.next.length, 3);

  const r4 = toggleTeamTrayMember(r3.next, d);
  assert.equal(r4.added, false);
  assert.equal(r4.limitReached, true);
  assert.equal(r4.next.length, 3);

  const r5 = toggleTeamTrayMember(r3.next, b);
  assert.equal(r5.added, false);
  assert.equal(r5.limitReached, false);
  assert.deepEqual(
    r5.next.map((m) => m.name),
    ["Josh Tried Coding", "Hussein Nasser"],
  );
});

test("parseAssistantMindSearch deduplicates, trims, and caps at 4", () => {
  assert.deepEqual(
    parseAssistantMindSearch({
      mindId: " project:1 ",
      mindIds: "project:1, project:2, , project:3, project:4, project:5",
    }),
    ["project:1", "project:2", "project:3", "project:4"],
  );
  assert.deepEqual(parseAssistantMindSearch({}), []);
});

test("buildAssistantTeamSearch returns mindId for single and mindIds for multi-Mind handoff", () => {
  assert.deepEqual(buildAssistantTeamSearch([]), {});
  assert.deepEqual(
    buildAssistantTeamSearch([{ mindId: "project:71620b5a-4e06-449b-8bc1-c335572df3a8" }]),
    { mindId: "project:71620b5a-4e06-449b-8bc1-c335572df3a8" },
  );
  assert.deepEqual(
    buildAssistantTeamSearch([
      { mindId: "project:71620b5a-4e06-449b-8bc1-c335572df3a8" },
      { mindId: "project:cd0b5ecf-b52c-4195-b1b9-360288dfc499" },
      { mindId: "project:71620b5a-4e06-449b-8bc1-c335572df3a8" },
    ]),
    {
      mindIds:
        "project:71620b5a-4e06-449b-8bc1-c335572df3a8,project:cd0b5ecf-b52c-4195-b1b9-360288dfc499",
    },
  );
});
