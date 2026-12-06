import { test } from "node:test";
import assert from "node:assert/strict";
import { ensurePayload, mergeSessionIntoBrain, type ViewerBrain } from "./viewer-brain";

function brain(): ViewerBrain {
  return { id: "brain", userId: "viewer", mindId: "mind", projectId: null,
    creatorUserId: null, sharedWithCreator: false, payload: ensurePayload(null),
    stats: { sessions: 0, talkSeconds: 0, lastSeenAt: null, stage: "new" }, createdAt: "", updatedAt: "" };
}
function merge(value: ViewerBrain, seconds: number) {
  return mergeSessionIntoBrain(value, { startedAt: "2026-12-06T00:00:00Z", endedAt: "2026-12-06T00:10:00Z",
    mode: "chat", turns: [], seconds, lang: "en", latestUpdateTitle: undefined });
}
test("longest_talk requires one session of at least 600 seconds", () => {
  for (const seconds of [0, 1, 30, 599]) {
    const result = merge(brain(), seconds);
    assert.equal(result.payload.achievements.some((a) => a.kind === "longest_talk"), false);
    assert.ok(result.payload.achievements.some((a) => a.kind === "first_meeting"));
  }
  for (const seconds of [600, 601, 1200]) {
    const result = merge(brain(), seconds);
    assert.equal(result.payload.achievements.filter((a) => a.kind === "longest_talk").length, 1);
    assert.equal(merge(result, seconds).payload.achievements.filter((a) => a.kind === "longest_talk").length, 1);
  }
  assert.equal(merge(merge(brain(), 350), 350).payload.achievements.some((a) => a.kind === "longest_talk"), false);
});