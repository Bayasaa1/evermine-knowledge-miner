import { test } from "node:test";
import assert from "node:assert/strict";
import { saveRobotRelease } from "./robot-spec-release";

const input = { userId: "owner", mindId: "project:owned", seconds: 5400, previousVersion: "v1.2", notes: " Fixed grip ", updatedAt: "2026-12-10T12:34:00Z" };
test("Robot publish saves version, hours and notes without either protected accuracy field", async () => {
  await saveRobotRelease(input, async (row) => {
    assert.deepEqual(row, { user_id: "owner", mind_id: "project:owned", training_hours: 1.5, version: "v1.3", compatibility: ["ROS 2", "Web Voice", "Video Call"], changelog_notes: "Fixed grip", last_updated_at: input.updatedAt });
    return { error: null };
  });
});
test("first Robot release starts at v1.0", async () => {
  await saveRobotRelease({ ...input, previousVersion: null }, async (row) => {
    assert.equal(row.version, "v1.0");
    return { error: null };
  });
});
test("Robot release rejects instead of silently swallowing a save failure", async () => {
  await assert.rejects(saveRobotRelease(input, async () => ({ error: { message: "Write rejected" } })), /Write rejected/);
});