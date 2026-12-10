type ReleaseInput = { userId: string; mindId: string; seconds: number; previousVersion: string | null; notes: string; updatedAt: string };
type ReleaseRow = { user_id: string; mind_id: string; training_hours: number; version: string; compatibility: string[]; changelog_notes: string; last_updated_at: string };

/** Only creator-editable release fields; accuracy remains independently verified. */
export async function saveRobotRelease(input: ReleaseInput, write: (row: ReleaseRow) => PromiseLike<{ error: { message: string } | null }>) {
  const match = /v?(\d+)\.(\d+)/.exec(input.previousVersion ?? "");
  const { error } = await write({
    user_id: input.userId, mind_id: input.mindId,
    training_hours: Number((input.seconds / 3600).toFixed(2)),
    version: match ? `v${match[1]}.${Number(match[2]) + 1}` : "v1.0",
    compatibility: ["ROS 2", "Web Voice", "Video Call"],
    changelog_notes: input.notes.trim(), last_updated_at: input.updatedAt,
  });
  if (error) throw new Error(error.message);
}