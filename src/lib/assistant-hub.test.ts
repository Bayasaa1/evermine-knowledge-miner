import { describe, test } from "node:test";
import assert from "node:assert/strict";
import {
  ASSISTANT_HUB_COPY,
  ASSISTANT_HUB_THREAD_ID,
  MAX_ASSISTANT_MINDS,
  filterAssistantMinds,
  formatProviderLabel,
  toggleSelectedMindId,
  type AssistantMindItem,
  type AssistantProviderChoice,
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

  test("formats BYOK provider choice labels cleanly without leaking keys", () => {
    const p: AssistantProviderChoice = {
      id: "k1",
      provider: "openrouter",
      label: "OpenRouter",
      tail: "9z1x",
      model: "anthropic/claude-3.5-sonnet",
      endpointHost: null,
      costKind: "paid",
      status: "ok",
    };
    const formatted = formatProviderLabel(p);
    assert.match(formatted, /OpenRouter/);
    assert.match(formatted, /claude-3\.5-sonnet/);
    assert.match(formatted, /••••9z1x/);

    const custom: AssistantProviderChoice = {
      id: "k2",
      provider: "custom",
      label: "Team vLLM",
      tail: "ab12",
      model: "qwen-72b",
      endpointHost: "llm.example.com",
      costKind: "paid",
      status: "ok",
    };
    assert.match(formatProviderLabel(custom), /@ llm\.example\.com/);
  });
});
