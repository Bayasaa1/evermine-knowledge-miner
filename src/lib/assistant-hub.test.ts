import { describe, test } from "node:test";
import assert from "node:assert/strict";
import {
  ASSISTANT_HUB_COPY,
  ASSISTANT_HUB_THREAD_ID,
  MAX_ASSISTANT_MINDS,
  filterAssistantMinds,
  toggleSelectedMindId,
  type AssistantMindItem,
} from "./assistant-hub";

describe("assistant-hub UI helpers", () => {
  test("EN, MN, and KO copy tables share identical top-level and kindLabel keys", () => {
    const enKeys = Object.keys(ASSISTANT_HUB_COPY.en).sort();
    assert.deepEqual(Object.keys(ASSISTANT_HUB_COPY.mn).sort(), enKeys);
    assert.deepEqual(Object.keys(ASSISTANT_HUB_COPY.ko).sort(), enKeys);

    const enKinds = Object.keys(ASSISTANT_HUB_COPY.en.kindLabel).sort();
    assert.deepEqual(Object.keys(ASSISTANT_HUB_COPY.mn.kindLabel).sort(), enKinds);
    assert.deepEqual(Object.keys(ASSISTANT_HUB_COPY.ko.kindLabel).sort(), enKinds);
    assert.equal(ASSISTANT_HUB_THREAD_ID, "assistant:hub");
  });

  test("toggles 0 to 4 Minds cleanly and enforces maximum limit", () => {
    let selected: string[] = [];
    for (let i = 1; i <= MAX_ASSISTANT_MINDS; i++) {
      const res = toggleSelectedMindId(selected, `m${i}`);
      assert.equal(res.limitReached, false);
      selected = res.next;
    }
    assert.equal(selected.length, 4);

    const overflow = toggleSelectedMindId(selected, "m5");
    assert.equal(overflow.limitReached, true);
    assert.deepEqual(overflow.next, ["m1", "m2", "m3", "m4"]);

    const removed = toggleSelectedMindId(selected, "m2");
    assert.equal(removed.limitReached, false);
    assert.deepEqual(removed.next, ["m1", "m3", "m4"]);
  });

  test("filters Minds by case-insensitive substring", () => {
    const minds: AssistantMindItem[] = [
      { mindId: "project:1", name: "Architect Alpha", kind: "project" },
      { mindId: "persona:2", name: "Steve Jobs", kind: "persona" },
    ];
    assert.equal(filterAssistantMinds(minds, "").length, 2);
    assert.deepEqual(
      filterAssistantMinds(minds, "alpha").map((m) => m.mindId),
      ["project:1"],
    );
  });
});
