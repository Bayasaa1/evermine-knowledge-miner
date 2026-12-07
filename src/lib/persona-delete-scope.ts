/** Mind ids that must leave every chat room when a persona is deleted. */
export function personaDeleteMindIds(personaId: string, removedProjectIds: string[]): string[] {
  return [`persona:${personaId}`, ...removedProjectIds.map((id) => `project:${id}`)];
}
