/** Preset slugs are not database UUIDs. */
export function isValidUuid(id: unknown): id is string {
  return typeof id === "string" && /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(id);
}
export function mindDatabaseId(id: unknown): string | null {
  if (typeof id !== "string") return null;
  const raw = id.replace(/^(project|persona):/, "");
  return isValidUuid(raw) ? raw : null;
}
export function isProjectMindId(mindId: string): boolean {
  return mindId.length <= 120 && mindId.startsWith("project:") && isValidUuid(mindId.slice(8));
}
export function isPersonaMindId(mindId: string): boolean {
  return mindId.length <= 120 && mindId.startsWith("persona:") && isValidUuid(mindId.slice(8));
}
