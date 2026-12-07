export type RoomMindReference = { mind_id: string };

/** Built-in Minds have local IDs; database-backed Minds must still exist. */
export function filterExistingRoomMinds<T extends RoomMindReference>(minds: T[], validIds: Set<string> | null): T[] {
  if (!validIds) return minds;
  return minds.filter((mind) => {
    if (!mind.mind_id.startsWith("project:") && !mind.mind_id.startsWith("persona:")) return true;
    return validIds.has(mind.mind_id);
  });
}
